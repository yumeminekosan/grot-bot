"use client";
import {useEffect,useRef,useState} from "react";
import {X,Copy,Link2,Settings2,Check,Radio,KeyRound,Plug,ShieldCheck} from "lucide-react";
import ModelFields from "./model-fields";
import {api,Status,fmt,ModelConnection} from "./data";
export type SettingsTab="account"|"model"|"scan";
type Props={info:Status;initial:SettingsTab;onClose:()=>void;reload:()=>Promise<Status>;notice:(s:string)=>void;loadError:string};
export default function Settings({info,initial,onClose,reload,notice,loadError}:Props) {
 const dialog=useRef<HTMLDialogElement>(null);
 const [tab,setTab]=useState(initial),[id,setId]=useState(info.clientId),[secret,setSecret]=useState(""),[key,setKey]=useState(""),[model,setModel]=useState(info.model),[enabled,setEnabled]=useState(info.connected?info.enabled:true),[autoPublish,setAutoPublish]=useState(info.connected&&info.autoPublish),[keywords,setKeywords]=useState(info.keywords),[busy,setBusy]=useState(""),[err,setErr]=useState("");
 useEffect(()=>{const d=dialog.current;d?.showModal();return ()=>{d?.close();};},[]);
 const [connection,setConnection]=useState<ModelConnection>({provider:info.provider,baseUrl:info.baseUrl,protocol:info.protocol,model:info.model});
 const changedEndpoint=connection.provider!==info.provider||connection.baseUrl!==info.baseUrl||connection.protocol!==info.protocol;
 const callback=info.callback||(typeof location!=="undefined"?location.origin+"/api/x/callback":"");
 async function act(job:string,action:()=>Promise<void>) {
   if(busy)return;setBusy(job);setErr("");try {await action();}catch(e){setErr(e instanceof Error?e.message:"操作未完成。");}finally{setBusy("");}
 }
 const select=(t:SettingsTab)=>{setTab(t);setErr("");};
 return <dialog className="settings" ref={dialog} aria-labelledby="settings-title" onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===dialog.current)onClose();}}>
   <div className="dialog-in"><div className="dialog-head"><div className="row"><span className="icon-tile"><Settings2 size={21}/></span><h2 id="settings-title">连接设置</h2></div><button className="square" aria-label="关闭设置" onClick={onClose}><X size={19}/></button></div>
   <div className="settings-tabs" role="group" aria-label="设置分类">{([["account","X 账号",Plug],["model","写作模型",KeyRound],["scan","后台扫描",Radio]] as const).map(([v,label,Icon])=><button key={v} className={tab===v?"active":""} aria-pressed={tab===v} onClick={()=>select(v)}><Icon size={16}/>{label}</button>)}</div>
   {loadError&&<p className="alert" role="status">{loadError}</p>}
   {tab==="account"&&<form onSubmit={e=>{e.preventDefault();act("connect",async()=>{const r=await api<{authorizeUrl:string}>("x/connect",{clientId:id,clientSecret:secret,enabled,autoPublish:enabled&&autoPublish});setSecret("");setKey("");window.top!.location.href=r.authorizeUrl;});}}>
    <div className="section-intro"><h3>{info.connected?"已连接 @"+info.handle:info.clientId?"用你的 X 账号授权":"用平常的 X 账号就能看帖"}</h3>
     <p>{info.clientId?"授权会打开 X。选好账号后，在 X 确认即可。":"后台自动扫描需要站点配置一次 X OAuth 应用。设好后，使用平常的 X 账号授权即可。"}</p></div>
    {!info.clientId&&<a className="primary" href="https://yumeminekosan.github.io/grot-bot/">打开简易首页</a>}
    <details className="app-setup"><summary>设置 X 开发者应用</summary>
    <p className="helper">只在首次配置或更换应用时填写。把回调地址登记到你的 X 应用，再填入该应用的凭据。</p>
    <label>回调地址</label><div className="copybox"><code>{callback}</code><button type="button" className="square" aria-label="复制回调地址" onClick={()=>act("copy",async()=>{await navigator.clipboard.writeText(callback);notice("已复制回调地址");})}><Copy size={16}/></button></div>
    <a className="text-link" href="https://developer.x.com/" target="_blank" rel="noreferrer"><Link2 size={14}/>打开 X 开发者控制台</a>
    <label htmlFor="x-id">Client ID</label><input id="x-id" autoComplete="off" value={id} onChange={e=>setId(e.target.value)} placeholder="X 应用的 OAuth 2.0 Client ID" required/>
    <label htmlFor="x-secret">Client Secret <small>Web App 或 Bot 类型需填写</small></label><input id="x-secret" type="password" autoComplete="new-password" value={secret} onChange={e=>setSecret(e.target.value)} placeholder={info.hasClientSecret?"已保存，留空沿用":"公开客户端可留空"}/>
    </details>
    {(id.trim()||info.connected)&&<><label className="check-line"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/><span>授权后每小时扫描，配置模型 后，每轮最多起草一条观点。</span></label>
    {enabled&&<label className="check-line"><input type="checkbox" checked={autoPublish} onChange={e=>setAutoPublish(e.target.checked)}/><span>授权自动发布原创观点，每 24 小时最多 1 条。有实际分歧的热门讨论也会参与筛选，重复观点或判断不清的内容保留草稿。</span></label>}
    <p className="footnote"><ShieldCheck size={15}/>凭据在服务端加密保存，可随时暂停自动发帖或断开 X。</p>
    <div className="form-actions"><button className="primary" disabled={!!busy}><Link2 size={16}/>{busy==="connect"?"正在连接…":enabled&&autoPublish?"授权 X 并启用自动发帖":info.connected?"重新授权 X":"去 X 授权"}</button>{info.connected&&<button type="button" className="plain" disabled={!!busy} onClick={()=>act("disconnect",async()=>{await api("x/disconnect",{});await reload();setEnabled(false);setAutoPublish(false);notice("本站连接已断开，后台扫描已停止。");})}>断开连接</button>}</div></>}
    {info.connected&&<a className="text-link secondary-link" href="https://x.com/settings/connected_apps" target="_blank" rel="noreferrer">管理 X 端的应用授权</a>}
   </form>}
   {tab==="model"&&<form onSubmit={e=>{e.preventDefault();act("model",async()=>{const r=await api<{model:string}>("model",{...connection,key});setKey("");setConnection({...connection,model:r.model});await reload();notice("模型接口已验证并保存");});}}>
    <div className="section-intro"><h3>接入你的写作模型</h3><p>支持 Grok、Claude 与相容中转。起草与审稿会使用所填接口的额度。</p></div>
    <ModelFields value={connection} onChange={setConnection} apiKey={key} setKey={setKey} required={!info.hasModel||changedEndpoint} disabled={!!busy}/>
    <div className="form-actions"><button className="primary" disabled={!!busy}><Check size={16}/>{busy==="model"?"正在验证…":"验证并保存"}</button>{info.hasModel&&<button type="button" className="plain" disabled={!!busy} onClick={()=>act("remove",async()=>{await api("model/remove",{});setKey("");await reload();notice("已移除模型金钥");})}>移除金钥</button>}</div>
   </form>}
   {tab==="scan"&&<form onSubmit={e=>{e.preventDefault();act("scan",async()=>{await api("preferences",{keywords,enabled:info.connected&&enabled,autoPublish:enabled&&autoPublish});await reload();notice("扫描规则已保存");});}}>
     <div className="section-intro"><h3>监测范围</h3><p>抽样搜索近七天的中文原创帖。每轮每类最多读取 25 条搜索结果，另行识别“蓝互关”等表述。</p></div>
     <label htmlFor="keywords">关注的关键词 <small>最多 6 个，以逗号分开</small></label><input id="keywords" value={keywords} onChange={e=>setKeywords(e.target.value)} required/>
     <label className="check-line"><input type="checkbox" checked={info.connected&&enabled} disabled={!info.connected} onChange={e=>setEnabled(e.target.checked)}/><span>每小时后台扫描，页面关闭后继续运行。有可用模型时自动起草一条观点。</span></label>
     <label className="check-line"><input type="checkbox" checked={info.connected&&enabled&&autoPublish} disabled={!info.connected||!enabled||!info.hasModel} onChange={e=>setAutoPublish(e.target.checked)}/><span>自动发原创观点，每 24 小时最多 1 条。发布前核对账号趋势和近期发帖，重复稿或事实不清的稿件留给你审阅。</span></label>
     <div className="status-lines"><span>上次成功扫描<b>{fmt(info.lastOk)}</b></span><span>后台调度最近签到<b>{info.heartbeat?fmt(info.heartbeat):"等待首次签到"}</b></span></div>
     <p className="helper">分歧措辞、回复与引用的数量和占比共同影响排序。高分表示值得查看，不能据此判断舆论立场。</p>
     <div className="form-actions"><button className="primary" disabled={!!busy}><Check size={16}/>{busy==="scan"?"正在保存…":"保存扫描规则"}</button></div>
   </form>}
   {err&&<p role="alert" className="alert">{err}</p>}
   </div></dialog>;
}
