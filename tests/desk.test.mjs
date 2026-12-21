import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {randomBytes,createHmac} from "node:crypto";
import {handleApi} from "../worker/radar.mjs";
import {rate,blueText} from "../worker/scan.mjs";

function localDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  for (const f of ["0000_radar","0001_schedule","0005_editor","0006_model_endpoint"]) sqlite.exec(readFileSync(new URL("../drizzle/"+f+".sql",import.meta.url),"utf8"));
  class Statement {
    constructor(sql,args=[]) {this.sql=sql;this.args=args;}
    bind(...args) {return new Statement(this.sql,args);}
    first() {return sqlite.prepare(this.sql).get(...this.args)||null;}
    all() {return {results:sqlite.prepare(this.sql).all(...this.args)};}
    run() {return {meta:sqlite.prepare(this.sql).run(...this.args)};}
  }
  return {prepare:sql=>new Statement(sql),batch(statements){sqlite.exec("BEGIN");try{const r=statements.map(s=>s.run());sqlite.exec("COMMIT");return r;}catch(e){sqlite.exec("ROLLBACK");throw e;}}};
}
const origin="https://desk.test";
function harness() {
  const env={DB:localDatabase(),GROT_ORIGIN:origin,GROT_VAULT_KEY:randomBytes(32).toString("base64"),GROT_JOB_KEY:randomBytes(32).toString("base64")};
  const call=(path,data,owner="owner",extra={})=>handleApi(new Request(origin+"/api/"+path,{method:data===undefined?"GET":"POST",headers:{"Content-Type":"application/json",Origin:origin,...(owner?{"oai-authenticated-user-id":owner}:{}),...extra},...(data===undefined?{}:{body:JSON.stringify(data)})}),env);
  const read=async(path,data,owner,extra)=>{const response=await call(path,data,owner,extra);assert.equal(response.status,200,await response.clone().text());return response.json();};
  return {env,call,read};
}
const fixtureKey="fixture-key-for-mock";
const json=value=>new Response(JSON.stringify(value),{headers:{"Content-Type":"application/json"}});
const time=()=>Math.floor(Date.now()/1000);

test("account authorization, automatic drafting, participant pagination and single-click publication",async t=>{
  const {env,call,read}=harness();
  let sent=0, refreshes=0, attempts=0; let failSend=false;
  const stamp=new Date().toISOString();
  const upstream=t.mock.method(globalThis,"fetch",async (input,opts={})=>{
    const url=new URL(input);
    if(url.hostname==="api.vibi.top"){
      assert.equal(opts.headers.Authorization,"Bearer "+fixtureKey);
      if(url.pathname.endsWith("/models")) return json({data:[{id:"grok-fixture-fast"},{id:"grok-fixture-image"}]});
      assert.equal(url.pathname,"/v1/chat/completions");if(JSON.parse(opts.body).messages.length>1) assert.match(JSON.parse(opts.body).messages[1].content,/原帖/);return json({choices:[{message:{content:"评奖时应该公开说明评审对象和允许的工具。"}}]});
    }
    assert.equal(url.hostname,"api.x.com");
    if(url.pathname.endsWith("/oauth2/token")){
      const body=new URLSearchParams(opts.body);
      if(body.get("grant_type")==="refresh_token")refreshes++;
      else assert.ok(body.get("code_verifier").length>=43);
      return json({access_token:"mock-access",refresh_token:"mock-refresh",expires_in:7200,scope:"tweet.read tweet.write users.read offline.access"});
    }
    if(url.pathname.endsWith("/users/me"))return json({data:{id:"10",username:"my_x_user"}});
    if(url.pathname.endsWith("/tweets/search/recent")){
      const q=url.searchParams.get("query");
      if(q.startsWith("conversation_id:")){
        const second=url.searchParams.has("next_token"),uids=second?["20","21"]:["20","20"];
        return json({data:uids.map((uid,i)=>({id:"84"+i,author_id:uid,conversation_id:"802"})),includes:{users:[{id:"20",username:"test_one",name:"测试一",protected:false,verified_type:"blue"},{id:"21",username:"test_two",name:"测试二",protected:false}]},meta:second?{}:{next_token:"next"}});
      }
      const isBlue=q.includes("蓝互关");
      const items=isBlue?[["802","蓝互关，做手工的人来聊聊"]]:[["801","AI 评奖是否应该说明规则？"],["803","远程工作到底应该如何评估？"]];
      return json({data:items.map(([id,text])=>({id,text,author_id:"70",conversation_id:id,created_at:stamp,public_metrics:{reply_count:15,quote_count:8,like_count:23}})),includes:{users:[{id:"70",username:"source_user",protected:false}]},meta:{newest_id:items[0][0],result_count:items.length}});
    }
    assert.equal(url.pathname,"/2/tweets");attempts++;
    if(failSend)throw new TypeError("ambiguous network failure");
    assert.ok(JSON.parse(opts.body).text);sent++;return json({data:{id:"99001"}});
  });
  assert.equal((await call("state",undefined,"")).status,401);
  assert.equal((await call("preferences",{enabled:false,keywords:"AI"},"owner",{Origin:"https://foreign.test"})).status,403);
  assert.equal((await call("scan",{})).status,409);
  const setup=await read("x/connect",{clientId:"app_fixture",clientSecret:"test-client",enabled:true,key:fixtureKey});
  const auth=new URL(setup.authorizeUrl);
  assert.equal(auth.hostname,"x.com");assert.equal(auth.searchParams.get("code_challenge_method"),"S256");
  assert.equal(auth.searchParams.get("scope").includes("follows"),false);
  const back="x/callback?state="+auth.searchParams.get("state")+"&code=mock";
  assert.match((await call(back,undefined,"other")).headers.get("location"),/expired/);
  assert.match((await call(back)).headers.get("location"),/connected/);
  assert.match((await call(back)).headers.get("location"),/expired/);
  const stored=env.DB.prepare("select token,client_secret,model_key from desks where owner='owner'").first();
  assert.ok(!JSON.stringify(stored).includes("mock-access") && !JSON.stringify(stored).includes(fixtureKey) && !JSON.stringify(stored).includes("test-client"));
  const detached=await read("manual/compose",{source:"关于公开评审规则有哪些原帖观点？"});assert.ok(detached.body);
  const scan=await read("scan",{});assert.equal(scan.count,3);assert.equal(scan.issue,"");assert.equal(sent,0);
  const state=await read("state");assert.equal(state.connected,true);assert.equal(state.drafts.length,1);assert.equal(state.signals.length,3);
  assert.equal((await read("state",undefined,"other")).signals.length,0);
  assert.equal((await call("scan",{})).status,409);
  const people=await read("people?id=802");assert.equal(people.people.length,1);assert.equal(people.more,true);
  await read("people/load",{id:"802"});const all=await read("people?id=802");assert.equal(all.people.length,2);assert.equal(all.more,false);
  const d=state.drafts[0];assert.equal((await read("draft/make",{id:d.source})).id,d.id);
  assert.equal((await call("draft/save",{id:d.id,updated:d.updated-10,body:"旧版本"})).status,409);
  await read("draft/save",{id:d.id,updated:d.updated,body:"修改后的真实观点"});const final=(await read("state")).drafts[0];
  env.DB.prepare("UPDATE desks SET expires=0 WHERE owner='owner'").run();
  const publish={id:d.id,updated:final.updated,body:final.body,confirm:true};
  assert.equal((await call("draft/publish",{...publish,confirm:false})).status,400);
  assert.equal((await read("draft/publish",publish)).id,"99001");await read("draft/publish",publish);assert.equal(sent,1);assert.equal(refreshes,1);
  const other=state.signals.find(s=>s.kind==="debate"&&s.id!==d.source);
  const {id}=await read("draft/write",{id:other.id});const empty=(await read("state")).drafts.find(x=>x.id===id);
  failSend=true;const second={id,updated:empty.updated,body:"另一条观点",confirm:true};
  assert.equal((await call("draft/publish",second)).status,502);assert.equal((await call("draft/publish",second)).status,409);assert.equal(attempts,2);
  await read("x/disconnect",{});const off=await read("state");assert.equal(off.enabled,false);assert.equal(off.connected,false);
  assert.ok(upstream.mock.callCount()>8);
});
test("private scheduler commits a heartbeat without authorization to a social account",async()=>{
  const {env,call,read}=harness();
  assert.equal((await call("jobs/scan",{},"")).status,403);
  function auth(method,path){const stamp=String(time());return {"X-Grot-Time":stamp,"X-Grot-Proof":createHmac("sha256",Buffer.from(env.GROT_JOB_KEY,"base64")).update(stamp+"\n"+method+"\n/api/"+path).digest("hex")};}
  const tick=await read("jobs/scan",{},"",auth("POST","jobs/scan"));assert.equal(tick.attempted,0);
  const status=await read("jobs/status",undefined,"",auth("GET","jobs/status"));assert.equal(tick.checked,status.checked);
});
test("discussion filters distinguish a textual disagreement and blue mutuals",()=>{
  assert.equal(rate("明天见",{}).qualifies,false);assert.equal(rate("这条规则是否应该公开？",{}).qualifies,true);
  assert.equal(blueText("藍 V 互關交流"),true);assert.equal(blueText("讨论图像的蓝色"),false);
});

test("custom Claude and Grok endpoints keep encrypted keys and validate the selected protocol",async t=>{
  const {env,read,call}=harness();
  let requests=[];
  t.mock.method(globalThis,"fetch",async(input,opts)=>{
    const url=new URL(input);requests.push(url.toString());
    assert.equal(url.hostname,"relay.example.com");
    if(opts.headers["x-api-key"]){
      assert.equal(opts.headers["x-api-key"],fixtureKey);
      assert.equal(opts.headers["anthropic-version"],"2023-06-01");
      assert.equal(url.pathname,"/v1/messages");
      const body=JSON.parse(opts.body);assert.equal(body.model,"claude-fixture");assert.ok(body.max_tokens>0);
      if(body.messages[0].content.includes("原帖")) assert.ok(body.system);
      return json({content:[{type:"text",text:"可以公开讨论一个有依据的观点。"}]});
    }
    assert.equal(opts.headers.Authorization,"Bearer "+fixtureKey);
    assert.equal(url.pathname,"/v1/chat/completions");
    assert.equal(JSON.parse(opts.body).model,"grok-fixture");
    return json({choices:[{message:{content:"公开的评审规则能让争论更具体。"}}]});
  });
  await read("model",{provider:"custom",baseUrl:"https://relay.example.com/",protocol:"anthropic",model:"claude-fixture",key:fixtureKey});
  let state=await read("state");assert.equal(state.baseUrl,"https://relay.example.com/v1");assert.equal(state.protocol,"anthropic");
  assert.ok(!JSON.stringify(state).includes(fixtureKey));
  assert.ok(!env.DB.prepare("SELECT model_key FROM desks").first().model_key.includes(fixtureKey));
  await read("editor/compose",{source:"原帖里的讨论应该公开哪些信息？"});
  const before=env.DB.prepare("SELECT model_key FROM desks").first().model_key;
  assert.equal((await call("model",{provider:"custom",baseUrl:"https://other.example.com/v1",model:"other"})).status,400);
  assert.equal(env.DB.prepare("SELECT model_key FROM desks").first().model_key,before);
  for(const baseUrl of ["http://relay.example.com","https://127.0.0.1/v1","https://localhost/v1","https://relay.example.com/?token=secret","https://user:secret@relay.example.com/v1"]) {
    assert.equal((await call("model",{provider:"custom",baseUrl,model:"fixture",key:fixtureKey})).status,400);
  }
  await read("model",{provider:"custom",baseUrl:"https://relay.example.com/v1/chat/completions",protocol:"openai",model:"grok-fixture",key:fixtureKey});
  state=await read("state");assert.equal(state.protocol,"openai");assert.equal(state.model,"grok-fixture");
  await read("model/remove",{});state=await read("state");assert.equal(state.hasModel,false);assert.equal(state.autoPublish,false);
  assert.equal(requests.length,3);
});

test("automatic posts can discuss trends, require consent and keep the 24-hour limit across retries",async t=>{
  const {env,read,call}=harness();
  let sent=0;
  t.mock.method(globalThis,"fetch",async(input,opts={})=>{
    const url=new URL(input);
    if(url.hostname==="api.vibi.top"){
      if(url.pathname.endsWith("/models"))return json({data:[{id:"grok-fixture"}]});
      const messages=JSON.parse(opts.body).messages;
      const review=messages[0].role==="system"&&messages[0].content.includes("审稿员");
      return json({choices:[{message:{content:review?'{"allow":true}':"远程办公应该以可核对的交付为标准，团队也需要约定沟通时间。"}}]});
    }
    if(url.pathname.endsWith("/oauth2/token"))return json({access_token:"mock-access",refresh_token:"mock-refresh",expires_in:7200});
    if(url.pathname.endsWith("/users/me"))return json({data:{id:"10",username:"my_x_user"}});
    if(url.pathname.endsWith("/personalized_trends"))return json({data:[{trend_name:"远程办公"}]});
    if(url.pathname==="/2/users/10/tweets")return json({data:[]});
    if(url.pathname.endsWith("/tweets/search/recent")){
      const query=url.searchParams.get("query");
      if(query.startsWith("conversation_id:"))return json({data:[{id:"810",author_id:"20",text:"应该按结果评估。"},{id:"811",author_id:"21",text:"不同意，及时协作同样重要。"}],includes:{users:[{id:"20",protected:false},{id:"21",protected:false}]}});
      if(query.includes("蓝互关"))return json({meta:{result_count:0}});
      return json({data:[{id:sent?"802":"801",text:"远程办公究竟应该如何评估？",author_id:"70",conversation_id:"801",created_at:new Date().toISOString(),public_metrics:{reply_count:20,quote_count:8,like_count:30}}],includes:{users:[{id:"70",username:"fixture",protected:false}]},meta:{result_count:1}});
    }
    assert.equal(url.pathname,"/2/tweets");sent++;return json({data:{id:"99001"}});
  });
  const setup=await read("x/connect",{clientId:"app_fixture",enabled:true,key:fixtureKey,autoPublish:true});
  await call("x/callback?state="+new URL(setup.authorizeUrl).searchParams.get("state")+"&code=fixture");
  await read("scan",{});assert.equal(sent,1);
  env.DB.prepare("UPDATE desks SET last_attempt=0").run();
  await read("scan",{});assert.equal(sent,1);
  const state=await read("state");assert.equal(state.drafts.filter(d=>d.status==="posted").length,1);assert.equal(state.drafts.filter(d=>d.status==="draft").length,1);
  await read("preferences",{keywords:"工作",enabled:false,autoPublish:false});
  assert.equal((await read("state")).enabled,false);
});
