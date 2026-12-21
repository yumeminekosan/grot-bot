export type Kind = "debate" | "blue";
export type Signal = { id:string; kind:Kind; body:string; handle:string; blue:number; score:number; replies:number; quotes:number; likes:number; created:number; topic?:string; people_loaded?:number; more?:number };
export type Draft = {id:string; source:string; title:string; body:string; status:string; x_post:string; automatic?:number; created:number; updated:number};
export type Person = {uid:string; handle:string; name:string; blue:number};
export type ModelProvider = "vibi" | "xai" | "anthropic" | "custom";
export type ModelProtocol = "openai" | "anthropic";
export type ModelConnection = {provider:ModelProvider; baseUrl:string; protocol:ModelProtocol; model:string};
export type Status = ModelConnection & {siteAppReady:boolean;connected:boolean; handle:string; clientId:string; hasClientSecret:boolean; model:string; hasModel:boolean; keywords:string; enabled:boolean; autoPublish:boolean; lastOk:number; lastAttempt:number; issue:string; callback:string; heartbeat:number; signals:Signal[]; drafts:Draft[]};
export const blankStatus:Status = {siteAppReady:false,provider:"custom",baseUrl:"",protocol:"openai",connected:false,handle:"",clientId:"",hasClientSecret:false,model:"",hasModel:false,keywords:"人工智能,创作,工作",enabled:false,autoPublish:false,lastOk:0,lastAttempt:0,issue:"",callback:"",heartbeat:0,signals:[],drafts:[]};
export const samples:Signal[] = [
 {id:"sample-ai",kind:"debate",topic:"创作与技术",body:"AI 生成的作品，该不该和手工作品放在同一组评奖？\n有人觉得只看最后的作品就够了。可如果奖项本来就在表彰创作过程，工具的参与程度该由谁判断？",handle:"",blue:0,score:91,replies:128,quotes:46,likes:196,created:6},
 {id:"sample-work",kind:"debate",topic:"工作方式",body:"远程工作真正考验的，究竟是员工的自律，还是管理者对失去控制的耐受度？\n协作确实有成本，但在线时长也很难说明一个人做了什么。",handle:"",blue:0,score:84,replies:86,quotes:24,likes:201,created:5},
 {id:"sample-blue",kind:"blue",topic:"互关讨论",body:"蓝互关｜做产品、写代码和画画的人，来交换一下最近在做的事。\n留下一句项目介绍，方便大家从评论里找到同好。",handle:"",blue:1,score:67,replies:74,quotes:6,likes:92,created:4},
 {id:"sample-art",kind:"debate",topic:"数字所有权",body:"买了电子书，却只能在指定应用里读，这笔钱买到的算不算一本书？\n平台能帮人保管书架，可读者换设备时能带走什么，也该在付款前讲清楚。",handle:"",blue:0,score:77,replies:62,quotes:18,likes:157,created:3},
 {id:"sample-city",kind:"debate",topic:"公共空间",body:"给街角长椅装上扶手，是方便起身，还是限制谁能休息？\n同一处设计可以同时帮到一些人，也让另一些人失去容身的地方。",handle:"",blue:0,score:72,replies:39,quotes:15,likes:112,created:2},
 {id:"sample-blueart",kind:"blue",topic:"互关讨论",body:"插画区蓝互关，有没有也在做小画册的人？\n评论里聊聊最近最想印出来的一页。",handle:"",blue:1,score:58,replies:27,quotes:3,likes:45,created:1}
];
export const sampleText:Record<string,string> = {
 "sample-ai":"评奖前，主办方得先说清楚奖的是什么。如果奖的是成品，同场比较说得通。如果奖的是技法，创作过程就该进入评审。比起争论谁算艺术家，我更想先看到一份写得明白的规则。",
 "sample-work":"如果团队只能靠看见同事坐在工位上判断进度，回办公室也只是把管理问题藏起来。远程工作的门槛应该是交接清楚、结果可查，不能拿绿灯亮了多久当作贡献。",
 "sample-art":"如果平台关门就能带走整座书架，结账页面就该把「购买」写得更具体。阅读权可以按服务卖，前提是读者在付款前就知道自己能不能导出、保存和转移。",
 "sample-city":"一把长椅能不能让人躺下，和能不能帮老人起身，是两个设计问题。拿其中一个替另一个作答，最容易漏掉的，是那个压根没被请来参与讨论的人。"
};
export const samplePeople:Person[]=[{uid:"demo-a",handle:"",name:"岛屿手记",blue:1},{uid:"demo-b",handle:"",name:"半格工作室",blue:0},{uid:"demo-c",handle:"",name:"慢慢写代码",blue:1}];
export async function api<T=unknown>(path:string, data?:unknown): Promise<T> {
 const response=await fetch("/api/"+path,{method:data===undefined?"GET":"POST",credentials:"same-origin",cache:"no-store",...(data===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(data)})});
 let value;
 try {value=await response.json();} catch {throw new Error("服务暂时无法访问，请稍后再试。");}
 if(!response.ok) throw new Error(value && typeof value==="object" && "error" in value && typeof value.error==="string" ? value.error : "请求未完成。");
 return value as T;
}
export function bodyTitle(body:string) { return body.split(/\n/)[0]; }
export function fmt(t:number) {return t ? new Intl.DateTimeFormat("zh-CN",{month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date(t*1000)) : "尚未扫描";}
export function count(n:number) { return new Intl.NumberFormat("zh-CN",{notation:n>=10000?"compact":"standard"}).format(n); }
