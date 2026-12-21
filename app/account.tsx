import {Bookmark,Cloud,CloudOff,LogOut,RefreshCw,UserRound} from 'lucide-react'
import type {useFavorites} from './use-favorites'
import {Dialog} from './widgets'
type State=ReturnType<typeof useFavorites>

function Github(){
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="currentColor" stroke="none">
    <path d="M12 .8a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2.14c-3.21.7-3.89-1.36-3.89-1.36-.52-1.34-1.28-1.69-1.28-1.69-1.05-.72.08-.71.08-.71 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.56-.29-5.26-1.29-5.26-5.71 0-1.26.45-2.3 1.19-3.12-.12-.3-.52-1.48.11-3.08 0 0 .97-.31 3.17 1.19a10.9 10.9 0 0 1 5.77 0c2.21-1.5 3.17-1.19 3.17-1.19.64 1.6.24 2.78.12 3.08.74.82 1.19 1.86 1.19 3.12 0 4.43-2.7 5.41-5.28 5.7.42.36.79 1.06.79 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .8Z"/>
  </svg>
}
export function AccountButton({state:s}:{state:State}){
  const label=s.user?'@'+s.user.login:'GitHub 登录'
  return <button aria-label={s.user?'管理账号 '+label:label}
    className={'accountButton'+(s.user?' signed':'')} onClick={()=>s.openAccount(true)} disabled={!s.ready} title={label}>
    {s.user?<UserRound size={17}/>:<Github/>}<span>{s.ready?label:'连接中'}</span>
  </button>
}
export function AccountPanel({state:s}:{state:State}){
  if(!s.showAccount)return null
  const user=s.user
  return <Dialog title={user?'账号与同步':'登录星流'} close={()=>s.openAccount(false)}>
    <div className="accountPanel">
      <div className="accountBadge">{user?<Cloud size={24}/>:<Bookmark size={23}/>}</div>
      <h2>{user?'@'+user.login:'在每台设备上查看收藏'}</h2>
      {user?<><p>已收藏 {s.favorites.length} 个仓库。使用同一个 GitHub 账号登录其他设备，即可查看和管理。</p>
        {s.candidates.length>0&&<section className="mergeBox">
          <h3>本机有 {s.candidates.length} 个未合并的游客收藏</h3>
          <p>只添加云端没有的项目，保留本机副本。共用电脑时，请先核对列表。</p>
          <details><summary>查看待合并的仓库</summary><ul>{s.candidates.map(r=><li key={r.name}>{r.name}</li>)}</ul></details>
          <div className="dialogFoot"><button className="basic" disabled={s.busy} onClick={()=>s.openAccount(false)}>暂不合并</button>
          <button className="primary" disabled={s.busy} onClick={()=>void s.merge()}>{s.busy?'处理中…':'合并到当前账号'}</button></div>
        </section>}
        <div className="accountSync"><button disabled={s.busy||s.checking} onClick={()=>void s.reload()}><RefreshCw className={s.checking?'spin':''} size={16}/>{s.checking?'正在同步':s.offline?'重试同步':'立即同步'}</button>
          <button disabled={s.busy} onClick={()=>void s.logout()}><LogOut size={16}/>退出登录</button>
        </div></>:<>
        <p>使用 GitHub 登录后，手机和电脑共用一个收藏夹。游客收藏只有在你确认合并后才会上传。</p>
        {s.enabled?<a href="/auth/github" className="githubLogin"><Github/>使用 GitHub 登录</a>:
        <button className="basic" disabled={s.checking} onClick={()=>void s.reload()}><CloudOff size={17}/>登录暂不可用，重新检查</button>}
        <button className="continueGuest" onClick={()=>s.openAccount(false)}>继续使用游客收藏</button>
      </>}
      {s.message&&<p role="alert" className="syncError">{s.message}</p>}
      <p className="privacy">星流只读取 GitHub 公开身份，保存账号 ID、用户名和你选择收藏的项目。星流定期按仓库名查询公开数据，保留最近 30 次追踪记录。收藏不会改变 GitHub Star，也不会公开显示。</p>
    </div>
  </Dialog>
}
