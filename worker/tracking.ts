import {lookup,GithubError} from './github'
import {nameOK} from '../lib/model'

const hour=3600000
const batchSize=12

// A single anonymous lookup per public repo across accounts. No public history is
// created from private saves. UPDATE alone can never recreate a removed bookmark.
export async function refreshFavorites(db:D1Database){
  const now=Date.now()
  const due=await db.prepare(`
    SELECT repo_key, min(coalesce(json_extract(item,'$.nextCheck'),0)) due
    FROM favorites GROUP BY repo_key HAVING due<=? ORDER BY due,repo_key LIMIT ?
  `).bind(now,batchSize).all<{repo_key:string}>()
  for(const {repo_key:key} of due.results){
    if(!nameOK(key))continue
    let item
    try{item=await lookup(key)}
    catch(e){
      const limited=e instanceof GithubError&&e.status===429
      const delay=e instanceof GithubError&&e.status===404?24:3
      await db.prepare("UPDATE favorites SET item=json_set(item,'$.nextCheck',?) WHERE repo_key=?")
        .bind(now+delay*hour,key).run()
      if(limited)break
      continue
    }
    const {name,stars,forks,lang,desc,pushed,snapshot}=item
    // Keep the original source and saved_at. Remove stale growth numbers. Keep
    // at most one observation per Beijing day, capped at 30 per private record.
    const patch=JSON.stringify({name,stars,forks:forks??null,lang,desc,pushed:pushed??null,
      snapshot,add:null,refreshedAt:now,nextCheck:Math.floor(now/hour)*hour+24*hour})
    await db.prepare(`
      UPDATE favorites SET item=json_set(json_patch(item,?1),'$.trail',
        json_insert(json(CASE
          WHEN json_extract(item,'$.trail[#-1][0]')=?2 THEN json_remove(json_extract(item,'$.trail'),'$[#-1]')
          WHEN json_array_length(item,'$.trail')>=30 THEN json_remove(json_extract(item,'$.trail'),'$[0]')
          ELSE coalesce(json_extract(item,'$.trail'),'[]') END),'$[#]',json_array(?2,?3)))
      WHERE repo_key=?4
    `).bind(patch,snapshot,stars,key).run()
  }
}
