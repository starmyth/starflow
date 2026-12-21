import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {build} from 'esbuild'
import {Miniflare,convertV4MiniflareOptions,Response} from 'miniflare'

const host='https://starflow.test'
const output=await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',external:['cloudflare:workers']})
const example={full_name:'Demo/Outside',stargazers_count:750,language:'C++',forks_count:4,
  private:false,visibility:'public',description:'Robotics',pushed_at:'2026-10-03T17:10:00Z'}
const params={scope:'github',q:'robotics',lang:'',days:0,stars:0,sort:'best',page:1}

async function setup(t){
 const calls=[]
 const mf=new Miniflare(convertV4MiniflareOptions({workers:[{
  name:'starflow',modules:true,script:output.outputFiles[0].text,compatibilityDate:'2026-12-01',d1Databases:['DB'],
  outboundService:async req=>{
   const url=new URL(req.url)
   calls.push({url,auth:req.headers.has('authorization'),cookie:req.headers.has('cookie')})
   if(url.pathname==='/search/repositories'){
    if(url.searchParams.get('q').includes('limited'))return new Response(null,{status:429,headers:{'Retry-After':'46'}})
    return Response.json({items:[example,{...example,full_name:'not/public',private:true}],
     total_count:2500,incomplete_results:true})
   }
   if(url.pathname.toLowerCase()==='/repos/demo/outside')return Response.json(example)
   if(url.pathname==='/repos/demo/hidden')return Response.json({...example,full_name:'demo/hidden',private:true})
   return new Response('',{status:404})
  }
 }]}))
 t.after(()=>mf.dispose())
 const db=await mf.getD1Database('DB','starflow')
 for(const file of ['0001_schema','0004_accounts']){
  const sql=readFileSync('migrations/'+file+'.sql','utf8').replaceAll('--> statement-breakpoint','')
  for(const stmt of sql.split(';'))if(stmt.trim())await db.prepare(stmt.trim()).run()
 }
 const search=(data,origin=host)=>mf.dispatchFetch(host+'/api/search',{method:'POST',
   headers:{origin,'content-type':'application/json',cookie:'test=local',Authorization:'fake-local'},
   body:JSON.stringify({...params,...data})})
 return {calls,mf,db,search}
}

test('search, pagination, filters, private exclusion and clean exact imports',async t=>{
 const {calls,search,db}=await setup(t)
 const r=await search({page:2,lang:'C++',days:30,stars:100,sort:'stars'})
 assert.equal(r.status,200)
 assert.match(r.headers.get('cache-control'),/no-store/)
 const data=await r.json()
 assert.equal(data.total,2500)
 assert.equal(data.partial,true)
 assert.deepEqual(data.items.map(i=>i.name),['Demo/Outside'])
 assert.equal(data.items[0].pushed,'2026-10-04')
 const url=calls[0].url
 assert.equal(url.origin,'https://api.github.com')
 assert.equal(url.searchParams.get('page'),'2')
 assert.equal(url.searchParams.get('sort'),'stars')
 assert.match(url.searchParams.get('q'),/^robotics is:public language:"C\+\+" stars:>=100 pushed:>=\d{4}-\d\d-\d\d$/)
 for(const q of ['https://github.com/Demo/Outside/tree/main?ignore=1#note','Demo/Outside','https://github.com/Demo/Outside.git']){
  const response=await search({q})
  const hit=await response.json()
  assert.equal(hit.exact,true)
  assert.equal(hit.items[0].board,'github')
  assert.equal(calls.at(-1).url.href,'https://api.github.com/repos/Demo/Outside')
 }
 assert(calls.every(c=>!c.auth&&!c.cookie))
 assert.equal((await db.prepare('SELECT count(*) n FROM favorites').first()).n,0)
 assert.equal((await search({q:'demo/hidden'})).status,404)
 assert.equal((await search({q:'demo/missing'})).status,404)
 const limited=await search({q:'limited'})
 assert.equal(limited.status,429)
 assert.equal((await limited.json()).retryAfter,46)
})

test('invalid search input is rejected before any upstream request',async t=>{
 const {calls,search,mf}=await setup(t)
 for(const bad of [{q:'https://example.org/path'},{q:'https://github.com/owner/..'},{q:''},
   {page:51},{lang:'Python" user:someone'},{stars:-1},{sort:'invalid'},{scope:'private'},{q:'x'.repeat(8100)}]){
  assert.equal((await search(bad)).status,400)
 }
 assert.equal((await search({},'https://other.test')).status,403)
 assert.equal((await mf.dispatchFetch(host+'/api/search')).status,405)
 assert.equal(calls.length,0)
})

test('history searches all snapshot dates, deduplicates and returns the latest matching date',async t=>{
 const {db,search,calls}=await setup(t)
 const insert=(day,items)=>db.prepare("INSERT INTO rankings VALUES(?,'daily',0,'archive',?)").bind(day,JSON.stringify(items)).run()
 await insert('2020-01-01',[{name:'Demo/A',stars:120,lang:'Rust',desc:'robotics'},
    {name:'demo/B',stars:85,lang:'C++',desc:'ROBOTICS'}])
 await insert('2021-01-01',[{name:'demo/a',stars:300,lang:'Rust',desc:'ROBOTICS'}])
 await insert('2026-01-01',Array.from({length:25},(_,i)=>({name:'x/tool'+i,stars:23+i,lang:'Python'})))
 const archive=async values=>(await search({scope:'history',...values})).json()
 const full=await archive({sort:'stars'})
 assert.equal(full.total,2)
 assert.equal(full.items[0].snapshot,'2021-01-01')
 assert.equal(full.items[0].appearances,2)
 assert.equal((await archive({lang:'c++'})).total,1)
 assert.equal((await archive({stars:200})).total,1)
 assert.equal((await archive({q:'',sort:'updated',page:2})).items.length,7)
 assert.equal((await archive({q:'absent'})).total,0)
 assert.equal(calls.length,0)
})

test('hourly tracking shares public lookups and isolates private trails, preserving unavailable bookmarks',async t=>{
 const {db,search,calls,mf}=await setup(t)
 const existing=Array.from({length:30},(_,i)=>['2020-01-'+String(i+1).padStart(2,'0'),i])
 for(const id of [1,2]){
  await db.prepare("INSERT INTO accounts VALUES(?,?,1)").bind(id,'person'+id).run()
  const old={name:'demo/outside',board:id===1?'github':'daily',stars:7,lang:'C++',add:5,trail:id===1?existing:[]}
  await db.prepare("INSERT INTO favorites VALUES(?,'demo/outside',?,123)").bind(id,JSON.stringify(old)).run()
 }
 await db.prepare("INSERT INTO favorites VALUES(2,'demo/missing',?,456)").bind(JSON.stringify({name:'demo/missing',stars:42,board:'github',lang:''})).run()
 const job=async()=>{const w=await mf.getWorker('starflow');assert.equal((await w.scheduled({cron:'17 * * * *'})).outcome,'ok')}
 await job();await job()
 assert.equal(calls.length,2)
 assert(calls.every(c=>!c.auth&&!c.cookie&&c.url.pathname.startsWith('/repos/demo/')))
 const records=(await db.prepare("SELECT * FROM favorites WHERE repo_key='demo/outside' ORDER BY github_id").all()).results
 assert.equal(records.length,2)
 const [a,b]=records.map(r=>JSON.parse(r.item))
 assert.equal(a.stars,750)
 assert.equal(b.add,undefined)
 assert.equal(a.trail.length,30)
 assert.equal(a.trail[0][1],1)
 assert.equal(b.trail.length,1)
 assert.equal(b.trail[0][1],750)
 assert.equal(records[0].saved_at,123)
 assert.equal(JSON.parse((await db.prepare("SELECT item FROM favorites WHERE repo_key='demo/missing'").first()).item).stars,42)
 assert.equal((await (await search({scope:'history',q:'demo'})).json()).total,0)
 assert.equal((await db.prepare('SELECT COUNT(*) n FROM series').first()).n,0)
})
