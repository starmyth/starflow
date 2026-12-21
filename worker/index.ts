import {search} from './search'
import {refreshFavorites} from './tracking'
import {accounts} from './account'
import {WorkerEntrypoint} from 'cloudflare:workers'
import {read, update} from '../lib/boards'
import {fetchGroup, type FetchGroup} from '../lib/provider'
import {boards, type Board, type PageData, type Row} from '../lib/model'
import seed from '../lib/seed.json'
import {GET as avatar} from './avatar'
import {GET as history} from './history'

// This named entrypoint is internal. Visitors cannot supply fetch URLs or database values.
export class FeedReader extends WorkerEntrypoint {
  async load(board:Board, offset:number) { return fetchGroup(board,offset) }
}

function reader(ctx:ExecutionContext):FetchGroup {
  return async (board,offset)=>await ctx.exports.FeedReader.load(board,offset)
}
const json=(data:PageData)=>Response.json(data,{headers:{'Cache-Control':'private, no-store'}})
const error=(status:number)=>new Response(null,{status})

async function board(req:Request, url:URL, ctx:ExecutionContext) {
  if(req.method==='POST'){
    if(req.headers.get('x-starflow')!=='sync' ||
      req.headers.get('origin')!==url.origin ||
      req.headers.get('sec-fetch-site')==='cross-site')return error(403)
    return json(await update(url.searchParams.has('manual'),reader(ctx)))
  }
  if(req.method!=='GET')return error(405)
  const day=url.searchParams.get('day')||undefined
  if(day&&!/^\d{4}-\d\d-\d\d$/.test(day))return error(400)
  try{return json(await read(day))} catch (cause) {
    console.error('Could not read D1 rankings',cause)
    if(day) return error(503)
    return json({rows:boards.map(b=>seed.find(row=>row.board===b) as Row),
      days:[...new Set(seed.map(row=>row.day))].sort().reverse(),errors:[...boards]})
  }
}

export default {
  async fetch(request:Request,_env:Cloudflare.Env,ctx:ExecutionContext):Promise<Response>{
    const url=new URL(request.url)
    if(url.pathname.startsWith('/auth/')||url.pathname==='/api/me'||url.pathname==='/api/favorites'){
      try{return await accounts(request,_env,url)}catch{return Response.json({error:503},{status:503,headers:{'Cache-Control':'private, no-store'}})}
    }
    try {
      if(url.pathname==='/api/search')return await search(request,_env.DB)
      if(url.pathname==='/api/board')return await board(request,url,ctx)
      if(request.method!=='GET')return error(405)
      if(url.pathname==='/api/avatar')return await avatar(request)
      if(url.pathname==='/api/history')return await history(request)
      return error(404)
    } catch(cause) {
      console.error('API request failed',cause)
      return error(503)
    }
  },
  async scheduled(_event:ScheduledController,_env:Cloudflare.Env,ctx:ExecutionContext) {
    if(_event.cron==="17 * * * *")return refreshFavorites(_env.DB)
    ctx.waitUntil(_env.DB.prepare("DELETE FROM sessions WHERE expires_at<=?").bind(Date.now()).run())
    const result=await update(true, reader(ctx))
    if(result.errors?.length) {
      console.warn('Unavailable feeds',result.errors)
      if(result.errors.length===boards.length)throw new Error('No new rankings available')
    }
  }
} satisfies ExportedHandler<Cloudflare.Env>
