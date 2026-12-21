import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {build} from 'esbuild'
import {Miniflare,convertV4MiniflareOptions,Response} from 'miniflare'

const host='https://starflow.test'
const item={name:'sample/Example',board:'daily',stars:47,lang:'Python',snapshot:'2026-12-21'}
const cookie=(r,name)=>r.headers.getSetCookie().find(s=>s.startsWith(name+'=')).split(';')[0]
async function setup(t){
 const output=await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',external:['cloudflare:workers']})
 let verified=0
 const mf=new Miniflare(convertV4MiniflareOptions({workers:[{
   name:'starflow',modules:true,script:output.outputFiles[0].text,compatibilityDate:'2026-12-01',
   bindings:{APP_ORIGIN:host,GITHUB_CLIENT_ID:'test-id',GITHUB_CLIENT_SECRET:'test-secret'},d1Databases:['DB'],
   outboundService:async request=>{
     if(request.url==='https://github.com/login/oauth/access_token'){
       const body=new URLSearchParams(await request.text())
       assert.equal(body.get('client_secret'),'test-secret')
       assert.equal(body.get('redirect_uri'),host+'/auth/github/callback')
       assert.equal(body.get('code_verifier').length,43)
       verified++
       return Response.json({access_token:'mock-'+body.get('code')})
     }
     assert.equal(request.url,'https://api.github.com/user')
     const login=request.headers.get('authorization').replace('Bearer mock-','')
     return Response.json({login,id:login==='bob'?2:1})
   }
 }]}))
 t.after(()=>mf.dispose())
 const db=await mf.getD1Database('DB','starflow')
 for(const sql of readFileSync('migrations/0004_accounts.sql','utf8').split(';'))if(sql.trim())await db.prepare(sql).run()
 const call=(url,jar='',init={})=>mf.dispatchFetch(host+url,{redirect:'manual',...init,headers:{cookie:jar,...init.headers}})
 const me=async jar=>(await call('/api/me',jar)).json()
 const change=(jar,id,method,body,origin=host)=>call(method==='POST'?'/auth/logout':'/api/favorites',jar,{method,
    headers:{origin,'X-StarFlow-Account':String(id),'Content-Type':'application/json'},body:JSON.stringify(body)})
 async function login(name){
    const begin=await call('/auth/github')
    const route=new URL(begin.headers.get('location'))
    assert.equal(route.origin,'https://github.com')
    assert.equal(route.searchParams.get('scope'),null)
    assert.equal(route.searchParams.get('code_challenge_method'),'S256')
    const flow=cookie(begin,'__Host-starflow-flow')
    const state=route.searchParams.get('state')
    const verifier=flow.split('.')[1]
    const challenge=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))
    assert.equal(Buffer.from(challenge).toString('base64url'),route.searchParams.get('code_challenge'))
    const callback='/auth/github/callback?code='+name+'&state='+state
    const previous=verified
    const missing=await call(callback)
    assert.equal(missing.headers.get('location'),'/?login=expired')
    const wrong=await call(callback+'x',flow)
    assert.equal(wrong.headers.get('location'),'/?login=expired')
    assert.equal(verified,previous)
    const result=await call(callback,flow)
    assert.equal(result.headers.get('location'),'/?login=ok')
    assert.match(result.headers.getSetCookie().join(','),/Secure; HttpOnly; SameSite=Lax/)
    assert.match(result.headers.get('cache-control'),/no-store/)
    return cookie(result,'__Host-starflow')
 }
 return {db,call,me,change,login,mf}
}
test('a session belongs to the origin that issued it',async t=>{
 const {mf,me,login}=await setup(t)
 const jar=await login('alice')
 assert.equal((await me(jar)).user.login,'alice')
 const other=await mf.dispatchFetch('https://another.test/api/me',{headers:{cookie:jar}})
 assert.deepEqual(await other.json(),{user:null,loginEnabled:false,favorites:[]})
})
test('streaming favorites handle split UTF-8 and reject oversized writes',async t=>{
 const {call,me,login}=await setup(t)
 const session=await login('alice')
 const save=async entry=>{
   const bytes=new TextEncoder().encode(JSON.stringify({items:[entry]}))
   const offset=bytes.findIndex(b=>b>127)+1
   const body=new ReadableStream({start(ctrl){
     ctrl.enqueue(bytes.slice(0,offset))
     ctrl.enqueue(bytes.slice(offset))
     ctrl.close()
   }})
   return call('/api/favorites',session,{method:'PUT',headers:{origin:host,'X-StarFlow-Account':'1',
     'Content-Type':'application/json; charset=UTF-8'},body,duplex:'half'})
 }
 const repo={...item,desc:'用于测试的开源项目'}
 assert.equal((await save(repo)).status,200)
 assert.equal((await save({...repo,name:'sample/too-big',desc:'流'.repeat(33000)})).status,400)
 assert.deepEqual((await me(session)).favorites,[repo])
})
test('signed-out visitors and different accounts cannot access personal favorites',async t=>{
 const {db,call,me,change,login}=await setup(t)
 assert.deepEqual(await me(''),{user:null,favorites:[],loginEnabled:true})
 assert.equal((await change('',1,'PUT',{items:[item]})).status,401)
 const a=await login('alice'),b=await login('bob')
 assert.equal((await change(a,1,'PUT',{items:[item]},'https://other.test')).status,403)
 assert.equal((await change(a,2,'PUT',{items:[item]})).status,409)
 assert.equal((await change(a,1,'PUT',{items:[{...item,name:'../../bad'}]})).status,400)
 assert.equal((await change(a,1,'PUT',{items:[item],github_id:2})).status,200)
 assert.deepEqual((await me(b)).favorites,[])
 assert.equal((await change(b,2,'DELETE',{name:item.name,github_id:1})).status,200)
 assert.deepEqual((await me(a)).favorites,[item])
 const state=await call('/api/me?github_id=1',b)
 assert.deepEqual((await state.json()).favorites,[])
 assert.match(state.headers.get('cache-control'),/no-store/)
 const rows=await db.prepare('SELECT token_hash FROM sessions').all()
 assert.ok(rows.results.every(x=>x.token_hash!==a.split('=')[1]&&x.token_hash.length===43))
})
test('two devices converge after merge, add and delete; signing out ends only this session',async t=>{
 const {me,change,login,db}=await setup(t)
 const phone=await login('alice'),laptop=await login('alice')
 assert.notEqual(phone,laptop)
 const other={...item,name:'sample/other'}
 assert.equal((await change(phone,1,'PUT',{items:[item]})).status,200)
 assert.deepEqual((await me(laptop)).favorites,[item])
 assert.equal((await change(laptop,1,'PUT',{items:[other,{...item,name:'sample/example',stars:88}]})).status,200)
 assert.equal((await me(phone)).favorites.length,2)
 assert.equal((await change(phone,1,'DELETE',{name:'Sample/EXAMPLE'})).status,200)
 assert.deepEqual((await me(laptop)).favorites,[other])
 assert.equal((await change(laptop,1,'POST',{})).status,200)
 assert.equal((await me(laptop)).user,null)
 assert.equal((await change(laptop,1,'PUT',{items:[item]})).status,401)
 assert.deepEqual((await me(phone)).favorites,[other])
 await db.prepare('UPDATE sessions SET expires_at=0').run()
 assert.equal((await me(phone)).user,null)
})

test('unranked repositories sync across devices without accepting client-supplied tracking data',async t=>{
 const {login,me,change}=await setup(t)
 const phone=await login('alice'),laptop=await login('alice'),other=await login('bob')
 const repo={...item,board:'github',pushed:'2026-10-10'}
 const added=await change(phone,1,'PUT',{items:[{...repo,trail:[['2020-01-01',123]],nextCheck:999,add:5}]})
 assert.equal(added.status,200)
 assert.deepEqual((await me(laptop)).favorites,[repo])
 assert.deepEqual((await me(other)).favorites,[])
 assert.equal((await change(laptop,1,'DELETE',{name:repo.name})).status,200)
 assert.deepEqual((await me(phone)).favorites,[])
})
