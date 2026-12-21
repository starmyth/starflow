import {dailyKey,nameOK} from '../lib/model'
import type {Saved} from '../lib/favorites'
import {pageSize,repository,type Query,type Results} from '../lib/search'

export class GithubError extends Error {
  constructor(readonly status:number,readonly retryAfter?:number){super('Public GitHub request failed')}
}
async function api(path:string){
  const res=await fetch('https://api.github.com'+path,{
    signal:AbortSignal.timeout(8500),redirect:'manual',
    headers:{'User-Agent':'StarFlow-GitHub-Explorer/1.0',Accept:'application/vnd.github+json'}
  })
  if(res.status===429||res.status===403){
    const wait=Number(res.headers.get('retry-after'))||Number(res.headers.get('x-ratelimit-reset'))-Date.now()/1000
    throw new GithubError(429,Math.min(3600,wait>0?Math.ceil(wait):60))
  }
  if(!res.ok)throw new GithubError(res.status===404||res.status===422?res.status:502)
  return res.json() as Promise<unknown>
}
function parseRepo(value:unknown):Saved|null{
  if(!value||typeof value!=='object')return null
  const r=value as Record<string,unknown>
  const {full_name:name,stargazers_count:stars,forks_count:forks}=r
  if(r.private!==false||(r.visibility!=null&&r.visibility!=='public')||
     typeof name!=='string'||!nameOK(name)||typeof stars!=='number'||!Number.isSafeInteger(stars)||stars<0)return null
  const item:Saved={name,stars,board:'github',snapshot:dailyKey(),
    lang:typeof r.language==='string'?r.language.slice(0,64):'',
    desc:typeof r.description==='string'?r.description.slice(0,480):''}
  if(typeof forks==='number'&&Number.isSafeInteger(forks)&&forks>=0)item.forks=forks
  if(typeof r.pushed_at==='string'&&Number.isFinite(Date.parse(r.pushed_at)))item.pushed=dailyKey(Date.parse(r.pushed_at))
  return item
}
export async function lookup(name:string) {
  if(!nameOK(name))throw new GithubError(400)
  const item=parseRepo(await api('/repos/'+name))
  if(!item||item.name.toLowerCase()!==name.toLowerCase())throw new GithubError(404)
  return item
}
export async function searchGithub(params:Query):Promise<Results>{
  const {q,stars,days,lang,sort,page}=params
  const name=repository(q)
  if(name){
    if(page!==1)throw new GithubError(400)
    return {items:[await lookup(name)],total:1,exact:true}
  }
  const parts=[q,'is:public']
  if(lang)parts.push('language:"'+lang+'"')
  if(stars)parts.push('stars:>='+stars)
  if(days)parts.push('pushed:>='+new Date(Date.now()-days*86400000).toISOString().slice(0,10))
  const args=new URLSearchParams({q:parts.filter(Boolean).join(' '),per_page:String(pageSize),page:String(page)})
  if(sort!=='best'){args.set('sort',sort);args.set('order','desc')}
  const r=await api('/search/repositories?'+args) as {total_count:number;items:unknown[];incomplete_results?:boolean}
  if(!r||!Array.isArray(r.items)||!Number.isSafeInteger(r.total_count)||r.total_count<0)throw new GithubError(502)
  const items=r.items.map(parseRepo).filter((x):x is Saved=>!!x)
  return {items,total:r.total_count,partial:!!r.incomplete_results||items.length!==r.items.length}
}
