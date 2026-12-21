"use client";

import { useEffect, useState, useRef } from "react";
import { ChevronLeft, PencilLine, Radio, Send, Sparkles } from "lucide-react";
import twitterText from "twitter-text";
import { api } from "../data";
import "./write.css";

type WorkingDraft = { id: string; body: string; updated: number; status: string };
type Service = { hasModel: boolean; connected: boolean; handle: string };

export default function Compose() {
  const [service, setService] = useState<Service | null>(null);
  const [source, setSource] = useState("");
  const [body, setBody] = useState("");
  const [draft, setDraft] = useState<WorkingDraft | null>(null);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const [posted, setPosted] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const submitting = useRef(false);
  useEffect(() => {
    api<Service>("state").then(setService).catch(error => setProblem(error.message));
  }, []);
  const parsed = twitterText.parseTweet(body);
  const editable = !posted && (!draft || draft.status === "draft");
  const direct = Boolean(service?.connected && draft?.status === "draft");

  async function run(name: string, fn: () => Promise<void>) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(name); setProblem(""); setMessage("");
    try { await fn(); }
    catch (error) { setProblem(error instanceof Error ? error.message : "操作未完成，请重试。"); }
    finally { setBusy(""); submitting.current = false; }
  }

  async function compose() {
    await run("compose", async () => {
      const result: WorkingDraft = await api<WorkingDraft>("editor/compose", { source });
      setDraft(result); setBody(result.body); setPosted("");
      setMessage(result.status === "draft" ? "已保存到草稿箱，可以编辑正文。" : "这条议题已有提交记录，可在草稿箱查看。");
      input.current?.focus();
    });
  }
  async function save() {
    if (!draft) return;
    await run("save", async () => {
      const changed = await api<{updated:number}>("draft/save", {id:draft.id, body, updated:draft.updated});
      setDraft({...draft, body, updated:changed.updated}); setMessage("改动已保存。");
    });
  }
  async function send() {
    if (!draft || !direct) return;
    await run("publish", async () => {
      const done = await api<{id:string}>("draft/publish", {id:draft.id, body, updated:draft.updated, confirm:true});
      setPosted("https://x.com/i/web/status/" + done.id);
      setDraft({...draft, status:"posted"});
      setMessage("X 已确认发布。");
    });
  }
  const webIntent = "https://x.com/intent/tweet?text=" + encodeURIComponent(body);
  return <main className="quick-page"><div className="quick-shell">
    <header className="quick-nav"><a href="/" aria-label="返回讨论雷达"><ChevronLeft size={18}/>讨论雷达</a><span><Radio size={18}/> GROT BOT</span></header>
    <div className="quick-title"><span className="quick-pen"><PencilLine size={26}/></span><div><h1>写一条观点</h1><p>粘贴原帖，让 Grok 写出一个读者可以反驳的主张。</p></div></div>
    <div className="quick-grid">
    <section className="quick-card"><label htmlFor="quick-source">原帖或议题</label>
      <textarea id="quick-source" maxLength={1800} rows={7} value={source} onChange={e=>setSource(e.target.value)} placeholder="例如：创作比赛应不应该让 AI 作品单独分组？"/>
      <p className="quick-note">只把你输入的正文发给 Vibi。每次起草使用已配置的 Grok 模型。</p>
      <div className="quick-actions"><button className="quick-primary" onClick={compose} disabled={!!busy||Array.from(source.trim()).length<4||!service?.hasModel}><Sparkles size={17}/>{busy==="compose"?"正在起草…":"用 Grok 起草"}</button>
        <a className="quick-link" href="/?settings=model">{service?.hasModel?"模型设置":"连接 Grok"}</a></div>
    </section>
    <section className="quick-card"><div className="quick-line"><label htmlFor="quick-body">观点草稿</label><span className={parsed.weightedLength>280?"over":""}>{parsed.weightedLength} / 280</span></div>
      <textarea id="quick-body" ref={input} maxLength={4000} value={body} onChange={e=>setBody(e.target.value)} rows={7} disabled={!editable||!!busy} placeholder="在这里编辑 Grok 的草稿，也可以直接写下你的观点。"/>
      <p className="quick-note">{direct?"点击发布后，Grot Bot 会以 @"+service!.handle+" 的身份发一条原创帖。":"在 X 打开后，你可以选择账号并确认发布。"}</p>
      <div className="quick-actions">{posted?<a className="quick-primary" href={posted} target="_blank" rel="noreferrer">查看已发帖子</a>:
        direct?<button className="quick-primary" disabled={!parsed.valid||!!busy||!editable} onClick={send}><Send size={16}/>{busy==="publish"?"正在发布…":"发布到 X"}</button>:
        <a className="quick-primary" aria-disabled={!parsed.valid||!editable||!!busy} href={parsed.valid&&editable&&!busy?webIntent:undefined} target="_blank" rel="noreferrer"><Send size={16}/>在 X 打开草稿</a>}
        {draft?.status==="draft"&&!posted&&<button className="quick-secondary" onClick={save} disabled={!!busy||!body.trim()||body===draft.body}>保存改动</button>}</div>
    </section></div>
    {message&&<p role="status" className="quick-feedback">{message}</p>}
    {problem&&<p role="alert" className="quick-error">{problem}</p>}
    </div></main>;
}
