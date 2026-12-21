import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'

async function loadModule(name) {
  const {outputFiles}=await build({entryPoints:[name],bundle:true,platform:'node',format:'esm',write:false})
  return import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'))
}
const {parseTrending,trending,countDays}=await loadModule('lib/provider.ts')
const {dailyKey,pct,nameOK}=await loadModule('lib/model.ts')

test('Beijing day boundary and growth calculation',()=>{
  assert.equal(dailyKey(Date.parse('2026-12-20T16:00Z')),'2026-12-21')
  assert.equal(pct({stars:110,add:10}),10)
  assert.equal(pct({stars:10,add:10}),null)
  assert(!nameOK('x/..'))
  assert(nameOK('x/repo.js'))
})
test('ingestion uses the base list, merges languages and tolerates missing pages',async()=>{
  const repo={name:'a/one',lang:'JS',stars:1000,add:11}
  const base=[repo,{...repo,name:'b/two'},{...repo,name:'c/three'}]
  const r=await trending('weekly',async(_,i)=>{
    if(i>0)throw new Error('offline')
    return [base,[{...repo,add:22},{...repo,name:'b/four',add:55}]]
  })
  assert.equal(r.items.length,4)
  assert.equal(r.items[0].name,'b/four')
  assert.equal(r.items.find(x=>x.name===repo.name).add,11)
  assert.equal(r.source,'trending:01')
  await assert.rejects(trending('weekly',async()=>[[],[]]))
})
test('GitHub HTML counters and complete history days',()=>{
  const html='<article><h2><a href="/author/project">project</a></h2><a href="/author/project/stargazers">2,123</a><span>345 stars today</span></article>'
  assert.deepEqual(parseTrending(html).map(x=>[x.name,x.stars,x.add]),[['author/project',2123,345]])
  assert.deepEqual(countDays([{week:0,days:[1,4,9]}],'1970-01-03'),[['1970-01-01',1],['1970-01-02',4]])
})
test('a clean database contains the migrated archive and cached star history',()=>{
  const db=new DatabaseSync(':memory:')
  for(const file of readdirSync('migrations').sort())db.exec(readFileSync('migrations/'+file,'utf8'))
  const data=db.prepare('SELECT COUNT(*) n, COUNT(DISTINCT day) days, SUM(json_array_length(items)) entries FROM rankings').get()
  assert.deepEqual([data.n,data.days,data.entries],[17,5,671])
  assert.equal(db.prepare('SELECT SUM(json_array_length(points)) AS n FROM series').get().n,120)
  db.close()
})
