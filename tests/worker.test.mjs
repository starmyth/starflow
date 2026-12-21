import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {build} from 'esbuild'
import {Miniflare, convertV4MiniflareOptions, Response as EdgeResponse} from 'miniflare'

test('the Worker serves D1 history, limits refreshes and runs the daily job',async t=>{
  const packed=await build({entryPoints:['worker/index.ts'],format:'esm',bundle:true,
    external:['cloudflare:workers'],write:false,platform:'browser'})
  let hits=0
  const mf=new Miniflare(convertV4MiniflareOptions({workers:[{name:"starflow",
    modules:true,script:packed.outputFiles[0].text,compatibilityDate:'2026-12-01',
    d1Databases:['DB'],
    outboundService: async req=>{
      hits++
      const url=new URL(req.url)
      if(url.pathname==='/search/repositories'){
        return EdgeResponse.json({items:Array.from({length:100},(_,i)=>({
          full_name:'demo/repo-'+i,stargazers_count:5000-i,forks_count:200
        }))})
      }
      const html=[1,2,3].map(i=>'<article><h2><a href="/sample/demo'+i+'">repo</a></h2><a href="/sample/demo'+i+'/stargazers">500</a><span>10 stars today</span></article>').join('')
      return new EdgeResponse(html)
    }
  }]}))
  t.after(()=>mf.dispose())
  const db=await mf.getD1Database('DB','starflow')
  for(const name of ['0001_schema','0002_rankings','0003_history','0004_accounts']){
    const sql=readFileSync('migrations/'+name+'.sql','utf8').replaceAll('--> statement-breakpoint','')
    const stmts=name==='0001_schema'||name==='0004_accounts'? sql.split(';'):sql.split('\n')
    for(const stmt of stmts)if(stmt.trim())await db.prepare(stmt.trim()).run()
  }
  const origin='https://starflow.test'
  const get=path=>mf.dispatchFetch(origin+path)
  const data=await (await get('/api/board')).json()
  assert.equal(data.days.length,5)
  assert.deepEqual(data.rows.map(r=>r.items.length),[99,120,132,100])
  assert.equal((await (await get('/api/board?day=2026-12-18')).json()).rows.length,3)
  assert.equal((await get('/api/board?day=bad')).status,400)
  assert.equal((await get('/api/history?name=invalid')).status,400)
  assert.equal((await get('/api/avatar?u=bad!')).status,400)
  const post=from=>mf.dispatchFetch(origin+'/api/board',{method:'POST',headers:{origin:from,'x-starflow':'sync'}})
  assert.equal((await post('https://other.test')).status,403)
  assert.equal(hits,0)
  const worker=await mf.getWorker("starflow")
  const job=await worker.scheduled({cron:'0 0 * * *'})
  assert.equal(job.outcome,'ok')
  assert.equal(hits,25)
  const result=await (await post(origin)).json()
  assert.equal(result.cached,true)
  assert.equal(hits,25)
  assert.equal((await db.prepare("SELECT COUNT(*) n FROM rankings WHERE items LIKE '%sample/demo1%'").first()).n,3)
})
