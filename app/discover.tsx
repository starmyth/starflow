import {useEffect,useRef,useState} from 'react'
import {ArrowUpRight,Bookmark,Check,ChevronRight,GitFork,History,Link2,Search,Star,X} from 'lucide-react'
import {defaults,githubLimit,normalize,pageSize,repository,type Query,type Results,type Scope} from '../lib/search'
import {type Saved} from '../lib/favorites'
import {names,number,type Board} from '../lib/model'
import {describe} from '../lib/describe'
import {Avatar,Language,Pager} from './widgets'

type Props={
  start:{scope:Scope;q:string}
  disabled:boolean
  saved:(r:Saved)=>boolean
  toggle:(r:Saved)=>void
  open:(r:Saved)=>void
  past:(day:string,board:Board)=>void
}
const languages=['Python','TypeScript','JavaScript','Rust','C++','Go','Java','C#','C','Swift','Jupyter Notebook','Kotlin','Dart','Shell','Vue','Ruby','PHP']
const samples=['机器人','LLM','computer vision','Android','self-hosted']
const errors:Record<number,string>={
  400:'请检查关键词或仓库链接。仅支持 GitHub 公开仓库。',
  404:'未找到公开仓库。请检查仓库名称，或使用迁移后的新链接。',
  422:'GitHub 未能识别这些条件，请简化关键词或筛选条件。'
}
export function Discover({start,disabled,saved,toggle,open,past}:Props){
  const initial={...defaults(start.scope),q:repository(start.q)||start.q}
  const [form,edit]=useState(initial)
  const [request,send]=useState<Query|undefined>(()=>start.q?normalize(initial)??undefined:undefined)
  const [results,show]=useState<Results>()
  const [error,report]=useState(start.q&&!request?errors[400]:'')
  const [loading,wait]=useState(!!request)
  const input=useRef<HTMLInputElement>(null)
  const history=form.scope==='history'
  const exact=!history&&!!repository(form.q)
  const limit=history?Infinity:githubLimit
  function update(change:Partial<Query>){
    edit({...form,...change,page:1})
    send(undefined);report('');show(undefined);wait(false)
  }
  function run(next:Query){
    const cleaned=normalize(next)
    if(!cleaned){report(!next.q.trim()?'请输入关键词或选择筛选条件。':errors[400]);return}
    edit(cleaned)
    show(undefined);report('');wait(true);send(cleaned)
  }
  useEffect(()=>{
    if(!request)return
    const ctrl=new AbortController()
    const timer=setTimeout(()=>ctrl.abort(),14000)
    let active=true
    async function find(){
      try{
        const res=await fetch('/api/search',{method:'POST',credentials:'omit',cache:'no-store',
          headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal:ctrl.signal})
        const value=await res.json() as Results&{retryAfter?:number}
        if(!active)return
        if(res.status===429){report('GitHub 请求频率已达上限，请在 '+(value.retryAfter||60)+' 秒后重试。');return}
        if(errors[res.status]){report(errors[res.status]);return}
        if(!res.ok||!Array.isArray(value.items))throw Error()
        show(value)
      }catch{
        if(active)report(history?'暂时无法读取历史榜单，请稍后再试。':'暂时无法连接 GitHub，可稍后重试或搜索历史榜单。')
      }finally{clearTimeout(timer);if(active)wait(false)}
    }
    void find()
    return ()=>{active=false;clearTimeout(timer);ctrl.abort()}
  },[request,history])
  function switchTo(scope:Scope){
    if(scope===form.scope)return
    update({...defaults(scope),q:form.q})
    input.current?.focus()
  }
  function example(q:string){run({...defaults(form.scope),q})}
  return <section className="discover">
    <div className="hero findHero">
      <h1>仓库搜索</h1>
      <p>{history?'从历次榜单中找回收录过的项目。':'搜索公开项目，或粘贴 GitHub 仓库链接。'}</p>
    </div>
    <div className="controls">
      <div className="tabs">
        <button className={history?'':'selected'} aria-pressed={!history} onClick={()=>switchTo('github')}><Search size={19}/>GitHub 全站</button>
        <button className={history?'selected':''} aria-pressed={history} onClick={()=>switchTo('history')}><History size={20}/>历史收录</button>
      </div>
    </div>
    <form className="panel findForm" onSubmit={e=>{e.preventDefault();run({...form,page:1})}}>
      <div className="findLine">
        <div className="search">
          {exact?<Link2 size={20}/>:<Search size={19}/>}
          <input aria-label="仓库关键词或链接" ref={input} autoFocus={!start.q} autoComplete="off" spellCheck={false}
            placeholder={history?'仓库名、作者、语言或项目简介':'关键词、作者/仓库 或 GitHub 链接'}
            maxLength={2048} value={form.q} onChange={e=>update({q:e.target.value})}/>
          {form.q&&<button type="button" aria-label="清空关键词" onClick={()=>{update({q:''});input.current?.focus()}}><X size={18}/></button>}
        </div>
        <button className="primary" disabled={loading}>{loading?'查找中':exact?'读取仓库':'搜索'}</button>
      </div>
      {exact?<p className="findHint">已识别 {repository(form.q)}，只读取公开信息。点击结果右侧的书签即可收藏。</p>:
      <div className="findFilters">
        <label>编程语言<input list="languages" value={form.lang} maxLength={40} placeholder="全部语言" onChange={e=>update({lang:e.target.value})}/></label>
        <datalist id="languages">{languages.map(lang=><option key={lang} value={lang}/>)}</datalist>
        <label>最低 Star 数<input type="number" min="0" max="1000000000" inputMode="numeric" value={form.stars||''} placeholder="不限" onChange={e=>update({stars:Number(e.target.value)})}/></label>
        <label>{history?'收录时间':'最近推送'}<select value={form.days} onChange={e=>update({days:Number(e.target.value)})}>
          <option value={0}>不限时间</option>{[7,30,90,365].map(n=><option key={n} value={n}>近 {n} 天</option>)}
        </select></label>
        <label>排序方式<select value={form.sort} onChange={e=>update({sort:e.target.value as Query['sort']})}>
          <option value="best">最佳匹配</option><option value="stars">Star 最多</option><option value="updated">{history?'最近收录':'最近更新'}</option>
        </select></label>
        <button className="resetFilters" type="button" onClick={()=>update({...defaults(form.scope),q:form.q})}>重置筛选</button>
      </div>}
    </form>
    {!loading&&!error&&!results&&<div className="searchIdeas">
      <div><h2>{history?'回看往期榜单':'试试这些关键词'}</h2>
      <p>{history?'按仓库去重，展示最近一次符合条件的记录。':'也可以输入完整仓库名，直接查看未上榜的项目。'}</p></div>
      <div className="ideas">{history?<button onClick={()=>example('')}>浏览全部历史仓库 <ChevronRight size={16}/></button>:
        [...samples,'facebook/react'].map(q=><button key={q} onClick={()=>example(q)}>{q}</button>)}</div>
    </div>}
    <div aria-live="polite" role="status">
      {loading&&<div className="loading"><span className="spinner"/>{history?'正在检索历史榜单':'正在查询 GitHub'}</div>}
      {error&&<div className="empty"><h3>暂时无法显示结果</h3><p>{error}</p>
       <div className="alternatives"><button className="basic" onClick={()=>run(form)}>重试</button>
        {!history&&<button className="basic" onClick={()=>switchTo('history')}>切换到历史收录</button>}</div></div>}
      {results&&<div className="findSummary">
        <strong>{results.exact?'已找到公开仓库':number(results.total)+' 个匹配仓库'}</strong>
        {results.total>limit&&<span>可浏览前 1,000 个，请用筛选缩小范围。</span>}
        {results.partial&&<span>GitHub 仅返回部分结果。</span>}
        {history&&<span>按仓库去重，展示最近一次匹配的快照。</span>}
      </div>}
    </div>
    {results&&request&&<div className="panel">
      {results.items.length?results.items.map(r=>{
        const has=saved(r)
        const [owner,project]=r.name.split('/')
        return <article className="hit repo" key={r.name}>
          <div className="project">
            <Avatar name={r.name}/>
            <div className="bio">
              <button className="repoName" title={r.name} onClick={()=>open(r)} aria-label={'查看 '+r.name}><span>{owner}</span><i>/</i><strong>{project}</strong></button>
              <p>{describe(r.name,r.desc)||'暂无项目简介'}</p>
              <div className="hitStats">
                <span><Star className="yellow" size={15}/>{number(r.stars)}</span>
                {r.forks!=null&&<span><GitFork size={15}/>{number(r.forks)}</span>}
                {r.lang&&<Language lang={r.lang}/>}
                {r.board==='github'?r.pushed&&<span>推送于 {r.pushed}</span>:
                  <button onClick={()=>{if(r.board!=='github'&&r.snapshot)past(r.snapshot,r.board)}}>{r.snapshot} · {names[r.board]}{r.board==='top'?'':'涨星榜'}<ChevronRight size={14}/></button>}
              </div>
            </div>
          </div>
          <div className="hitActions">
            <a href={'https://github.com/'+r.name} rel="noreferrer" target="_blank" aria-label={'在 GitHub 打开 '+r.name} className="square"><ArrowUpRight size={19}/></a>
            <button className={'basic'+(has?' chosen':'')} aria-label={(has?'取消收藏 ':'收藏 ')+r.name} aria-pressed={has} disabled={disabled} onClick={()=>toggle(r)}>
              {has?<Check size={17}/>:<Bookmark size={17}/>}<span>{has?'已收藏':'收藏'}</span>
            </button>
          </div>
        </article>
      }):<div className="empty"><Search size={30}/><h3>没有找到匹配的仓库</h3>
        <p>{history?'试试更短的关键词，或在 GitHub 全站搜索。':'请调整筛选条件，或直接粘贴 GitHub 仓库链接。'}</p>
        <button className="basic" onClick={()=>update({...defaults(form.scope),q:form.q})}>清除筛选条件</button></div>}
      {results.total>pageSize&&<Pager count={Math.min(limit,results.total)} page={request.page} size={pageSize} change={page=>{
        run({...request,page});input.current?.scrollIntoView({block:'center'})
      }}/>}
    </div>}
    <p className="findHint">{history?'历史搜索仅读取星流的公开榜单。':'提交后将向 GitHub 查询公开信息。搜索词不会写入星流数据库。'}</p>
  </section>
}
