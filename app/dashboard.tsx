'use client'
import React,{useEffect,useState,useRef,useCallback} from 'react'
import {ArrowDown,ArrowUp,ArrowDownUp,Bookmark,CalendarDays,ChartNoAxesCombined,Check,ChevronLeft,ChevronRight,CodeXml,Flame,GitFork,History,Info,Moon,RefreshCw,Search,Star,Sun,TrendingUp,X} from 'lucide-react'
import {type Repo,type Row,type Board,type PageData,pct,names,number,delta,rate,srcText,srcURL,prettyDay,dailyKey} from '@/lib/model'
import {Avatar,Language,Mark,Details,About,Menu,Pager} from './widgets'
import {describe} from '@/lib/describe'
import {Discover} from './discover'
import type {Scope} from '../lib/search'
type View='home'|'saved'|'past'|'discover'
type Measure='stars'|'add'|'pct'|'forks'
import type {Saved} from '../lib/favorites'
import {useFavorites} from './use-favorites'
import {AccountButton,AccountPanel} from './account'
const tabs=[['home','排行榜'],['discover','仓库搜索'],['saved','我的收藏'],['past','历史榜单']] as const
const periods=['daily','weekly','monthly'] as const
const size=12
function timeOf(r:Row){
 const date=r.day.slice(5).replace('-',' 月 ')+' 日'
 return date+(r.at?' '+new Date(r.at+28800000).toISOString().slice(11,16):'')
}
function defaultMeasure(b:Board):Measure {return b==='top'?'stars':'add'}
const rank=(r:Repo,m:Measure)=>m==='pct'?pct(r):r[m]
const key=(r:Repo)=>r.name.toLowerCase()
const isSnapshot=(r:Row)=>['archive','trending-web','nazsam'].includes(r.source)
function matches(r:Repo,q:string){return !q||[r.name,describe(r.name,r.desc),r.desc||'',r.lang].join(' ').toLowerCase().includes(q)}
function pickDate(d:string){return d.slice(5,7)+' 月 '+d.slice(-2)+' 日'}

export default function Dashboard({initial}:{initial:PageData}){
 const [live,setLive]=useState(initial)
 const [past,setPast]=useState<PageData>()
 const [day,setDay]=useState('')
 const [view,setView]=useState<View>('home')
 const [board,chooseBoard]=useState<Board>('daily')
 const [period,setPeriod]=useState<Board>('daily')
 const [sort,setSort]=useState<Measure>('add')
 const [asc,setAsc]=useState(false)
 const [loading,setLoading]=useState(false)
 const [working,setWorking]=useState(false)
 const [fail,setFail]=useState(false)
 const [query,setQuery]=useState('')
 const [language,setLanguage]=useState('全部语言')
 const [page,setPage]=useState(1)
 const [dark,setDark]=useState(false)
 const [detail,setDetail]=useState<Saved>()
 const [searchStart,setStart]=useState<{scope:Scope;q:string}>({scope:'github',q:''})
 const discover=view==='discover'
 const [about,showAbout]=useState(false)
 const [notice,tell]=useState('')
 const list=useRef<HTMLDivElement>(null)
 const input=useRef<HTMLInputElement>(null)
 const noticeId=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
 const pending=useRef(false)
 const tick=useRef(0)
 const saved=view==='saved',historical=view==='past'
 const rows=historical?(past?.rows||[]):live.rows
 const row=rows.find(r=>r.board===board)
 const source=row||live.rows[0]
 const top=board==='top'
 const q=query.trim().toLowerCase()
 const recorded=live.days
 const index=recorded.indexOf(day)
 const toast=useCallback((s:string)=>{clearTimeout(noticeId.current);tell(s);noticeId.current=setTimeout(()=>tell(''),3500)},[])
 const account=useFavorites(toast,saved)
 const {favorites}=account
 useEffect(()=>{setDetail(undefined);setPage(1)},[account.user?.id])
 const sync=useCallback(async(manual=false)=>{
  if(pending.current)return
  pending.current=true
  tick.current=Date.now()
  setWorking(true)
  try{
   const res=await fetch('/api/board'+(manual?'?manual=1':''),{method:'POST',headers:{'X-StarFlow':'sync'}})
   if(!res.ok)throw Error()
   const next=await res.json() as PageData
   if(!next.rows?.length)throw Error()
   setLive(next)
   if(manual)toast(next.cached?'已读取最近一次快照，请稍后再刷新':next.errors?.length===4?'暂时无法连接 GitHub，已保留上次快照':next.errors?.length?'部分榜单已更新，其余保留原快照':'榜单已更新')
  }catch{if(manual)toast('更新失败，已保留上次快照')}
  finally{pending.current=false;setWorking(false)}
 },[toast])
 useEffect(()=>{
  try{
   setDark(localStorage.getItem('starflow.theme')==='dark')
  }catch{}
  function shortcut(e:KeyboardEvent){
   if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!document.querySelector('dialog[open]')&&
     !document.activeElement?.matches('input,textarea,select')){
     e.preventDefault()
     const box=input.current||document.querySelector<HTMLInputElement>('.findLine input')
     box?.focus()
   }
   if(e.key==='Escape'&&document.activeElement===input.current){setQuery('');input.current?.blur()}
  }
  function poll(){if(!document.hidden&&Date.now()-tick.current>=599500)void sync()}
  const earliest=Math.min(...initial.rows.map(r=>r.at))
  tick.current=earliest
  poll()
  const timer=setInterval(poll,30000)
  document.addEventListener('visibilitychange',poll)
  window.addEventListener('keydown',shortcut)
  return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',poll);window.removeEventListener('keydown',shortcut);clearTimeout(noticeId.current)}
 },[sync,initial])
 useEffect(()=>{
  if(view!=='past'||!day)return
  const ctrl=new AbortController()
  setLoading(true);setFail(false)
  fetch('/api/board?day='+day,{signal:ctrl.signal}).then(r=>{if(!r.ok)throw Error();return r.json() as Promise<PageData>}).then(d=>{if(!ctrl.signal.aborted)setPast(d)}).catch(()=>{if(!ctrl.signal.aborted)setFail(true)}).finally(()=>{if(!ctrl.signal.aborted)setLoading(false)})
  return ()=>ctrl.abort()
 },[day,view])
 function mode(b:Board,keepQuery=false){
  chooseBoard(b);if(b!=='top')setPeriod(b)
  setSort(defaultMeasure(b));setAsc(false);setPage(1);setLanguage('全部语言')
  if(!keepQuery)setQuery('')
 }
 function discoverFrom(scope:Scope,q=''){
  setStart({scope,q:q.trim()})
  setView('discover')
  setQuery('')
  window.scrollTo(0,0)
 }
 function navigate(v:View){
  if(v==='discover'){discoverFrom('github');return}
  if(v==='past'){setDay(recorded.find(d=>d<dailyKey())||recorded[0]);setPast(undefined)}
  mode(v==='past'?'daily':v==='saved'?'daily':board);if(v==='saved')setSort('stars')
  setView(v)
 }
 function star(repo:Repo,b:Saved['board']){
  account.toggle({...repo,board:b,snapshot:repo.snapshot||source.day})
 }
 function changeSort(m:Measure){setAsc(m===sort?!asc:false);setSort(m);setPage(1)}
 function theme(){setDark(!dark);try{localStorage.setItem('starflow.theme',!dark?'dark':'light')}catch{}}
 function goDay(d:string){if(d&&d!==day){setDay(d);setPage(1);setLanguage('全部语言');setLoading(true)}}
 const repos=saved?favorites.map(f=>{
  const hit=live.rows.filter(b=>b.at>(f.refreshedAt||0)&&b.day>=(f.snapshot||'')&&
    b.items.some(r=>key(r)===key(f))).sort((a,b)=>b.at-a.at)[0]
  if(!hit)return f
  const r=hit.items.find(r=>key(r)===key(f))!
  return {...f,...r,add:r.add,board:hit.board,snapshot:hit.day}
 }):row?.items||[]
 const langs=Array.from(new Set(repos.map(r=>r.lang||'未标注'))).sort()
 const applies=langs.includes(language)?language:'全部语言'
 const filtered=repos.filter(r=>(applies==='全部语言'||(r.lang||'未标注')===applies)&&matches(r,q))
 filtered.sort((a,b)=>{
  const x=rank(a,sort),y=rank(b,sort)
  if(x==null||y==null)return x==null&&y==null?b.stars-a.stars:x==null?1:-1
  return (x-y)*(asc?1:-1)||b.stars-a.stars
 })
 const highest=Math.max(...filtered.map(r=>pct(r)||0),1)
 const current=Math.min(page,Math.max(1,Math.ceil(filtered.length/size)))
 const start=(current-1)*size
 const showRows=filtered.slice(start,start+size)
 const other=rows.filter(r=>r.board!==board&&r.items.some(i=>matches(i,q)))
 const isSaved=(r:Repo)=>favorites.some(f=>key(r)===key(f))
 function heading(m:Measure,label:string){return <button className={'headSort '+(sort===m?'ordered':'')} onClick={()=>changeSort(m)} title={'按'+label+'排序'}>{label}{sort!==m?<ArrowDownUp size={13}/>:asc?<ArrowUp size={14}/>:<ArrowDown size={14}/>}</button>}
 const showLoading=historical&&loading
 const displayDate=historical?day:source.day
 const feedDown=live.errors?.includes(board)
 const visibleSaved=saved||historical
 return <div className={'app'+(dark?' dark':'')}>
 <header><div className="wrap headerWrap">
 <button className="brand" onClick={()=>{mode('daily');setView('home')}} aria-label="StarFlow 首页"><img src="/favicon.svg" alt="" width={39} height={36}/>StarFlow</button>
 <nav>{tabs.map(([v,name])=><button key={v} className={view===v?'selected':''} onClick={()=>{if(view!==v)navigate(v)}} aria-current={view===v?'page':undefined}>{v==='saved'?<Bookmark/>:v==='past'?<History/>:v==='discover'?<Search/>:<ChartNoAxesCombined/>}{name}</button>)}</nav>
 <div className="actions">{!discover&&<div className="search"><Search size={18}/><input ref={input} value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}} placeholder={saved?'筛选我的收藏':'筛选当前榜单'} aria-label="搜索仓库或作者" maxLength={2048}
 onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&query.trim()&&!saved)discoverFrom(historical?'history':'github',query)}}/>{query?<button aria-label="清空搜索" onClick={()=>{setQuery('');setPage(1);input.current?.focus()}}><X size={16}/></button>:<kbd>/</kbd>}</div>}
 <button className="square theme" title={dark?'切换浅色模式':'切换深色模式'} aria-label={dark?'切换浅色模式':'切换深色模式'} onClick={theme}>{dark?<Sun/>:<Moon/>}</button>
 <button className="square dataBtn" title="数据说明" aria-label="数据说明" onClick={()=>showAbout(true)}><Info/></button>
 <AccountButton state={account}/>
 </div>
 </div></header>
 <main className="wrap">
 {discover?<Discover start={searchStart} disabled={account.busy||!account.ready} saved={isSaved}
   toggle={account.toggle} open={setDetail} past={(date,b)=>{
     setPast(undefined);setLoading(true);setDay(date);mode(b);setView('past');window.scrollTo(0,0)
   }}/>:<>
 <section className="hero">
 <h1>{saved?'我的收藏':historical?'历史榜单':'GitHub 开源风向榜'}</h1>
 <p>{saved?'把值得持续关注的开源项目留在这里。':historical?'按日期回看已收录的 GitHub 热门项目。':'追踪全球热门仓库，发现增长最快的开源项目'}</p>
 <div className="meta" title="北京时间">
 {historical?<><CalendarDays size={16}/>{prettyDay(day)}</>:saved?<><Bookmark size={15}/>{account.ready?'已收藏 '+favorites.length+' 个仓库 · ':'正在读取收藏'}{account.ready&&(account.user?(account.offline?'离线，待同步':account.checking?'同步中':'账号收藏'):'仅保存在当前浏览器')}</>:<>
 <span className={'status '+((feedDown||isSnapshot(source)||displayDate<dailyKey())?'archive':'')}/>
 <span>{isSnapshot(source)||feedDown||displayDate<dailyKey()?'快照':'更新于'} {timeOf(source)}</span>
 <i/><button disabled={working} onClick={()=>sync(true)}><RefreshCw size={15} className={working?'spin':''}/>{working?'更新中':'刷新'}</button>{!visibleSaved&&source.source.startsWith('trending:')&&<><i className="scope"/><button className="scope" onClick={()=>showAbout(true)}>收录 {source.items.length} 个仓库<Info size={14}/></button></>}</>}
 </div>
 </section>
 {saved&&account.ready&&<div className="syncBar">
   <div><strong>{account.user?'@'+account.user.login:'游客收藏'}</strong>
   <span>{!account.user?'登录后可跨设备同步并追踪收藏。':account.offline?'暂时无法同步，请重试。':account.candidates.length?'本机有 '+account.candidates.length+' 个游客收藏可合并。':'已开启跨设备同步，定期更新仓库数据。'}</span></div>
   <button onClick={()=>account.openAccount(true)}>{account.user?(account.candidates.length?'查看并合并':'管理账号'):'GitHub 登录'}</button>
 </div>}
 {historical&&<div className="datesBar"><button className="square" disabled={index===recorded.length-1} onClick={()=>goDay(recorded[index+1])} aria-label="上一日"><ChevronLeft/></button><Menu value={day} change={goDay} label="选择快照日期" icon={<CalendarDays size={16}/>} options={recorded} kind="calendar"/><button className="square" disabled={index<=0} onClick={()=>goDay(recorded[index-1])} aria-label="下一日"><ChevronRight/></button><span>已收录 {recorded.length} 天</span></div>}
 {q&&!saved&&<div className="expandSearch">
  <span>当前榜单匹配 {filtered.length} 个仓库</span>
  <button onClick={()=>discoverFrom('github',query)}>搜索 GitHub 全站</button>
  <button onClick={()=>discoverFrom('history',query)}>搜索全部历史</button>
 </div>}
 <div ref={list} className="controls">
 {saved?<h2>已收藏的仓库</h2>:<div className="tabs">
 <button className={!top?'selected':''} onClick={()=>{if(top||sort!=='add'||asc)mode(period,true)}} aria-pressed={!top}><Flame size={21} className="fire"/>涨星榜</button>
 <button className={top?'selected':''} onClick={()=>{if(!top||sort!=='stars'||asc)mode('top',true)}} aria-pressed={top}><Star size={20} className="yellow"/>总星榜</button>
 </div>}
 <div className="filters">
 {saved&&<button className="importLink" onClick={()=>discoverFrom('github')}><Search size={16}/>搜索或导入</button>}
 {!top&&!saved&&<div className="segments">{periods.map(b=><button key={b} className={board===b?'active':''} aria-pressed={board===b} onClick={()=>mode(b,true)}>{names[b]}</button>)}</div>}
 <Menu kind="langs" label="筛选编程语言" options={['全部语言',...langs]} value={applies} change={s=>{setLanguage(s);setPage(1)}} icon={<CodeXml size={17}/>}/>
 </div>
 </div>
 <section className={'panel '+(top||saved?'total':'rise')} aria-label={saved?'收藏的仓库':top?'总星榜':names[board]+'涨星榜'}>
 <div className="tableHead grid">
 <span className="rank">排名</span><span className="repoHead">仓库{!saved&&!top&&<span className="mobileSort">{heading("pct","增长率")}</span>}</span><span className="langCol">编程语言</span>
 <span className="stars">{heading('stars','Star 总数')}</span>
 <span className="adds">{saved?heading('forks','Fork 数'):heading('add',top?'较昨日':names[board]+'新增')}</span>
 <span className="ratio">{top?heading('forks','Fork 数'):saved?'数据日期':heading('pct','增长率')}</span>
 <span className="book">收藏</span>
 </div>
 {showLoading?<div className="empty"><span className="spinner"/>正在读取快照</div>:historical&&(fail||!row)?<div className="empty"><History size={32}/><h3>{fail?'快照加载失败':'当天未收录这一榜单'}</h3><button className="basic" onClick={()=>{mode('daily');if(fail)navigate('home')}}>{fail?'返回排行榜':'查看当日涨星榜'}</button></div>:showRows.length?showRows.map((r,i)=>{
 const has=isSaved(r)
 const boardFor=saved?(r as Saved).board:board
 const value=pct(r)
 const [owner,project]=r.name.split('/')
 const open=()=>setDetail({...r,board:boardFor,snapshot:r.snapshot||source.day})
 return <article key={r.name} className="repo grid" onClick={open}>
 <div className="rank"><Mark n={start+i+1}/></div>
 <div className="project"><Avatar key={owner} name={r.name}/><div className="bio">
 <button className="repoName" aria-label={'查看 '+r.name} title={r.name} onClick={e=>{e.stopPropagation();open()}}><span>{owner}</span><i>/</i><strong>{project}</strong></button>
 <p>{describe(r.name,r.desc)||'在 GitHub 查看项目详情'}</p>
 <div className="mobileInfo"><Language lang={r.lang}/><span><Star className="yellow" size={13}/>{number(r.stars)}</span></div>
 </div></div>
 <div className="langCol"><Language lang={r.lang}/></div>
 <div className="stars"><Star className="yellow" size={16}/>{number(r.stars)}</div>
 <div className={'adds '+(saved||r.add==null?'':r.add<0?'neg':'positive')}>
 {saved?<><GitFork size={15}/>{r.forks!=null?number(r.forks):'—'}</>:r.add==null?'—':<>{r.add>0&&<TrendingUp size={16}/>}{delta(r.add)}</>}
 {!top&&!saved&&<small>{rate(r)}</small>}
 </div>
 <div className="ratio">
 {top?<><GitFork size={15}/>{r.forks==null?'—':number(r.forks)}</>:saved?pickDate(r.snapshot||source.day):<><span>{rate(r)}</span>{value!=null&&<div className="bar"><div style={{width:Math.max(0,value/highest)*100+'%'}}/></div>}</>}
 </div>
 <div className="book"><button disabled={account.busy||!account.ready} className={'square save '+(has?'on':'')} aria-label={(has?'取消收藏 ':'收藏 ')+r.name} aria-pressed={has} title={has?'取消收藏':'收藏项目'} onClick={e=>{e.stopPropagation();star(r,boardFor)}}><Bookmark size={19} fill={has?'currentColor':'none'}/></button></div>
 </article>}):<div className="empty">
 {saved&&!account.ready?<span className="spinner"/>:saved&&!favorites.length?<><Bookmark size={35}/><h3>还没有收藏的项目</h3><p>搜索公开仓库或粘贴链接，点击书签即可收藏。</p><button className="primary" onClick={()=>discoverFrom('github')}>搜索 GitHub 仓库</button></>:<><Search size={30}/><h3>没有找到匹配的仓库</h3>
 <div className="alternatives">{q&&!saved&&other.map(o=><button className="basic" onClick={()=>mode(o.board,true)} key={o.board}>查看{o.board==='top'?'总星榜':names[o.board]+'涨星榜'}</button>)}
 <button className="basic" onClick={()=>{setQuery('');setLanguage('全部语言');setPage(1)}}>清空筛选</button></div></>}
 </div>}
 {!showLoading&&!!showRows.length&&<Pager count={filtered.length} size={size} page={current} change={n=>{setPage(n);list.current?.scrollIntoView({block:'start',behavior:'smooth'})}}/>}
 </section>
 </>}
 <footer><div>{!discover&&!saved&&row?<><a href={srcURL(row)} rel="noreferrer" target="_blank">{srcText(row)}</a> · {row.day} {top?'· 公开仓库前 100 名':'· 仅统计入选仓库'}</>:'StarFlow · 星流'}</div><div className="footerLinks"><a href="https://github.com/starmyth/starflow" target="_blank" rel="noreferrer">GitHub 源码</a><button onClick={()=>showAbout(true)}><Info size={15}/>数据说明</button></div></footer>
 </main>
 {detail&&<Details busy={account.busy||!account.ready} notice={notice} repo={detail} saved={isSaved(detail)} save={()=>star(detail,detail.board)} close={()=>setDetail(undefined)}/>}
 <AccountPanel state={account}/>
 {about&&<About row={source} close={()=>showAbout(false)}/>}
 {notice&&<div role="status" className="toast">{notice.includes('收藏')&&<Check size={17}/>}{notice}</div>}
 </div>
}
