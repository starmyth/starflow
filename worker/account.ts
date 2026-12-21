import { cleanItem, repoKey, uniqueItems, type Account, type Saved } from '../lib/favorites'
import { nameOK } from '../lib/model'

const SESSION='__Host-starflow'
const FLOW='__Host-starflow-flow'
const age=30*24*3600
const headers={
  'Cache-Control':'private, no-store',
  'Referrer-Policy':'no-referrer',
  'X-Content-Type-Options':'nosniff',
  'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",
  'Vary':'Cookie'
}
const respond=(value:unknown,status=200)=>Response.json(value,{status,headers})
const fail=(status:number)=>respond({error:status},status)
const cookie=(key:string,value:string,seconds:number)=>
  key+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+seconds
function readCookie(request:Request,key:string){
  return request.headers.get('cookie')?.split(/;\s*/).find(x=>x.startsWith(key+'='))?.slice(key.length+1)||''
}
function redirect(to:string,...cookies:string[]){
  const h=new Headers({...headers,Location:to})
  for(const c of cookies)h.append('Set-Cookie',c)
  return new Response(null,{status:303,headers:h})
}
const encode=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)))
const sha=async(value:string)=>encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))))
// Sessions belong to a single origin, including after a hostname change.
const sessionKey=(req:Request,token:string)=>sha(new URL(req.url).origin+'\n'+token)
const valid=(value:string)=>typeof value==='string'&&/^[\w-]{43}$/.test(value)
const abortLogin=(reason='failed')=>redirect('/?login='+reason,cookie(FLOW,'',0))
const appReady=(env:Cloudflare.Env,origin:string)=>!!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && env.APP_ORIGIN===origin)
const callbackPath='/auth/github/callback'

async function login(req:Request,env:Cloudflare.Env,url:URL) {
  if(req.method!=='GET')return fail(405)
  if(!appReady(env,url.origin))return abortLogin('unavailable')
  const callback=url.origin+callbackPath
  if(url.pathname==='/auth/github'){
    const verifier=random(),state=random()
    const params=new URLSearchParams({client_id:env.GITHUB_CLIENT_ID!,redirect_uri:callback,
      state,code_challenge:await sha(verifier),code_challenge_method:'S256'})
    return redirect('https://github.com/login/oauth/authorize?'+params,
      cookie(FLOW,state+'.'+verifier,600))
  }

  const [state,verifier]=readCookie(req,FLOW).split('.')
  const code=url.searchParams.get('code')
  if(!valid(state)||!valid(verifier)||url.searchParams.get('state')!==state)return abortLogin('expired')
  if(url.searchParams.get('error')==='access_denied')return abortLogin('cancelled')
  if(!code||code.length>512)return abortLogin()
  try{
    const tokenRes=await fetch('https://github.com/login/oauth/access_token',{
      method:'POST',redirect:'manual',signal:AbortSignal.timeout(12000),
      headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({client_id:env.GITHUB_CLIENT_ID!,client_secret:env.GITHUB_CLIENT_SECRET!,
        code,redirect_uri:callback,code_verifier:verifier})
    })
    if(!tokenRes.ok)return abortLogin()
    const {access_token}=await tokenRes.json() as {access_token?:string}
    if(!access_token)return abortLogin()
    // Resolve identity directly with GitHub. Tokens are not retained or returned.
    const profile=await fetch('https://api.github.com/user',{redirect:'manual',signal:AbortSignal.timeout(12000),
      headers:{Authorization:'Bearer '+access_token,'User-Agent':'StarFlow-Login',Accept:'application/vnd.github+json'}})
    if(!profile.ok)return abortLogin()
    const {id,login}=await profile.json() as Account
    if(!Number.isSafeInteger(id)||id<=0||typeof login!=='string'||!/^[a-z0-9-]{1,39}$/i.test(login))return abortLogin()
    const now=Date.now(),token=random()
    const old=readCookie(req,SESSION)
    await env.DB.batch([
      env.DB.prepare('INSERT INTO accounts(github_id,login,created_at) VALUES(?,?,?) ON CONFLICT(github_id) DO UPDATE SET login=excluded.login').bind(id,login,now),
      env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(valid(old)?await sessionKey(req,old):''),
      env.DB.prepare('INSERT INTO sessions(token_hash,github_id,expires_at) VALUES(?,?,?)').bind(await sessionKey(req,token),id,now+age*1000)
    ])
    return redirect('/?login=ok',cookie(FLOW,'',0),cookie(SESSION,token,age))
  }catch{return abortLogin()}
}

async function getAccount(req:Request,db:D1Database){
  const raw=readCookie(req,SESSION)
  if(!valid(raw))return null
  return db.prepare('SELECT a.github_id AS id,a.login FROM accounts a JOIN sessions s ON s.github_id=a.github_id WHERE s.token_hash=? AND s.expires_at>?')
    .bind(await sessionKey(req,raw),Date.now()).first<Account>()
}

async function favorites(db:D1Database,owner:number):Promise<Saved[]>{
  const result=await db.prepare('SELECT item FROM favorites WHERE github_id=? ORDER BY saved_at DESC,repo_key').bind(owner).all<{item:string}>()
  return result.results.map(row=>JSON.parse(row.item) as Saved)
}

async function readBody(req:Request){
  if(!req.body||req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return null
  // Some clients stream request bodies without sending Content-Length.
  const max=96000
  if(Number(req.headers.get('content-length'))>max)return null
  const reader=req.body.getReader()
  const decoder=new TextDecoder('utf-8',{fatal:true})
  let size=0,body=''
  try{
    for(;;){
      const {value,done}=await reader.read()
      if(done)break
      size+=value.byteLength
      if(size>max){await reader.cancel();return null}
      body+=decoder.decode(value,{stream:true})
    }
    return JSON.parse(body+decoder.decode()) as {items?:unknown[];name?:string}
  }catch{return null}
  finally{reader.releaseLock()}
}

export async function accounts(req:Request,env:Cloudflare.Env,url:URL):Promise<Response>{
  const path=url.pathname,db=env.DB
  if(path==='/auth/github'||path===callbackPath)return login(req,env,url)
  if(path==='/api/me'){
    if(req.method!=='GET')return fail(405)
    const user=await getAccount(req,db)
    return respond({user,loginEnabled:appReady(env,url.origin),favorites:user?await favorites(db,user.id):[]})
  }
  if(path!=='/api/favorites'&&path!=='/auth/logout')return fail(404)
  if(path==='/auth/logout'?req.method!=='POST':!['PUT','DELETE'].includes(req.method))return fail(405)
  if(req.headers.get('origin')!==url.origin||req.headers.get('sec-fetch-site')==='cross-site')return fail(403)
  const user=await getAccount(req,db)
  if(!user)return fail(401)
  // Cookie changes affect every tab. Never apply a stale tab's edits to another account.
  if(req.headers.get('x-starflow-account')!==String(user.id))return fail(409)
  if(path==='/auth/logout'){
    await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sessionKey(req,readCookie(req,SESSION))).run()
    const res=respond({ok:true})
    res.headers.append('Set-Cookie',cookie(SESSION,'',0))
    res.headers.append('Set-Cookie',cookie(FLOW,'',0))
    return res
  }
  const data=await readBody(req)
  if(!data)return fail(400)
  if(req.method==='DELETE'){
    if(typeof data.name!=='string'||!nameOK(data.name))return fail(400)
    await db.prepare('DELETE FROM favorites WHERE github_id=? AND repo_key=?').bind(user.id,repoKey(data.name)).run()
  }else{
    if(!Array.isArray(data.items)||data.items.length<1||data.items.length>32||data.items.some(x=>!cleanItem(x)))return fail(400)
    const now=Date.now()
    await db.batch(uniqueItems(data.items).map((item,i)=>
      db.prepare('INSERT INTO favorites(github_id,repo_key,item,saved_at) VALUES(?,?,?,?) ON CONFLICT(github_id,repo_key) DO NOTHING')
        .bind(user.id,repoKey(item.name),JSON.stringify(item),now-i)))
  }
  return respond({favorites:await favorites(db,user.id)})
}
