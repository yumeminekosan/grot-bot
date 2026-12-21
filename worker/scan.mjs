import {assert, access, now, validId, validHandle, clean, xRequest, one, run, rows, getDesk, generate, DeskError} from "./providers.mjs";
import { maybePublish } from "./posting.mjs";
export const BLUE_QUERY = '("蓝互关" OR "藍互關" OR "蓝V互关" OR "藍V互關" OR "蓝互" OR "藍互") -is:retweet -is:reply';
export const blueText = text => /[蓝藍]\s*[vV标標勾钩鈎]?[\s·・，,、]*互[关關粉]?|互[关關].{0,4}[蓝藍][vV标標]/iu.test(text);
const division = /争议|爭議|反对|反對|不同意|不认同|不認同|凭什么|憑什麼|代价|代價|未必|质疑|質疑|究竟|到底|该不该|該不該|是否应|是否應|应不应该|该由谁|真的[能吗嗎]|反而|問題在於|问题在于|一刀切|不公平|值得吗|值得嗎/u;
export function rate(text, m = {}) {
  const replies = Number(m.reply_count || 0), quotes = Number(m.quote_count || 0), likes = Number(m.like_count || 0);
  const wording = division.test(text);
  const pressure = (replies + 1.5 * quotes) / (likes + replies + quotes + 6);
  const volume = Math.min(1, Math.log1p(replies + 2*quotes) / 5.7);
  return { qualifies:wording || (replies + quotes >= 4 && pressure >= .16), score:Math.min(99,Math.round(35*Number(wording) + 36*volume + 28*Math.min(1,pressure/.65))),replies,quotes,likes };
}
export function topicQuery(keywords) {
  return "(" + keywords.split(",").map(word=>'"'+word+'"').join(" OR ") + ") lang:zh -is:retweet -is:reply";
}
async function search(token, query, options = {}) {
  const p = new URLSearchParams({query,max_results:"25","tweet.fields":"author_id,conversation_id,created_at,public_metrics","expansions":"author_id","user.fields":"username,name,verified_type,protected",...options});
  const result=await xRequest("/tweets/search/recent?" + p, token);
  assert(Array.isArray(result.data) || result.meta?.result_count === 0,"X 未能返回搜索结果。",502);
  return result;
}
export async function compileDraft(env, desk, signal) {
  const existing=await one(env.DB,"SELECT * FROM drafts WHERE owner=? AND source=?",desk.owner,signal.id);
  if(existing) return existing;
  const body=await generate(env,desk,signal);
  const t=now();
  await run(env.DB,"INSERT INTO drafts(id,owner,source,title,body,created,updated) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM desks WHERE owner=? AND token<>'' AND x_id=?) ON CONFLICT(owner,source) DO NOTHING",crypto.randomUUID(),desk.owner,signal.id,signal.body.slice(0,78),body,t,t,desk.owner,desk.x_id);
  const draft=await one(env.DB,"SELECT * FROM drafts WHERE owner=? AND source=?",desk.owner,signal.id);
  assert(draft,"账号连接已经改变。",409);
  return draft;
}
export async function readPeople(env, desk, signal, token) {
  assert(signal && signal.kind==="blue","请选择一条蓝互关讨论。",404);
  if(signal.people_loaded && !signal.people_cursor && signal.people_checked > now()-45) return;
  const limit=now()+45;
  const lock=await run(env.DB,"UPDATE signals SET people_lock=? WHERE owner=? AND id=? AND people_lock<? AND people_cursor=? AND people_loaded=?",limit,desk.owner,signal.id,now(),signal.people_cursor,signal.people_loaded);
  assert(lock.meta.changes,"评论名单正在更新，请稍后再试。",409);
  try {
    const data=await search(token,"conversation_id:"+signal.conversation+" is:reply",{max_results:"100",...(signal.people_cursor?{next_token:signal.people_cursor}:{}),...(validId(signal.people_watermark)?{since_id:signal.people_watermark}:{})});
    const authors=new Set((data.data||[]).filter(post=>post.id!==signal.id && post.conversation_id===signal.conversation).map(post=>post.author_id));
    const updates=[], members=(data.includes?.users||[]).filter(u=>u.protected===false && authors.has(u.id)&&validId(u.id)&&validHandle(u.username));
    for(let i=0;i<members.length;i+=14) {
      const page=members.slice(i,i+14);
      const values=page.map(()=>"(?,?,?,?,?,?)").join(",");
      const args=page.flatMap(u=>[desk.owner,signal.id,u.id,u.username,clean(u.name,100)||u.username,Number(u.verified_type==="blue")]);
      const sql="WITH incoming(o,r,u,h,n,b) AS (VALUES "+values+") INSERT INTO people(owner,root,uid,handle,name,blue) SELECT o,r,u,h,n,b FROM incoming WHERE EXISTS(SELECT 1 FROM signals s JOIN desks d ON d.owner=s.owner WHERE s.owner=o AND s.id=r AND s.people_lock=? AND d.x_id=? AND d.token<>'') ON CONFLICT(owner,root,uid) DO UPDATE SET handle=excluded.handle,name=excluded.name,blue=excluded.blue";
      updates.push(env.DB.prepare(sql).bind(...args,limit,desk.x_id));
    }
    const next = data.meta?.next_token || "";
    const candidate = signal.people_next_watermark || data.meta?.newest_id || signal.people_watermark;
    const latest = validId(candidate) ? candidate : "";
    updates.push(env.DB.prepare("UPDATE signals SET people_loaded=1,people_cursor=?,people_watermark=?,people_next_watermark=?,people_checked=?,people_lock=0 WHERE owner=? AND id=? AND people_lock=?")
      .bind(next, next ? signal.people_watermark : latest, next ? latest : "", now(), desk.owner, signal.id, limit));
    await env.DB.batch(updates);
  } finally { await run(env.DB,"UPDATE signals SET people_lock=0 WHERE owner=? AND id=? AND people_lock=?",desk.owner,signal.id,limit); }
}
async function ingest(env,desk,token,blue) {
  const since=blue?desk.blue_cursor:desk.topic_cursor;
  const data=await search(token,blue?BLUE_QUERY:topicQuery(desk.keywords),validId(since)?{since_id:since}:{});
  const people=new Map((data.includes?.users||[]).map(u=>[u.id,u]));
  const updates=[], ids=[];
  const sql="INSERT INTO signals(owner,id,conversation,kind,body,handle,blue,score,replies,quotes,likes,created,observed) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner,id) DO UPDATE SET body=excluded.body,handle=excluded.handle,blue=excluded.blue,kind=excluded.kind,score=excluded.score,replies=excluded.replies,quotes=excluded.quotes,likes=excluded.likes,observed=excluded.observed";
  for(const p of data.data||[]) {
    if(!validId(p.id)||!clean(p.text)||p.author_id===desk.x_id) continue;
    const isBlue=blueText(p.text);
    const values=rate(p.text,p.public_metrics);
    if(!isBlue && (!values.qualifies||blue)) continue;
    const u=people.get(p.author_id);
    if (u?.protected !== false) continue;
    updates.push(env.DB.prepare(sql).bind(desk.owner,p.id,validId(p.conversation_id)?p.conversation_id:p.id,isBlue?"blue":"debate",clean(p.text,5000),validHandle(u?.username)?u.username:"",Number(u?.verified_type==="blue"),values.score,values.replies,values.quotes,values.likes,Math.floor(Date.parse(p.created_at)/1000)||now(),now()));
    ids.push(p.id);
  }
  const fresh=await getDesk(env,desk.owner);
  assert(fresh.token && fresh.x_id===desk.x_id,"账号已断开。",409);
  const newest=data.meta?.newest_id;
  if(validId(newest)) updates.push(env.DB.prepare(blue?"UPDATE desks SET blue_cursor=? WHERE owner=?":"UPDATE desks SET topic_cursor=? WHERE owner=? AND keywords=?").bind(...(blue?[newest,desk.owner]:[newest,desk.owner,desk.keywords])));
  if(updates.length) await env.DB.batch(updates);
  return ids;
}
export async function scan(env,desk,scheduled=false) {
  assert(desk.token,"请先授权 X 账号。",409);
  const t=now(), lease=t+270;
  const locked=await run(env.DB,"UPDATE desks SET scan_lock=?,last_attempt=? WHERE owner=? AND scan_lock<? AND last_attempt<=? AND (?=0 OR enabled=1)",lease,t,desk.owner,t,t-(scheduled?3300:45),Number(scheduled));
  if(!locked.meta.changes) {
    if(scheduled) return {skipped:true};
    throw new DeskError("刚刚扫描过或仍在扫描，请稍后再试。",409);
  }
  try {
    const token=await access(env,desk);
    const results=await Promise.allSettled([ingest(env,desk,token,false),ingest(env,desk,token,true)]);
    if(results.every(r=>r.status==="rejected")) throw results[0].reason;
    const notes=results.filter(r=>r.status==="rejected").map(r=>r.reason.message);
    const active=await getDesk(env,desk.owner);
    assert(active.token && active.x_id===desk.x_id,"账号已断开。",409);
    if(!scheduled || active.enabled) {
      const blue=await one(env.DB,"SELECT * FROM signals WHERE owner=? AND kind='blue' AND created>=? AND (people_loaded=0 OR people_cursor<>'' OR people_checked<?) ORDER BY people_checked,created DESC LIMIT 1",desk.owner,t-7*86400,t-3600);
      if(blue) try {await readPeople(env,desk,blue,token);} catch(e) {notes.push(e.message);}
      if(active.model_key) {
        const best=await one(env.DB,"SELECT s.* FROM signals s WHERE s.owner=? AND kind='debate' AND created>=? AND NOT EXISTS(SELECT 1 FROM drafts d WHERE d.owner=s.owner AND d.source=s.id) ORDER BY (s.replies + 2.0*s.quotes) / (1.0 + (unixepoch()-s.created)/86400.0) DESC, s.score DESC,s.created DESC LIMIT 1",desk.owner,t-7*86400);
        if(best) try {
          const draft = await compileDraft(env,active,best);
          if (active.enabled && active.auto_publish) {
            const note = await maybePublish(env,active,best,draft,token);
            if (note) notes.push(note);
          }
        } catch(e) { notes.push(e.message); }
      }
    }
    const cutoff=t-7*86400;
    await env.DB.batch([
      env.DB.prepare("DELETE FROM people WHERE owner=? AND root IN (SELECT id FROM signals WHERE owner=? AND created<?)").bind(desk.owner,desk.owner,cutoff),
      env.DB.prepare("DELETE FROM signals WHERE owner=? AND created<?").bind(desk.owner,cutoff),
      env.DB.prepare("UPDATE desks SET last_ok=?,issue=? WHERE owner=? AND scan_lock=?").bind(t,notes.join(" ").slice(0,420),desk.owner,lease)
    ]);
    return {count:new Set(results.filter(r=>r.status==="fulfilled").flatMap(r=>r.value)).size,issue:notes.join(" ")};
  } catch(e) {
    await run(env.DB,"UPDATE desks SET issue=? WHERE owner=? AND scan_lock=?",e instanceof DeskError?e.message:"扫描暂时失败，请稍后再试。",desk.owner,lease);
    throw e;
  } finally {await run(env.DB,"UPDATE desks SET scan_lock=0 WHERE owner=? AND scan_lock=?",desk.owner,lease);}
}
