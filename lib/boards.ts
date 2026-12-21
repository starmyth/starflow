import {env} from 'cloudflare:workers'
import {boards, dailyKey,type Row, type PageData, type Repo, type Board} from './model'
import seed from './seed.json'
import {trending, globalTop,type FetchGroup} from './provider'
const archive=seed as Row[]
export const db=()=>env.DB
type Stored= Omit<Row,'items'> & {items:string}

function best(stored:Stored[],date?:string) {
 const rows:Row[]=[]
 for(const b of boards){
  const saved=stored.find(r=>r.board===b&&(!date||date===r.day))
  const fallback=archive.find(r=>r.board===b&&(!date||date===r.day))
  if(saved&&(!fallback||saved.day>=fallback.day))rows.push({...saved,items:JSON.parse(saved.items) as Repo[]})
  else if(fallback) rows.push({...fallback})
 }
 return rows
}
export async function read(date?:string):Promise<PageData>{
 const q=date?'SELECT * FROM rankings WHERE day=?': 'SELECT r.* FROM rankings r JOIN (SELECT board,MAX(day) day FROM rankings GROUP BY board) b ON b.day=r.day AND b.board=r.board'
 const stmt=db().prepare(q)
 const [list, dates]=await Promise.all([(date?stmt.bind(date):stmt).all<Stored>(),db().prepare('SELECT DISTINCT day FROM rankings ORDER BY day DESC LIMIT 366').all<{day:string}>()])
 const rows=best(list.results,date)
 const days=Array.from(new Set([...dates.results.map(d=>d.day),...archive.map(r=>r.day)])).sort().reverse()
 const top=rows.find(r=>r.board==='top')
 if(top) {
  const prev=dailyKey(Date.parse(top.day)-86400000)
  const yesterday=best((await db().prepare("SELECT * FROM rankings WHERE board='top' AND day=?").bind(prev).all<Stored>()).results,prev).find(r=>r.board==='top')
  const lookup=new Map(yesterday?.items.map(r=>[r.name.toLowerCase(),r.stars]))
  top.items=top.items.map(r=>{const last=lookup.get(r.name.toLowerCase()); return last==null?r:{...r,add:r.stars-last}})
 }
 return {rows,days}
}

export async function update(manual:boolean,fetcher:FetchGroup) {
 const now=Date.now()
 const lock=await db().prepare("INSERT INTO refreshes(key,at) VALUES ('all',?) ON CONFLICT(key) DO UPDATE SET at=excluded.at WHERE refreshes.at<?").bind(now,now-(manual?60000:600000)).run()
 if(!lock.meta.changes) return {...await read(),cached:true}
 const updated:Board[]=[],errors:Board[]=[]
 const fresh:Row[]=[]
 // Limit parallel calls to one period at a time.
 const top=globalTop().catch(()=>null)
 for(const b of boards.slice(0,3)){
  try{fresh.push(await trending(b,fetcher))}catch{errors.push(b)}
 }
 const total=await top
 if(total)fresh.push(total)
 else errors.push('top')
 if(fresh.length){
  await db().batch(fresh.map(row=>db().prepare('INSERT INTO rankings(day,board,at,source,items) VALUES(?,?,?,?,?) ON CONFLICT(day,board) DO UPDATE SET at=excluded.at,source=excluded.source,items=excluded.items WHERE excluded.at>rankings.at').bind(row.day,row.board,row.at,row.source,JSON.stringify(row.items))))
  updated.push(...fresh.map(r=>r.board))
 }
 return {...await read(),updated,errors}
}

export async function countsFor(name:string,until:string) {
 const start=new Date(Date.parse(until)-86400000*30).toISOString().slice(0,10)
 const found=await db().prepare(`SELECT r.day,r.board,r.at,json_extract(j.value,'$.stars') AS n FROM rankings r, json_each(r.items) j WHERE r.day BETWEEN ? AND ? AND lower(json_extract(j.value,'$.name'))=? ORDER BY r.day,r.at`).bind(start,until,name.toLowerCase()).all<{day:string;n:number}>()
 const points=new Map<string,number>()
 for(const r of archive.toReversed()){
  if(r.day>until||r.day<start)continue
  const i=r.items.find(i=>i.name.toLowerCase()===name.toLowerCase())
  if(i)points.set(r.day,i.stars)
 }
 for(const f of found.results)points.set(f.day,f.n)
 return Array.from(points).sort(([a],[b])=>a.localeCompare(b))
}
