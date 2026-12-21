import { assert, clean, DeskError, generate, models, now, one, run, seal, url64 } from "./providers.mjs";

export async function useSiteKey(env, request, desk) {
  if (desk.model_key || desk.skip_site_key || !env.GROT_VIBI_KEY || !env.GROT_OWNER_EMAIL) return desk;
  const email = request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
  if (!email || email !== env.GROT_OWNER_EMAIL.trim().toLowerCase()) return desk;
  const stored = await seal(env, desk.owner + ":vibi", env.GROT_VIBI_KEY);
  const changed = await run(env.DB, "UPDATE desks SET model_key=? WHERE owner=? AND model_key='' AND skip_site_key=0", stored, desk.owner);
  return changed.meta.changes ? {...desk, model_key:stored} : desk;
}
export async function relayStatus(env) {
  if (!env.GROT_VIBI_KEY) return {configured:false, models:[]};
  try {
    return {configured:true, models:await models(env.GROT_VIBI_KEY)};
  } catch (error) {
    return {configured:true, models:[], error:error instanceof DeskError ? error.message : "中转服务暂时不可用。"};
  }
}
export async function makeQuickDraft(env, desk, input) {
  const source = clean(input.source, 1800);
  assert(Array.from(source).length >= 4, "请写下至少 4 个字的议题，或粘贴原帖正文。");
  assert(desk.model_key, "请先在连接设置中接入写作模型。", 409);
  const hash = url64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source)));
  const sourceId = "manual:" + hash;
  const current = await one(env.DB, "SELECT id,status,body,updated FROM drafts WHERE owner=? AND source=?", desk.owner, sourceId);
  if (current?.status !== "generating" && current) return current;
  const stamp = now();
  const id = current?.id || crypto.randomUUID();
  const claim = await run(env.DB, `
    INSERT INTO drafts(id,owner,source,title,body,status,created,updated) VALUES(?,?,?,?,'','generating',?,?)
    ON CONFLICT(owner,source) DO UPDATE SET updated=excluded.updated
    WHERE drafts.status='generating' AND drafts.updated<?`, id, desk.owner, sourceId, source.slice(0,78), stamp, stamp, stamp-100);
  assert(claim.meta.changes, "这条议题正在生成观点，请稍后打开草稿箱。", 409);
  try {
    const body = await generate(env, desk, {body:source});
    const changed = await run(env.DB, "UPDATE drafts SET body=?,status='draft',updated=MAX(updated+1,?) WHERE owner=? AND source=? AND status='generating' AND updated=?", body, now(), desk.owner, sourceId, stamp);
    assert(changed.meta.changes, "草稿已更新，请重新打开。", 409);
    return await one(env.DB, "SELECT id,status,body,updated FROM drafts WHERE owner=? AND source=?", desk.owner, sourceId);
  } catch (error) {
    await run(env.DB, "DELETE FROM drafts WHERE owner=? AND source=? AND status='generating' AND updated=?", desk.owner, sourceId, stamp);
    throw error;
  }
}
