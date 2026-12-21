import { publish } from "./posting.mjs";
import { makeQuickDraft, relayStatus, useSiteKey } from "./quick.mjs";
import {access, assert, callback, clean, DeskError, generate, getDesk, models, now, one, openSecret, providerName, modelConfig, providerDefaults, normalizeBase, chat, unpackKey, remote, rows, run, scopes, seal, tokenCall, url64, validHandle, validId, xRequest} from "./providers.mjs";
import {compileDraft, readPeople, scan} from "./scan.mjs";
const headers = {"Content-Type":"application/json; charset=utf-8","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const json = (value,status=200) => new Response(JSON.stringify(value),{status,headers});
const redirect = (env,code) => new Response(null,{status:303,headers:{Location:env.GROT_ORIGIN+"/auto?x="+code,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
const fields = "id,source,title,body,status,x_post,automatic,created,updated";
const readSignal = (env,owner,id) => one(env.DB,"SELECT * FROM signals WHERE owner=? AND id=? AND created>=?",owner,id,now()-7*86400);
async function readBody(request) {
  assert(request.headers.get("content-type")?.split(";")[0]==="application/json","请求格式不正确。",415);
  assert(Number(request.headers.get("content-length")||0)<=24000,"输入内容过长。",413);
  const raw=await request.text();
  assert(raw.length<=24000,"输入内容过长。",413);
  let value;
  try { value=JSON.parse(raw); } catch {throw new DeskError("请求格式不正确。");}
  assert(value && typeof value==="object" && !Array.isArray(value),"请求格式不正确。");
  return value;
}
async function saveModel(env,desk,input) {
  const saved = modelConfig(desk);
  const provider = input.provider || saved.provider;
  assert(Object.hasOwn(providerDefaults, provider),"请选择模型服务。");
  const defaults = providerDefaults[provider];
  const baseUrl = normalizeBase(clean(input.baseUrl,600) || (provider === saved.provider ? saved.baseUrl : defaults.baseUrl));
  const protocol = input.protocol || (provider === saved.provider ? saved.protocol : defaults.protocol);
  assert(["openai","anthropic"].includes(protocol),"请选择接口协议。");
  const supplied = clean(input.key,1000);
  assert(supplied || (provider === saved.provider && baseUrl === saved.baseUrl && protocol === saved.protocol),"更换接口时请重新输入对应金钥。");
  const key = supplied || await unpackKey(env,desk);
  assert(key && /^[\x21-\x7e]+$/.test(key),"请输入有效的 API 金钥。");
  const config = {provider,baseUrl,protocol};
  let choice = clean(input.model,160);
  if (!choice) {
    const ids = await models(key,provider,baseUrl,protocol);
    choice = ids.find(x=>/fast|mini|haiku/i.test(x)) || ids[0];
  }
  assert(choice,"未发现文本模型，请填写服务商提供的模型 ID。");
  await chat(key,config,choice,[{role:"user",content:"请只回复 OK。"}]);
  const encrypted = "model:" + await seal(env,desk.owner+":model",key);
  await run(env.DB,"UPDATE desks SET model_key=?,model=?,model_provider=?,model_url=?,model_protocol=? WHERE owner=?",encrypted,choice,provider,baseUrl,protocol,desk.owner);
  return {model:choice,...config};
}
async function startOAuth(env,desk,input) {
  const id=clean(input.clientId,300)||desk.client_id||env.GROT_X_CLIENT_ID;
  assert(/^[\w.~%-]{4,300}$/.test(id),"请输入 X 开发者应用的 OAuth 2.0 Client ID。");
  const changed=desk.client_id!==id;
  let secret=clean(input.clientSecret,400);
  if(!secret && !changed) secret=await openSecret(env,desk.owner+":client",desk.client_secret);
  if (!secret && id === env.GROT_X_CLIENT_ID) secret = env.GROT_X_CLIENT_SECRET || "";
  if (input.key || input.model || (input.autoPublish && !desk.model)) await saveModel(env,desk,input);
  if (input.autoPublish) assert(desk.model_key || input.key, "启用自动发布前请接入写作模型。",409);
  const encoded=await seal(env,desk.owner+":client",secret);
  const state=url64(crypto.getRandomValues(new Uint8Array(32)));
  const verifier=url64(crypto.getRandomValues(new Uint8Array(48)));
  const challenge=url64(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier)));
  const verified=await seal(env,desk.owner+":pkce",verifier);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM oauth_pending WHERE owner=? OR expires<?").bind(desk.owner,now()),
    env.DB.prepare("UPDATE desks SET client_id=?,client_secret=?,token=CASE WHEN client_id=? THEN token ELSE '' END,enabled=CASE WHEN client_id=? THEN enabled ELSE 0 END WHERE owner=?").bind(id,encoded,id,id,desk.owner),
    env.DB.prepare("INSERT INTO oauth_pending(state,owner,verifier,client_id,expires,enable_scan,auto_publish) VALUES(?,?,?,?,?,?,?)").bind(state,desk.owner,verified,id,now()+600,Number(input.enabled===true),Number(input.enabled===true && input.autoPublish===true))
  ]);
  const auth=new URL("https://x.com/i/oauth2/authorize");
  auth.search=new URLSearchParams({response_type:"code",client_id:id,redirect_uri:callback(env),scope:scopes,state,code_challenge:challenge,code_challenge_method:"S256"}).toString();
  return {authorizeUrl:auth.toString()};
}
async function finishOAuth(env,owner,url) {
  const state=clean(url.searchParams.get("state"),160);
  const p=await one(env.DB,"DELETE FROM oauth_pending WHERE state=? AND owner=? AND expires>=? RETURNING *",state,owner,now());
  if(!p) return redirect(env,"expired");
  if(url.searchParams.has("error")) return redirect(env,"denied");
  try {
    const code=clean(url.searchParams.get("code"),1500);
    assert(code,"X 未返回授权码。");
    const desk=await getDesk(env,owner);
    assert(desk && desk.client_id===p.client_id,"应用配置已更改。",409);
    const verifier=await openSecret(env,owner+":pkce",p.verifier);
    const grant=await tokenCall(env,desk,{code,grant_type:"authorization_code",redirect_uri:callback(env),code_verifier:verifier});
    assert(grant.access_token && grant.refresh_token,"X 未授予持续访问权限。请重新连接。",409);
    const allowed=new Set(String(grant.scope||"").split(" "));
    if(grant.scope) assert(scopes.split(" ").every(s=>allowed.has(s)),"X 授权缺少读取或发帖权限。",409);
    const who=await xRequest("/users/me",grant.access_token);
    assert(validId(who.data?.id) && validHandle(who.data?.username),"X 未返回账号信息。",502);
    const token=await seal(env,owner+":token",JSON.stringify({access_token:grant.access_token,refresh_token:grant.refresh_token}));
    const batch=[];
    if(desk.x_id && desk.x_id!==who.data.id) {
      for(const table of ["drafts","signals","people"]) {
        batch.push(env.DB.prepare("UPDATE "+table+" SET owner=? WHERE owner=?").bind("archived/"+owner+"/"+desk.x_id,owner));
        batch.push(env.DB.prepare("UPDATE "+table+" SET owner=? WHERE owner=?").bind(owner,"archived/"+owner+"/"+who.data.id));
      }
    }
    batch.push(env.DB.prepare("UPDATE desks SET token=?,expires=?,topic_cursor=CASE WHEN x_id=? THEN topic_cursor ELSE '' END,blue_cursor=CASE WHEN x_id=? THEN blue_cursor ELSE '' END,last_ok=CASE WHEN x_id=? THEN last_ok ELSE 0 END,x_id=?,handle=?,refresh_lock=0,scan_lock=0,enabled=?,auto_publish=?,last_attempt=0,issue='' WHERE owner=? AND client_id=?")
      .bind(token,now()+Number(grant.expires_in||7200),who.data.id,who.data.id,who.data.id,who.data.id,who.data.username,p.enable_scan,p.auto_publish,owner,p.client_id));
    await env.DB.batch(batch);
    return redirect(env,"connected");
  } catch(e) {
    await run(env.DB,"UPDATE desks SET issue=? WHERE owner=?",e instanceof DeskError?e.message:"X 授权未完成，请核对应用配置。",owner);
    return redirect(env,"failed");
  }
}
async function state(env,desk) {
  const [signals,drafts,receipt]=await Promise.all([
    rows(env.DB,"SELECT id,kind,body,handle,blue,score,replies,quotes,likes,created,people_loaded,people_cursor<>'' AS more FROM signals WHERE owner=? AND created>=? ORDER BY score DESC,created DESC LIMIT 100",desk.owner,now()-7*86400),
    rows(env.DB,"SELECT "+fields+" FROM drafts WHERE owner=? AND status<>'generating' ORDER BY updated DESC LIMIT 100",desk.owner),
    one(env.DB,"SELECT checked FROM job_receipts WHERE singleton=1")
  ]);
  return {connected:!!desk.token,handle:desk.token?desk.handle:"",clientId:desk.client_id,siteAppReady:!!env.GROT_X_CLIENT_ID,...modelConfig(desk),hasClientSecret:!!desk.client_secret,
    model:desk.model,hasModel:!!desk.model_key,keywords:desk.keywords,enabled:!!desk.enabled,autoPublish:!!desk.auto_publish,lastOk:desk.last_ok,
    lastAttempt:desk.last_attempt,issue:desk.issue,callback:callback(env),heartbeat:receipt?.checked||0,signals,drafts};
}
function words(value) {
  const v=[...new Set(clean(value,400).split(/[,，、\n]/).map(x=>x.trim()).filter(Boolean))];
  assert(v.length>0 && v.length<=6 && v.every(x=>/^[\p{L}\p{N} #+._-]{1,30}$/u.test(x)),"请输入 1 至 6 个关键词，每个最多 30 字，用逗号分开。");
  return v.join(",");
}
async function job(request,env,path) {
  const isRun=path==="/api/jobs/scan", isCheck=path==="/api/jobs/status", isRelay=path==="/api/jobs/relay";
  assert((isRun && request.method==="POST") || ((isCheck || isRelay) && request.method==="GET"),"未找到操作。",404);
  const stamp=request.headers.get("X-Grot-Time")||"", proof=request.headers.get("X-Grot-Proof")||"";
  assert(env.GROT_JOB_KEY && /^\d{10}$/.test(stamp) && Math.abs(now()-Number(stamp))<240 && /^[0-9a-f]{64}$/.test(proof),"需要后台调度授权。",403);
  const key=await crypto.subtle.importKey("raw",Uint8Array.from(atob(env.GROT_JOB_KEY),c=>c.charCodeAt(0)),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
  const ok=await crypto.subtle.verify("HMAC",key,Uint8Array.from(proof.match(/../g),s=>parseInt(s,16)),new TextEncoder().encode(stamp+"\n"+request.method+"\n"+path));
  assert(ok,"后台调度凭据无效。",403);
  if(isRelay) return json(await relayStatus(env));
  if(isCheck) return json(await one(env.DB,"SELECT checked,attempted,succeeded FROM job_receipts WHERE singleton=1")||{checked:0,attempted:0,succeeded:0});
  const ready=await rows(env.DB,"SELECT * FROM desks WHERE enabled=1 AND token<>'' AND last_attempt<=? ORDER BY last_attempt LIMIT 1",now()-3300);
  let done=0;
  for(const desk of ready) { try {const r=await scan(env,desk,true); if(!r.skipped) done++;} catch(e) {if(!(e instanceof DeskError)) throw e;} }
  const checked=now();
  await run(env.DB,"INSERT INTO job_receipts(singleton,checked,attempted,succeeded) VALUES(1,?,?,?) ON CONFLICT(singleton) DO UPDATE SET checked=excluded.checked,attempted=excluded.attempted,succeeded=excluded.succeeded",checked,ready.length,done);
  return json({checked,attempted:ready.length,succeeded:done});
}
export async function handleApi(request,env) {
  try {
    const url=new URL(request.url), path=url.pathname;
    if(path.startsWith("/api/jobs/")) return await job(request,env,path);
    const owner=request.headers.get("oai-authenticated-user-id");
    assert(owner,"请先登入私人工作台，再连接 X。",401);
    if(path==="/api/x/callback" && request.method==="GET") return await finishOAuth(env,owner,url);
    assert(env.DB,"数据库尚未就绪。",503);
    await run(env.DB,"INSERT INTO desks(owner) VALUES(?) ON CONFLICT(owner) DO NOTHING",owner);
    const desk=await useSiteKey(env,request,await getDesk(env,owner));
    if(path==="/api/state" && request.method==="GET") return json(await state(env,desk));
    if(path==="/api/people" && request.method==="GET") {
      const id=clean(url.searchParams.get("id"),40), signal=await readSignal(env,owner,id);
      assert(signal?.kind==="blue","没有找到这条互关讨论。",404);
      return json({people:await rows(env.DB,"SELECT uid,handle,name,blue FROM people WHERE owner=? AND root=? ORDER BY name,uid",owner,id),loaded:!!signal.people_loaded,more:!!signal.people_cursor});
    }
    assert(request.method==="POST","未找到操作。",404);
    const origin=request.headers.get("origin");
    assert(origin && (origin===url.origin || origin===env.GROT_ORIGIN),"请求来源无效。",403);
    const data=await readBody(request);
    if(path==="/api/x/connect") {
      if(data.keywords) await run(env.DB,"UPDATE desks SET topic_cursor=CASE WHEN keywords=? THEN topic_cursor ELSE '' END,keywords=? WHERE owner=?",words(data.keywords),words(data.keywords),owner);
      return json(await startOAuth(env,desk,data));
    }
    if(path==="/api/x/disconnect") {
      await env.DB.batch([env.DB.prepare("UPDATE desks SET token='',enabled=0,auto_publish=0,refresh_lock=0,expires=0,issue='' WHERE owner=?").bind(owner),
        env.DB.prepare("DELETE FROM oauth_pending WHERE owner=?").bind(owner)]);
      return json({done:true});
    }
    if(path==="/api/manual/compose") {
      const source=clean(data.source,1400);
      assert(source,"请贴入一条公开原帖。");
      if(data.key) await saveModel(env,desk,data);
      const active=data.key?await getDesk(env,owner):desk;
      return json({body:await generate(env,active,{body:source})});
    }
    if(path==="/api/editor/compose") return json(await makeQuickDraft(env,desk,data));
    if(path==="/api/model") return json(await saveModel(env,desk,data));
    if(path==="/api/model/remove") {await run(env.DB,"UPDATE desks SET model_key='',model='',model_provider='',model_url='',model_protocol='openai',skip_site_key=1,auto_publish=0 WHERE owner=?",owner);return json({done:true});}
    if(path==="/api/preferences") {
      assert(!data.enabled || desk.token,"启用后台扫描前，请先连接 X。",409);
      const terms=words(data.keywords);
      const publish = data.enabled===true && (typeof data.autoPublish==="boolean" ? data.autoPublish : !!desk.auto_publish);
      assert(!publish || (desk.token && desk.model_key),"启用自动原创发帖前，请先连接 X 和写作模型。",409);
      await run(env.DB,"UPDATE desks SET topic_cursor=CASE WHEN keywords=? THEN topic_cursor ELSE '' END,keywords=?,enabled=?,auto_publish=? WHERE owner=?",terms,terms,Number(data.enabled===true),Number(publish),owner);
      return json({done:true});
    }
    if(path==="/api/scan") return json(await scan(env,desk));
    if(path==="/api/draft/publish") return json(await publish(env,desk,data));
    if(path==="/api/draft/save") {
      const body=clean(data.body,4000);
      assert(body,"草稿不能为空。");
      const r=await one(env.DB,"UPDATE drafts SET body=?,updated=MAX(updated+1,?) WHERE id=? AND owner=? AND status='draft' AND updated=? RETURNING updated",body,now(),clean(data.id,80),owner,Number(data.updated));
      assert(r,"草稿已变更，请刷新再编辑。",409);
      return json({done:true,updated:r.updated});
    }
    if(path==="/api/draft/make" || path==="/api/draft/write" || path==="/api/people/load") {
      assert(desk.token,"请先连接 X。",409);
      const signal=await readSignal(env,owner,clean(data.id,40));
      assert(signal,"线索已过期或不存在。",404);
      if(path==="/api/people/load") {await readPeople(env,desk,signal,await access(env,desk));return json({done:true});}
      assert(signal.kind==="debate","请选择观点分歧线索。");
      if(path==="/api/draft/make") return json({id:(await compileDraft(env,desk,signal)).id});
      await run(env.DB,"INSERT INTO drafts(id,owner,source,title,body,created,updated) VALUES(?,?,?,?,?,?,?) ON CONFLICT(owner,source) DO NOTHING",crypto.randomUUID(),owner,signal.id,signal.body.slice(0,78),"",now(),now());
      return json({id:(await one(env.DB,"SELECT id FROM drafts WHERE owner=? AND source=?",owner,signal.id)).id});
    }
    throw new DeskError("未找到操作。",404);
  } catch(e) { return json({error:e instanceof DeskError?e.message:"服务暂时不可用，请稍后刷新。"},e instanceof DeskError?e.status:500); }
}
