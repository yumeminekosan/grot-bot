"use client";
import {useEffect,useRef,useState} from "react";
import twitterText from "twitter-text";
import {Activity,Check,Copy,FilePenLine,FileText,Heart,Link2,MessageCircle,PenLine,Quote,Radio,ScanLine,Send,UsersRound,UserRoundPlus,Verified,ChevronDown} from "lucide-react";
import {api,bodyTitle,count,Draft,fmt,Person,samplePeople,Signal} from "./data";

export function Chip({kind}:{kind:string}) {return <span className={"chip "+(kind==="blue"?"blue":"debate")}><i/>{kind==="blue"?"蓝互关":"观点分歧"}</span>;}
export function Metrics({signal}:{signal:Signal}) {return <span className="metrics"><span title="回复"><MessageCircle/>{count(signal.replies)}</span><span title="引用"><Quote/>{count(signal.quotes)}</span><span title="喜欢"><Heart/>{count(signal.likes)}</span></span>;}
export function RadarPlot({signals,selected,select}:{signals:Signal[];selected:string;select:(id:string)=>void}) {
 const pts=signals.slice(0,12);
 const share=(s:Signal)=>s.replies/(s.replies+s.quotes+s.likes+1);
 const byShare=[...pts].sort((a,b)=>share(a)-share(b)||a.id.localeCompare(b.id));
 return <div className="plot-wrap"><div className="plot" role="group" aria-label="讨论雷达图，半径表示信号强度，方位按回复占比排列">
   <div className="ring r1"/><div className="ring r2"/><div className="ring r3"/><div className="ring r4"/>
   <div className="axis axis-x"/><div className="axis axis-y"/><div className="sweep"/><div className="center-mark"/>
   {pts.map((s)=>{const angle=byShare.findIndex(item=>item.id===s.id)*2*Math.PI/pts.length - 1.1;
    const distance=12+s.score*.31;
    return <button key={s.id} title={bodyTitle(s.body)} aria-label={"查看："+bodyTitle(s.body)} aria-pressed={s.id===selected} onClick={()=>select(s.id)} className={"blip "+(s.kind==="blue"?"cool ":"")+(s.id===selected?"focus":"")} style={{left:(50+Math.cos(angle)*distance)+"%",top:(50+Math.sin(angle)*distance)+"%"}}/>;
   })}
  </div><div className="plot-scale"><i/>半径 · 信号强度</div></div>;
}
type PeopleProps={signal:Signal;demo:boolean;notify:(s:string)=>void};
function Participants({signal,demo,notify}:PeopleProps) {
 const [people,setPeople]=useState<Person[]>([]),[more,setMore]=useState(false),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const generation=useRef(0);
 useEffect(()=>{const gen=++generation.current;setError("");setBusy(false);setPeople([]);setMore(false);setLoaded(false);
   if(demo) {setPeople(signal.id==="sample-blue"?samplePeople:samplePeople.slice(1));setLoaded(true);return;}
   api<{people:Person[];loaded:boolean;more:boolean}>("people?id="+encodeURIComponent(signal.id)).then(r=>{if(gen===generation.current){setPeople(r.people);setMore(r.more);setLoaded(r.loaded);}}).catch(e=>{if(gen===generation.current)setError(e.message);});
   return ()=>{generation.current++;};
 },[demo,signal.id,signal.people_loaded,signal.more]);
 async function load() {const gen=generation.current;setBusy(true);setError("");try {
   await api("people/load",{id:signal.id});const r=await api<{people:Person[];loaded:boolean;more:boolean}>("people?id="+encodeURIComponent(signal.id));
   if(gen===generation.current){setPeople(r.people);setMore(r.more);setLoaded(r.loaded);notify("评论名单已更新");}
 }catch(e){if(gen===generation.current)setError(e instanceof Error?e.message:"读取失败");}finally{if(gen===generation.current)setBusy(false);}}
 return <div className="participants"><div className="subhead"><h4>评论参与者</h4><span className="mono">{people.length} 人</span></div>
   <p className="helper">{demo?"下列是示例参与者。":"按账号去重，覆盖 X 近期搜索可见的公开回复与楼中楼。"}{!demo&&more?" 还有下一页。":""}</p>
   {people.map(p=><div className="person" key={p.uid}><span className="avatar">{[...p.name][0]}</span><div><b>{p.name}{!!p.blue&&<Verified size={14} aria-label="蓝标"/>}</b>{p.handle&&<small>@{p.handle}</small>}</div>{!demo&&<a className="small-button" href={"https://x.com/intent/follow?user_id="+p.uid} target="_blank" rel="noreferrer"><UserRoundPlus size={14}/>关注</a>}</div>)}
   {!demo&&loaded&&!people.length&&<p className="helper">这一页未返回可见参与者。</p>}
   {!demo&&<button className="neutral full" onClick={load} disabled={busy}><ChevronDown size={16}/>{busy?"正在读取…":loaded?(more?"读取下一页评论":"更新评论名单"):"读取评论名单"}</button>}
   {error&&<p className="alert" role="alert">{error}</p>}
 </div>;
}
export function Detail({signal,demo,hasModel,make,openModel,pending,notify}:{signal?:Signal;demo:boolean;hasModel:boolean;make:(s:Signal,manual?:boolean)=>void;openModel:()=>void;pending:boolean;notify:(s:string)=>void}) {
 return <section className="panel detail" id="signal-detail" aria-label="信号详情">
  <div className="panel-head"><span className="eyeline"><ScanLine size={18}/>信号详情</span>{signal&&<span className="detail-code mono">{demo?"DEMO":"X API"}</span>}</div>
  {!signal?<div className="empty compact"><Radio/><h3>等待选中信号</h3><p>扫描后，选择一条线索查看正文。</p></div>:<div className="detail-body">
   <div className="row detail-labels"><Chip kind={signal.kind}/><span className="meta">{demo?signal.topic:signal.handle?"@"+signal.handle:"公开帖子"}</span></div>
   <h3 className="detail-title">{bodyTitle(signal.body)}</h3>{signal.body.includes("\n")&&<p className="source-copy">{signal.body.split("\n").slice(1).join("\n").trim()}</p>}
   <Metrics signal={signal}/>{!demo&&<a className="text-link original" href={"https://x.com/i/web/status/"+signal.id} target="_blank" rel="noreferrer"><Link2 size={14}/>查看 X 原帖</a>}
   <div className="intensity"><div className="subhead"><span><Activity size={15}/>信号强度</span><b className="mono">{signal.score}<small> / 100</small></b></div><div className="meter"><i style={{width:signal.score+"%"}}/></div><p>综合分歧措辞、回复和引用占比。</p></div>
   {signal.kind==="blue"?<Participants signal={signal} demo={demo} notify={notify}/>:<div className="draft-cta">
    <button className="dark-button full" onClick={()=>demo||hasModel?make(signal):openModel()} disabled={pending}><FilePenLine size={17}/>{pending?"正在处理…":demo?"生成示例草稿":hasModel?"用 Grok 起草":"连接 Grok 起草"}</button>
    {!demo&&<button className="plain full" disabled={pending} onClick={()=>make(signal,true)}><PenLine size={14}/>自己写观点</button>}
   </div>}
  </div>}
 </section>;
}
export function Drafts({items,selected,pick,demo,handle,save,publish,pending,notify,openRadar}:{items:Draft[];selected:string;pick:(id:string)=>void;demo:boolean;handle:string;save:(d:Draft,body:string)=>Promise<boolean>;publish:(d:Draft,body:string)=>void;pending:boolean;notify:(s:string)=>void;openRadar:()=>void}) {
 const draft=items.find(d=>d.id===selected)||items[0];
 const [body,setBody]=useState("");
 useEffect(()=>{setBody(draft?.body||"");},[draft?.id,draft?.updated,draft?.body]);
 const parsed=twitterText.parseTweet(body);
 return !draft?<div className="panel empty large"><span className="empty-icon"><FilePenLine size={26}/></span><h3>草稿箱还是空的</h3><p>从一条分歧线索开始，生成观点后就能在这里编辑。</p><button className="primary" onClick={openRadar}><Radio size={16}/>去看讨论</button></div>:
 <div className="draft-layout"><section className="panel"><div className="panel-head"><span className="eyeline"><FileText size={18}/>全部草稿</span><span className="numb">{items.length}</span></div>{items.map(d=><button key={d.id} className={"draft-row "+(d.id===draft.id?"selected":"")} onClick={()=>pick(d.id)}><span className="draft-row-tag">{d.status==="posted"?(d.automatic?"自动发布":"已发布"):d.status==="draft"?"待编辑":"待核对"}</span><strong>{bodyTitle(d.title)}</strong><span className="meta">{fmt(d.updated)}</span></button>)}</section>
  <section className="panel"><div className="panel-head"><span className="eyeline"><PenLine size={18}/>观点编辑器</span><span className="detail-code mono">{demo?"DEMO":"X"}</span></div>
   <div className="editor-body"><p className="meta">来源 · {bodyTitle(draft.title)}</p>
   <label htmlFor="draft-body">发帖正文</label><textarea id="draft-body" rows={8} value={body} readOnly={draft.status!=="draft"} onChange={e=>setBody(e.target.value)} maxLength={4000}/>
   <div className="editor-count"><span>{demo?"示例草稿保存在当前浏览器":"目标账号 @"+handle}</span><span className={parsed.weightedLength>280?"danger mono":"mono"}>{parsed.weightedLength} / 280</span></div>
   {draft.status==="draft"?<div className="form-actions"><button className="neutral" disabled={pending||!body.trim()} onClick={()=>void save(draft,body)}><Check size={15}/>保存草稿</button>
    {demo?<button className="primary" disabled={!body.trim()} onClick={async()=>{try{await navigator.clipboard.writeText(body);notify("草稿已复制");}catch{notify("请在编辑框中选择并复制正文");}}}><Copy size={15}/>复制正文</button>:
    <button className="primary" disabled={pending||!parsed.valid||!body.trim()} onClick={()=>publish(draft,body)}><Send size={15}/>{pending?"处理中…":"发布到 X"}</button>}</div>:
    <div className="connected-note">{draft.status==="posted"?<><Check size={16}/>已发布 <a href={"https://x.com/i/web/status/"+draft.x_post} target="_blank" rel="noreferrer">查看帖子</a></>:<>发布结果待核对 <a href={"https://x.com/"+handle} target="_blank" rel="noreferrer">查看账号主页</a></>}</div>}
   </div></section></div>;
}
