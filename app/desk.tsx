"use client";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {Activity,Check,ChevronDown,Clock3,FilePenLine,Link2,Radio,ScanLine,Search,Settings2,SlidersHorizontal,UsersRound,X} from "lucide-react";
import {api,blankStatus,bodyTitle,Draft,fmt,samples,sampleText,Signal,Status} from "./data";
import {Chip,Detail,Drafts,Metrics,RadarPlot} from "./panels";
import Settings,{SettingsTab} from "./settings";

type View="radar"|"drafts"|"blue";
const pages={radar:{title:"讨论雷达",sub:"捕捉 X 上的分歧观点与互关讨论。",icon:Radio},drafts:{title:"草稿箱",sub:"编辑候选观点，查看发布结果。",icon:FilePenLine},blue:{title:"互关观察",sub:"从蓝互关讨论中找到参与对话的人。",icon:UsersRound}};
const demoKey="grot-demo-drafts-v1";
export default function Desk() {
 const [info,setInfo]=useState<Status>(blankStatus),[loadError,setLoadError]=useState(""),[mode,setMode]=useState<"demo"|"live">("demo"),[view,setView]=useState<View>("radar");
 const [filter,setFilter]=useState("all"),[query,setQuery]=useState(""),[sort,setSort]=useState("score"),[selected,setSelected]=useState("sample-ai"),[draftId,setDraftId]=useState("");
 const [settings,setSettings]=useState<SettingsTab|null>(null),[busy,setBusy]=useState(""),[toast,setToast]=useState(""),[actionError,setActionError]=useState(""),[demoDrafts,setDemoDrafts]=useState<Draft[]>([]),[demoScan,setDemoScan]=useState(0);
 const toastTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),initialized=useRef(false),busyRef=useRef(false);
 const demo=mode==="demo";
 const notify=useCallback((s:string)=>{setToast(s);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(""),4000);},[]);
 const reload=useCallback(async()=>{const s:Status=await api<Status>("state");setInfo(s);setLoadError("");return s;},[]);
 useEffect(()=>{if(initialized.current)return;initialized.current=true;
   try{const old=JSON.parse(localStorage.getItem(demoKey)||"[]");if(Array.isArray(old))setDemoDrafts(old.filter(d=>d&&typeof d.source==="string"&&typeof d.body==="string"&&d.status==="draft").slice(0,12));}catch{}
   const u=new URL(location.href),code=u.searchParams.get("x");
   const requested=u.searchParams.get("settings");
   if (requested==="account" || requested==="scan" || requested==="model") {setSettings(requested);u.searchParams.delete("settings");history.replaceState(null,"",u.pathname+u.search+u.hash);}if(code){u.searchParams.delete("x");history.replaceState(null,"",u.pathname+u.search+u.hash);}
   (async()=>{try{const s=await reload();if(s.connected){setMode("live");setSelected("");}
     if(code==="connected"){notify("X 账号已连接 @"+s.handle);if(s.enabled&&!s.lastAttempt){setBusy("scan");try{await api("scan",{});}catch(e){setActionError(e instanceof Error?e.message:"扫描失败");}finally{setBusy("");await reload();}}}
     if(code && code!=="connected"){setSettings("account");setActionError(s.issue||(code==="expired"?"授权请求已经过期，请重新连接。":"本次 X 授权未完成。"));}
   }catch(e){setLoadError(e instanceof Error?e.message:"服务暂时不可用。");}})();
 },[reload,notify]);
 useEffect(()=>{if(!info.connected||!info.enabled)return;let stopped=false;const timer=setInterval(async()=>{
   if(document.visibilityState!=="visible"||busyRef.current)return;
   try{const s=await reload();const t=Date.now()/1000;
     if(!stopped&&s.enabled&&t-s.heartbeat>5400&&t-s.lastAttempt>3600){await api("scan",{});if(!stopped)await reload();}
   }catch(e){if(!stopped)setLoadError(e instanceof Error?e.message:"刷新失败。");}
 },60000);return ()=>{stopped=true;clearInterval(timer);};},[info.connected,info.enabled,reload]);
 const source=demo?samples:info.signals, drafts=demo?demoDrafts:info.drafts;
 const filtered=useMemo(()=>source.filter(s=>(view!=="blue"||s.kind==="blue")&&(view==="blue"||filter==="all"||s.kind===filter)&&(!query||[s.body,s.handle,s.topic].join(" ").toLowerCase().includes(query.toLowerCase()))).sort((a,b)=>sort==="new"?b.created-a.created:b.score-a.score||b.created-a.created),[source,view,filter,query,sort]);
 const current=filtered.find(s=>s.id===selected)||filtered[0];
 const blueCount=source.filter(s=>s.kind==="blue").length;
 function go(v:View){setView(v);setFilter("all");setQuery("");setActionError("");if(v==="blue")setSelected(source.find(s=>s.kind==="blue")?.id||"");window.scrollTo({top:0,behavior:"smooth"});}
 function pick(id:string){setSelected(id);if(window.matchMedia("(max-width: 760px)").matches)requestAnimationFrame(()=>document.getElementById("signal-detail")?.scrollIntoView({behavior:"smooth",block:"start"}));}
 async function task(label:string,work:()=>Promise<void>){if(busyRef.current)return false;busyRef.current=true;setBusy(label);setActionError("");try{await work();return true;}catch(e){setActionError(e instanceof Error?e.message:"操作未完成。");return false;}finally{busyRef.current=false;setBusy("");}}
 function keepDemo(next:Draft[]){setDemoDrafts(next);try{localStorage.setItem(demoKey,JSON.stringify(next));}catch{notify("草稿已保留在当前页面，浏览器存储不可用。");}}
 async function launchScan(){if(demo){setDemoScan(Math.floor(Date.now()/1000));notify("已扫描 "+samples.length+" 条内置示例");return;}
   if(!info.connected){setSettings("account");return;}
   await task("scan",async()=>{try{const r=await api<{issue:string;count:number}>("scan",{});notify(r.issue||("扫描完成，匹配 "+r.count+" 条线索"));}finally{await reload();}});
 }
 async function make(s:Signal,manual=false){await task("draft",async()=>{let id:string;
   if(demo){id=s.id;const t=Math.floor(Date.now()/1000);if(!demoDrafts.some(d=>d.id===id))keepDemo([{id,source:s.id,title:bodyTitle(s.body),body:sampleText[s.id]||"",status:"draft",x_post:"",created:t,updated:t},...demoDrafts]);}
   else {id=(await api<{id:string}>(manual?"draft/write":"draft/make",{id:s.id})).id;await reload();}
   setDraftId(id);go("drafts");
 });}
 async function save(d:Draft,body:string){return task("save",async()=>{if(demo){const updated=Math.max(Math.floor(Date.now()/1000),d.updated+1);keepDemo(demoDrafts.map(x=>x.id===d.id?{...x,body,updated}:x));}else{await api("draft/save",{id:d.id,updated:d.updated,body});await reload();}notify("草稿已保存");});}
 async function publish(d:Draft,body:string){await task("publish",async()=>{try{await api("draft/publish",{id:d.id,updated:d.updated,body,confirm:true});notify("已发布到 X");}finally{await reload();}});}
 const changeMode=(m:string)=>{if(m==="live"&&!info.connected){setSettings("account");return;}setMode(m==="live"?"live":"demo");setSelected("");setDraftId("");setQuery("");setActionError("");};
 return <div className="shell">
  <aside className="rail"><a className="brand" href="#" onClick={e=>{e.preventDefault();go("radar");}}><img src="/radar-icon.png" alt=""/><span>Grot<b>Bot</b></span></a>
   <div className="rail-group"><span className="rail-label">工作空间</span><nav aria-label="主导航">{(Object.keys(pages) as View[]).map(v=>{const Icon=pages[v].icon;return <button type="button" key={v} className={"nav-item "+(view===v?"active":"")} aria-current={view===v?"page":undefined} onClick={()=>go(v)}><Icon size={19}/>{pages[v].title}{v==="drafts"&&drafts.length>0&&<span className="nav-count">{drafts.length}</span>}</button>;})}</nav></div>
   <div className="rail-tail"><button className="nav-item settings-link" onClick={()=>setSettings("scan")}><SlidersHorizontal size={18}/>扫描设置</button><div className="account-mini"><span className="x-mark">𝕏</span><div><b>{info.connected?"@"+info.handle:"X 账号"}</b><small><i className={info.connected?"online":""}/>{info.connected?"已授权":"尚未连接"}</small></div><button className="icon-only" onClick={()=>setSettings("account")} aria-label="管理账号"><Settings2 size={16}/></button></div></div>
  </aside>
  <main className="workspace"><header className="topbar"><div className="crumb"><span className="mobile-brand"><img src="/radar-icon.png" alt=""/>Grot Bot</span><span className="desktop-only">工作台</span><span className="slash">/</span><b>{pages[view].title}</b></div>
   <div className="row top-controls"><div className={"mode-select "+(!demo?"live":"")}><i/><select aria-label="数据来源" value={mode} onChange={e=>changeMode(e.target.value)}><option value="demo">示例模式</option><option value="live">账号数据</option></select><ChevronDown size={12}/></div><button className="neutral connect" onClick={()=>setSettings("account")}><Link2 size={15}/>{info.connected?"账号设置":"连接 X"}</button></div></header>
   <div className="content"><div className="heading"><div><h1>{pages[view].title}</h1><p>{pages[view].sub}</p></div><div className="row desk-heading-actions"><a className="quiet-button" href="/auto">自動發帖</a><a className="quiet-button compose-link" href="/compose"><FilePenLine size={16}/>写观点</a>{view==="radar"&&<button className="quiet-button tune" onClick={()=>setSettings("scan")}><SlidersHorizontal size={16}/>扫描规则</button>}</div></div>
   {(actionError||(!demo&&info.issue)||(!demo&&loadError))&&<div role="alert" className="alert main-alert">{actionError||info.issue||loadError}{actionError&&<button aria-label="关闭提示" className="icon-only" onClick={()=>setActionError("")}><X size={16}/></button>}</div>}
   {view==="radar"&&<section className="radar-card" aria-label="扫描概览"><div className="hero-copy"><div className="kicker"><span className="pulse-icon"/><span>SIGNAL MONITOR</span></div><div className="hero-count"><strong>{String(source.length).padStart(2,"0")}</strong><div><b>条讨论线索</b><span>{demo?"内置示例 · 中文讨论":"近七日 · 最近匹配"}</span></div></div>
     <div className="hero-legend"><span><i/>观点分歧 <b>{source.length-blueCount}</b></span><span><i/>蓝互关 <b>{blueCount}</b></span></div>
     <button className="scan-button" disabled={!!busy} onClick={()=>!info.connected&&demo?setSettings("account"):launchScan()}><ScanLine size={17}/>{busy==="scan"?"正在扫描…":!info.connected&&demo?"连接 X 开始监测":demo?"试扫示例":"立即扫描"}</button></div>
     <RadarPlot signals={source} selected={current?.id||""} select={id=>{setFilter("all");setQuery("");pick(id);}}/>
    </section>}
   {view==="drafts"?<Drafts items={drafts} selected={draftId} pick={setDraftId} demo={demo} handle={info.handle} save={save} publish={publish} pending={!!busy} notify={notify} openRadar={()=>go("radar")}/>:
    <div className="feed-layout"><section className="panel feed"><div className="panel-head"><div className="row"><span className="eyeline">{view==="blue"?<UsersRound size={18}/>:<Activity size={18}/>} {view==="blue"?"互关帖":"信号流"}</span><span className="numb">{filtered.length}</span></div><div className="sort"><select aria-label="排序方式" value={sort} onChange={e=>setSort(e.target.value)}><option value="score">按强度</option><option value="new">按时间</option></select><ChevronDown size={13}/></div></div>
     <div className="feed-tools">{view!=="blue"&&<div className="filters" role="group" aria-label="信号类型">{[["all","全部"],["debate","观点分歧"],["blue","蓝互关"]].map(([k,l])=><button className={filter===k?"on":""} key={k} aria-pressed={filter===k} onClick={()=>setFilter(k)}>{l}</button>)}</div>}
     <label className="feed-search"><Search size={16}/><input aria-label="筛选内容" placeholder="筛选内容" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
     {filtered.length?filtered.map(s=><button className={"signal "+(s.id===current?.id?"chosen":"")} key={s.id} onClick={()=>pick(s.id)} aria-pressed={s.id===current?.id}>
       <span className="signal-inner"><span className="signal-tags"><Chip kind={s.kind}/><span className="meta">{demo?s.topic:s.handle?"@"+s.handle:"公开帖子"}</span></span><strong>{bodyTitle(s.body)}</strong><Metrics signal={s}/></span>
       <span className="score"><b>{s.score}</b><small>强度</small></span></button>):<div className="empty compact"><Search/><h3>{source.length?"没有匹配的线索":"暂无线索"}</h3><p>{source.length?"换个筛选条件试试。":"运行一次扫描，新的讨论会出现在这里。"}</p>{source.length>0&&<button className="plain" onClick={()=>{setQuery("");setFilter("all");}}>清除筛选</button>}</div>}
    </section>
    <Detail signal={current} demo={demo} hasModel={info.hasModel} make={make} openModel={()=>setSettings("model")} pending={!!busy} notify={notify}/></div>}
    <footer className="desk-footer"><span><i/>{demo?"示例工作区":info.autoPublish?"自动原创发帖已开启":info.enabled?"后台扫描已开启":"手动扫描"}</span><span><Clock3 size={13}/>{demo?(demoScan?"示例扫描 "+fmt(demoScan):"内置示例数据"):(info.lastOk?"最近扫描 "+fmt(info.lastOk):"尚未扫描")}</span></footer>
   </div></main>
   <nav className="mobile-nav" aria-label="移动导航">{(Object.keys(pages) as View[]).map(v=>{const I=pages[v].icon;return <button key={v} onClick={()=>go(v)} className={v===view?"active":""}><I size={19}/>{pages[v].title}</button>;})}<button onClick={()=>setSettings("account")}><Settings2 size={19}/>设置</button></nav>
   {settings&&<Settings info={info} initial={settings} onClose={()=>setSettings(null)} reload={reload} notice={notify} loadError={loadError}/>}
   {toast&&<div className="toast" role="status"><Check size={16}/>{toast}</div>}
 </div>;
}
