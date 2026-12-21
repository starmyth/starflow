export type Board = 'daily' | 'weekly' | 'monthly' | 'top'
export const boards: Board[] = ['daily', 'weekly', 'monthly', 'top']
export type Repo = { name: string; stars: number; add?: number; lang: string; forks?: number; desc?: string; snapshot?:string }
export type Row = { day: string; board: Board; source: string; at: number; items: Repo[] }
export type PageData = { rows: Row[]; days: string[]; errors?: string[]; updated?: string[]; cached?:boolean }
export type Point = [string,number]
export const dailyKey = (t=Date.now()) => new Date(t+28800000).toISOString().slice(0,10)
export const nameOK = (name:string) => /^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/.test(name) && !['..','.'].includes(name.split('/')[1])
export const pct = (r:Repo) => r.add!=null && r.stars>r.add ? r.add*100/(r.stars-r.add) : null
export const number = (n:number) => n.toLocaleString('en-US')
export const delta = (n:number) => (n>0?'+':'')+number(n)
export const rate = (r:Repo) => {
 const value = pct(r)
 if(value==null) return r.add!=null && r.stars===r.add ? '新上榜':'—'
 return (value>0 && value<.01?'<0.01':value.toFixed(2))+'%'
}
export const prettyDay = (day:string) => day.replace(/^(\d+)-(\d+)-(\d+)$/, '$1 年 $2 月 $3 日')
export const names:Record<Board,string> = {daily:'今日', weekly:'本周', monthly:'本月', top:'总榜'}
export const links:Record<string,string> = {
  github:'https://github.com/search?q=stars%3A%3E10000&type=repositories&s=stars&o=desc',
  nazsam:'https://github.com/nazsam/github-top-repos/blob/main/docs/most-starred.md',
  evan:'https://github.com/EvanLi/Github-Ranking/blob/master/Top100/Top-100-stars.md',
  webtop:'https://github.com/search?q=stars%3A%3E10000&type=repositories&s=stars&o=desc'
}
export const srcURL = (row:Row) => links[row.source] || (row.source==='archive' ? 'https://tierlist.tech/daily/'+row.day+'.html' : 'https://github.com/trending?since='+row.board)
export const srcText = (row:Row) => ({github:'GitHub Search API',archive:'Tierlist · Trending 存档',nazsam:'GitHub Top Repos 存档',evan:'GitHub Ranking',webtop:'GitHub Search'} as Record<string,string>)[row.source] || 'GitHub Trending'
