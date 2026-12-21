"use client";
import {FormEvent, useEffect, useRef, useState} from "react";
import {CirclePause, ExternalLink, FilePenLine, Radio, Zap} from "lucide-react";
import {api, fmt, ModelConnection, Status} from "../data";
import ModelFields from "../model-fields";
import "../compose/write.css";
import "./style.css";

export default function AutoPosts() {
  const [account,setAccount]=useState<Status|null>(null);
  const [connection,setConnection]=useState<ModelConnection>({provider:"custom",baseUrl:"",protocol:"openai",model:""});
  const [key,setKey]=useState(""),[appId,setAppId]=useState(""),[secret,setSecret]=useState("");
  const [keywords,setKeywords]=useState("人工智能,创作,工作"),[consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const lock=useRef(false);
  function apply(state:Status) {
    setAccount(state); setKeywords(state.keywords); setConsent(state.autoPublish&&state.enabled);
    setConnection({provider:state.provider,baseUrl:state.baseUrl,protocol:state.protocol,model:state.model});
  }
  async function load() { const state=await api<Status>("state"); apply(state); return state; }
  useEffect(()=>{
    const url=new URL(location.href),result=url.searchParams.get("x");
    if(result){setNotice(result==="connected"?"X 已連接。確認下方設定，即可開始。":"X 授權未完成，請查看下方原因後重試。");url.searchParams.delete("x");history.replaceState(null,"",url.pathname+url.search);}
    void load().catch(e=>setError(e.message));
  },[]);
  const running=Boolean(account?.connected&&account.enabled&&account.autoPublish);
  const needsApp=Boolean(account&&!account.clientId&&!account.siteAppReady);
  const endpointChanged=!!account&&(connection.provider!==account.provider||connection.baseUrl!==account.baseUrl||connection.protocol!==account.protocol);
  const modelChanged=endpointChanged||connection.model!==account?.model;
  const needsKey=!account?.hasModel||endpointChanged;
  async function submit(e:FormEvent) {
    e.preventDefault();
    if(!account||lock.current)return;
    lock.current=true;setBusy("正在測試接口…");setError("");setNotice("");
    try {
      if(key.trim()||modelChanged||!account.hasModel||!account.model){await api("model",{...connection,key:key.trim()});setKey("");}
      if(!account.connected){
        if(needsApp&&!appId.trim()){await load();setNotice("模型接口已驗證並儲存。還差一次 X 應用設定，填好後即可連接。");return;}
        setBusy("正在連接 X…");
        const result=await api<{authorizeUrl:string}>("x/connect",{clientId:appId.trim(),clientSecret:secret,keywords,enabled:true,autoPublish:consent});
        setSecret("");window.location.assign(result.authorizeUrl);return;
      }
      await api("preferences",{keywords,enabled:true,autoPublish:consent});
      setBusy("正在掃描公開討論…");
      try {
        const scan=await api<{count:number;issue:string}>("scan",{});
        setNotice(scan.issue?"設定已儲存。"+scan.issue:consent?"自動發文已開啟，本次讀取 "+scan.count+" 條討論。符合條件的稿件會自動發布。":"草稿模式已開啟，本次讀取 "+scan.count+" 條討論。");
      }catch(e){setNotice("設定已儲存，這次掃描未完成。"+(e instanceof Error?e.message:"稍後會再次掃描。"));}
      await load();
    }catch(e){setError(e instanceof Error?e.message:"設定未完成，請重試。");}
    finally{lock.current=false;setBusy("");}
  }
  async function pause() {
    if(!account||lock.current)return;
    lock.current=true;setBusy("正在暫停…");setError("");setNotice("");
    try{await api("preferences",{keywords:account.keywords,enabled:false,autoPublish:false});await load();setNotice("背景掃描與發文已暫停。");}
    catch(e){setError(e instanceof Error?e.message:"暫停失敗。");}
    finally{lock.current=false;setBusy("");}
  }
  return <main className="quick-page auto-page"><div className="quick-shell">
    <nav className="quick-nav"><a className="auto-brand" href="/">Grot Bot<span>討論工作台</span></a><a href="/desk">草稿與討論 <FilePenLine size={16}/></a></nav>
    <header className="auto-heading"><span className="auto-eyebrow"><Radio size={16}/> 跟上討論，寫出自己的觀點</span><h1>連好帳號，<br/>接下來交給它。</h1><p>找出回覆與引用活躍的話題，起草、檢查，再發布到你的 X。</p></header>
    {notice&&<p role="status" className="quick-feedback">{notice}</p>}
    {error&&<p role="alert" className="quick-error">{error}</p>}
    {!account?<section className="quick-card">{error?<a className="quick-primary" href="/signin-with-chatgpt?return_to=/">登入私人工作台</a>:"正在讀取設定…"}</section>:<>
      <section className="auto-status" aria-label="連接狀態"><div><span>X 帳號</span><b>{account.connected?"@"+account.handle:"等待連接"}</b></div><div><span>寫作模型</span><b>{account.hasModel?(account.model||"已儲存金鑰"):"等待設定"}</b></div><div><span>目前狀態</span><b className={running?"is-running":""}>{running?"自動發文中":account.enabled?"只存草稿":"已暫停"}</b></div></section>
      <form className="quick-card auto-form" onSubmit={submit}>
        <h2>{running?"你的設定":account.connected?"開始自動發文":"接上寫作模型和 X"}</h2>
        <details open={!account.hasModel||undefined}><summary>{account.hasModel?"更換模型或接口":"填入模型接口"}</summary><ModelFields value={connection} onChange={setConnection} apiKey={key} setKey={setKey} required={needsKey} disabled={!!busy}/></details>
        {!account.connected&&<details className="auto-x-setup" open={needsApp||undefined}><summary>{needsApp?"站點還需要一次 X 應用設定":"更換 X 應用（進階）"}</summary><p>X 的自動讀取和發文需要 OAuth 應用。站點管理者在 <a href="https://console.x.com/" target="_blank" rel="noreferrer">X 開發者控制台 <ExternalLink size={13}/></a> 建立應用、開啟 OAuth 2.0，登記以下回呼網址。之後帳號只需按 X 授權。</p><label>回呼網址<input readOnly value={account.callback} onFocus={e=>e.target.select()}/></label><label>Client ID<input autoComplete="off" value={appId} onChange={e=>setAppId(e.target.value)}/></label><label>Client Secret<input type="password" autoComplete="new-password" value={secret} onChange={e=>setSecret(e.target.value)}/></label></details>}
        <label>想關注哪些話題<input required value={keywords} onChange={e=>setKeywords(e.target.value)} placeholder="最多 6 個，用逗號分開"/></label>
        <label className="auto-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span><b>允許用我的 X 帳號自動發文</b><small>每 24 小時最多 1 則，發前檢查實際分歧、趨勢和重複內容。關閉時只存草稿。</small></span></label>
        <button className="quick-primary" disabled={!!busy}><Zap size={18}/>{busy||(!account.connected?(needsApp&&!appId.trim()?"驗證並儲存模型接口":"儲存並前往 X 授權"):consent?"儲存並啟用自動發文":"儲存並開始整理草稿")}</button>
        {account.enabled&&<button type="button" className="quick-secondary" disabled={!!busy} onClick={pause}><CirclePause size={17}/>暫停</button>}
        <p className="auto-footnote">每小時掃描一次，關閉網頁後繼續執行。保留待審稿，關注對象由你逐個確認。</p>
      </form>
      {account.issue&&<p role="status" className="quick-error">最近一次工作需要處理 · {account.issue}</p>}
      <footer className="auto-footer"><span>最近掃描 · {account.lastOk?fmt(account.lastOk):"等待連接 X"}</span><span>背景服務 · {account.heartbeat?fmt(account.heartbeat):"等待首次工作"}</span></footer>
    </>}
  </div></main>;
}
