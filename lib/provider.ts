import { dailyKey, nameOK, type Board, type Repo, type Row, type Point } from './model'

export async function request(url:string, timeout=8000) {
 const res = await fetch(url,{headers:{'User-Agent':'StarFlow-GitHub-Explorer/1.0', 'Accept':url.includes('api.github.com')?'application/vnd.github+json':'text/html, */*;q=0.5','Accept-Language':'en-US,en;q=0.9'},signal:AbortSignal.timeout(timeout)})
 if(!res.ok) throw Error('HTTP '+res.status)
 return res
}
const n = (s?:string) => s ? parseInt(s.replaceAll(',',''),10) : NaN
function strip(s='') {
 const ents:Record<string,string> = {amp:'&',quot:'"',lt:'<',gt:'>',apos:"'",nbsp:' '}
 return s.replace(/<[^>]*>/g,' ').replace(/&(#x?[a-f\d]+|\w+);/gi,(a,x)=>{
  if(x[0]!=='#') return ents[x]??a
  const v=parseInt(x.slice(x[1]==='x'?2:1),x[1]==='x'?16:10)
  return v>=0 && v<=1114111?String.fromCodePoint(v):''
 }).replace(/\s+/g,' ').trim()
}
function data(board:Board,source:string,items:Repo[],at=Date.now(),day=dailyKey(at)):Row {
 return {day,source,board,items,at}
}
export function parseTrending(html:string){
 const rows:Repo[]=[]
 for(const m of html.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)){
  const body=m[1]
  const name=body.match(/<h2\b[^>]*>[\s\S]*?href=["']\/([\w.-]+\/[\w.-]+)["']/i)?.[1]||''
  const hits=Array.from(body.matchAll(/<a\b[^>]*href=["'][^"']*\/(stargazers|forks)(?:\?[^"']*)?["'][^>]*>([\s\S]*?)<\/a>/gi),a=>[a[1],strip(a[2])])
  const stars=n(hits.find(h=>h[0]==='stargazers')?.[1])
  const forks=n(hits.find(h=>h[0]==='forks')?.[1])
  const add=n(strip(body).match(/([\d,]+)\s+stars?\s+(?:today|this (?:week|month))/i)?.[1])
  const lang=strip(body.match(/itemprop=["']programmingLanguage["'][^>]*>([^<]*)</i)?.[1])
  const desc=strip(body.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1]).slice(0,480)
  if(nameOK(name) && Number.isFinite(stars)&& Number.isFinite(add)) rows.push({name,lang,desc,stars,add,...(Number.isFinite(forks)?{forks}:{})})
 }
 return rows
}

const langs=['','python','typescript','c%2B%2B','rust','javascript','go','java']
export type FetchGroup = (board: Board,offset:number)=>Promise<Repo[][]>
export const fetchGroup: FetchGroup=async (board,offset)=>{
 return Promise.all(langs.slice(offset,offset+2).map(async lang=>{
  try{
   const path='https://github.com/trending'+(lang?'/'+lang:'')+'?since='+board
   const res=await request(path,7000)
   return parseTrending(await res.text())
  } catch {return []}
 }))
}
export async function trending(board:Board,fetcher:FetchGroup=fetchGroup){
 const items=new Map<string,Repo>()
 const got:Repo[][]=[]
 // Two RPC calls at a time keep four outbound requests in flight.
 for(let i=0;i<langs.length;i+=4){
  const batch=await Promise.all([i,i+2].map(offset=>fetcher(board,offset).catch(()=>[[],[]])))
  got.push(...batch.flat())
 }
 for(const group of got) for(const repo of group) if(!items.has(repo.name.toLowerCase()))items.set(repo.name.toLowerCase(),repo)
 if(got[0].length>=3) return data(board,'trending:'+got.map((g,i)=>g.length?i:'').join(''),[...items.values()].sort((a,b)=>b.add!-a.add!))
 // The daily landing page may be available while query URLs are cached separately.
 if(board==='daily'){
  const base=parseTrending(await (await request('https://github.com/trending')).text())
  if(base.length>=3) return data(board,'trending:0',base)
 }
 throw Error('Trending unavailable')
}

export function parseTopMd(body:string):Repo[]{
 const rows:Repo[]=[]
 for(const line of body.split('\n')){
  const match=line.match(/^\|\s*\d+\s*\|[^|]*?\(https:\/\/github.com\/([\w.-]+\/[\w.-]+)\)[^|]*\|\s*([\d,]+)\s*\|\s*([\d,]+)\s*\|\s*([^|]+)\s*\|[^|]*\|([^|]*)/)
  if(!match || !nameOK(match[1])) continue
  rows.push({name:match[1],stars:n(match[2]),forks:n(match[3]),lang:match[4].trim().replace(/^(None|null|N\/A)$/i,''),desc:match[5].trim().slice(0,480)})
 }
 return rows
}

export async function globalTop(){
 try{
  const res=await request('https://api.github.com/search/repositories?q=stars%3A%3E10000&sort=stars&order=desc&per_page=100')
  const json=await res.json() as {incomplete_results?:boolean;items:{full_name:string;stargazers_count:number;forks_count:number;language:string;description:string}[]}
  const rows = json.items.map(i=>({name:i.full_name,stars:i.stargazers_count,forks:i.forks_count,lang:i.language||'',desc:(i.description||'').slice(0,480)})).filter(r=>nameOK(r.name)&&Number.isFinite(r.stars))
  if(rows.length===100&&!json.incomplete_results) return data('top','github',rows)
 }catch{}
 const res=await request('https://raw.githubusercontent.com/EvanLi/Github-Ranking/master/Top100/Top-100-stars.md')
 const rows=parseTopMd(await res.text())
 if(rows.length!==100) throw Error('Top unavailable')
 return data('top','evan',rows)
}

export function countDays(weeks:{week:number;days:number[]}[],until:string){
 const pts:Point[]=[]
 for(const w of weeks){
  if(!Number.isFinite(w.week)||!Array.isArray(w.days))continue
  for(const [i,v] of w.days.entries()){
   const day=new Date((w.week+86400*i)*1000).toISOString().slice(0,10)
   if(day<until && Number.isFinite(v) && i<7) pts.push([day,v])
  }
 }
 return pts.sort(([a],[b])=>a.localeCompare(b)).slice(-30)
}
