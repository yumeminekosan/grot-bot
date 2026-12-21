"use client";
import {ModelConnection, ModelProvider} from "./data";

const presets:Record<ModelProvider,{baseUrl:string;protocol:"openai"|"anthropic"}> = {
  custom:{baseUrl:"",protocol:"openai"},
  xai:{baseUrl:"https://api.x.ai/v1",protocol:"openai"},
  anthropic:{baseUrl:"https://api.anthropic.com/v1",protocol:"anthropic"},
  vibi:{baseUrl:"https://api.vibi.top/v1",protocol:"openai"}
};
type Props = {value:ModelConnection; onChange:(value:ModelConnection)=>void; apiKey:string; setKey:(value:string)=>void; required:boolean; disabled?:boolean};
export default function ModelFields({value,onChange,apiKey,setKey,required,disabled}:Props) {
  return <fieldset className="model-fields" disabled={disabled}>
    <label>服務來源<select value={value.provider} onChange={e=>{
      const provider=e.target.value as ModelProvider;
      onChange({provider,...presets[provider],model:""}); setKey("");
    }}><option value="custom">自訂中轉／相容接口</option><option value="xai">Grok 官方</option><option value="anthropic">Claude 官方</option><option value="vibi">Vibi 中轉</option></select></label>
    <label>接口網址<input type="url" required autoComplete="off" value={value.baseUrl} onChange={e=>onChange({...value,baseUrl:e.target.value})} placeholder="https://你的中轉站/v1"/></label>
    <label>接口格式<select value={value.protocol} onChange={e=>onChange({...value,protocol:e.target.value as ModelConnection["protocol"]})}><option value="openai">OpenAI 相容 · Grok 與多數中轉</option><option value="anthropic">Anthropic Messages · Claude</option></select></label>
    <label>模型名稱<input autoComplete="off" value={value.model} onChange={e=>onChange({...value,model:e.target.value})} placeholder="填服務商的模型 ID，或留空自動尋找"/></label>
    <label>API 金鑰<input type="password" autoComplete="new-password" required={required} value={apiKey} onChange={e=>setKey(e.target.value)} placeholder={required?"貼上這個接口的 API 金鑰":"已儲存，留空沿用"}/></label>
    <p className="model-help">儲存時會向所填接口發出一次簡短測試。金鑰由私人後端加密保存。</p>
  </fieldset>;
}
