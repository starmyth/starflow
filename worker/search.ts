import {normalize,pageSize,type Query,type Results} from '../lib/search'
import {cleanItem} from '../lib/favorites'
import {dailyKey} from '../lib/model'
import {summaryMatches} from '../lib/describe'
import {readBody} from './body'
import {GithubError,searchGithub} from './github'

type Match={item:string;board:string;day:string;appearances:number;total:number}
async function archive(params:Query,db:D1Database):Promise<Results>{
  const {q,lang,stars,days,sort,page}=params
  const term=q.toLowerCase()
  const since=days?dailyKey(Date.now()-(days-1)*86400000):''
  const order=sort==='stars'?'stars DESC, day DESC':sort==='updated'?'day DESC, stars DESC':
    'CASE WHEN name=?1 THEN 0 WHEN instr(name,?1)>0 THEN 1 ELSE 2 END, day DESC, stars DESC'
  // Query the entire public archive, not the most recent date selector or any user's bookmarks.
  // Rank after filtering so an older description or language can still be found.
  const result=await db.prepare(`
    WITH entries AS (
      SELECT r.day,r.at,r.board,j.value item,lower(json_extract(j.value,'$.name')) name,
        json_extract(j.value,'$.stars') stars, lower(json_extract(j.value,'$.lang')) lang
      FROM rankings r,json_each(r.items) j WHERE r.day>=?2
    ), matches AS (
      SELECT *,row_number() OVER(PARTITION BY name ORDER BY day DESC,at DESC,board) pos,
        count(*) OVER(PARTITION BY name) appearances
      FROM entries WHERE (?3='' OR lang=?3) AND stars>=?4
        AND (?1='' OR instr(name,?1) OR instr(lang,?1) OR
          instr(lower(json_extract(item,'$.desc')),?1) OR name IN (SELECT value FROM json_each(?5)))
    )
    SELECT day,board,item,appearances,count(*) OVER() total FROM matches WHERE pos=1
    ORDER BY ${order},name LIMIT ?6 OFFSET ?7
  `).bind(term,since,lang.toLowerCase(),stars,JSON.stringify(term?summaryMatches(term):[]),
      pageSize,(page-1)*pageSize).all<Match>()
  const items=result.results.flatMap(row=>{
    const item=cleanItem({...JSON.parse(row.item),board:row.board,snapshot:row.day})
    return item?[{...item,appearances:row.appearances}]:[]
  })
  return {items,total:result.results[0]?.total||0}
}

export async function search(req:Request,db:D1Database){
  const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{
    'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}})
  if(req.method!=='POST')return reply({error:405},405)
  if(req.headers.get('origin')!==new URL(req.url).origin||req.headers.get('sec-fetch-site')==='cross-site')
    return reply({error:403},403)
  try{
    const params=normalize(await readBody(req,4096))
    if(!params)return reply({error:400},400)
    return reply(await (params.scope==='history'?archive(params,db):searchGithub(params)))
  }catch(e){
    if(e instanceof GithubError)return reply({error:e.status,retryAfter:e.retryAfter},e.status)
    return reply({error:503},503)
  }
}
