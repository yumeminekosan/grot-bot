"use client";
import {useEffect,useRef,useState} from "react";
import twitterText from "twitter-text";
import {FilePenLine,PenLine,Send,X} from "lucide-react";
import {api,Status} from "./data";

export default function QuickDraft({info,close,reload}:{info:Status;close:()=>void;reload:()=>Promise<Status>}) {
 const dialog=useRef<HTMLDialogElement>(null);
 const [source,setSource]=useState(""),[body,setBody]=useState(""),[key,setKey]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{const d=dialog.current;d?.showModal();try{const saved=JSON.parse(sessionStorage.getItem("grot-quick-draft")||"{}");if(typeof saved.source==="string")setSource(saved.source);if(typeof saved.body==="string")setBody(saved.body);}catch{}return ()=>{d?.close();};},[]);
 function persist(s:string,b:string){try{sessionStorage.setItem("grot-quick-draft",JSON.stringify({source:s,body:b}));}catch{}}
 async function compose(){setBusy(true);setError("");try{const r=await api<{body:string}>("manual/compose",{source,key});setKey("");setBody(r.body);persist(source,r.body);await reload();}catch(e){setError(e instanceof Error?e.message:"起草失败。");}finally{setBusy(false);}}
 const parsed=twitterText.parseTweet(body);
 return <dialog className="settings" ref={dialog} aria-labelledby="quick-title" onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===dialog.current)close();}}><div className="dialog-in editor-body">
  <div className="dialog-head"><div className="row"><span className="icon-tile"><FilePenLine size={20}/></span><h2 id="quick-title">从原帖起草</h2></div><button className="square" onClick={close} aria-label="关闭起草"><X size={18}/></button></div>
  <p className="helper" style={{marginTop:12}}>没有 X 开发者应用也可以使用。贴入公开原帖，用已连接的模型起草或自己写，再到 X 确认发布。</p>
  <label htmlFor="quick-source">原帖正文</label><textarea id="quick-source" className="short-area" rows={3} maxLength={1400} placeholder="粘贴想回应的公开帖子…" value={source} onChange={e=>{setSource(e.target.value);persist(e.target.value,body);}}/>
  {!info.hasModel&&<><label htmlFor="quick-key">Vibi 密钥 <small>使用 Grok 时需要</small></label><input id="quick-key" type="password" autoComplete="new-password" placeholder="输入新生成的中转密钥" value={key} onChange={e=>setKey(e.target.value)}/></>}
  <button className="neutral quick-generate" disabled={busy||!source.trim()||(!info.hasModel&&!key.trim())} onClick={compose}><PenLine size={15}/>{busy?"正在起草…":"起草观点"}</button>
  <p className="helper">起草会将上面的正文发送到你设置的接口，使用你的模型额度。</p>
  <label htmlFor="quick-body">观点草稿</label><textarea id="quick-body" className="short-area" rows={4} maxLength={4000} placeholder="在这里写下或编辑你的观点…" value={body} onChange={e=>{setBody(e.target.value);persist(source,e.target.value);}}/>
  <div className="editor-count"><span>正文只在你点开 X 时带入发帖框。</span><span className={parsed.weightedLength>280?"danger mono":"mono"}>{parsed.weightedLength} / 280</span></div>
  {body.trim()&&parsed.valid?<a className="primary" href={"https://twitter.com/intent/tweet?"+new URLSearchParams({text:body})} target="_blank" rel="noreferrer"><Send size={16}/>在 X 中确认发布</a>:<button className="primary full" disabled><Send size={16}/>在 X 中确认发布</button>}
  {error&&<p className="alert" role="alert">{error}</p>}
 </div></dialog>;
}
