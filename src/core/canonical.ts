import type { Result } from './contracts.js';
import { limitsValid, validUnicode, type JsonLimits } from './strictJson.js';
/** §13.1 restricted RFC 8785 domain. No getter/toJSON invocation or prototype mutation. */
class CanonicalFailure extends Error {
  constructor(readonly resource:boolean,message:string){super(message);}
}
export function canonicalBytes(input:unknown,limits:JsonLimits):Result<Uint8Array>{
  const encoder=new TextEncoder(), parts:string[]=[];
  const active=new WeakSet<object>();
  let bytes=0,tokens=0;
  const bad=(s:string):never=>{throw new CanonicalFailure(false,s);};
  const cap=(s:string):never=>{throw new CanonicalFailure(true,s);};
  const emit=(s:string)=>{bytes+=encoder.encode(s).byteLength;if(bytes>limits.maxBytes)cap('Canonical byte limit');parts.push(s);};
  const token=()=>{if(++tokens>limits.maxTokens)cap('Canonical token limit');};
  const text=(s:string)=>{if(s.length>limits.maxTokenChars)cap('Canonical string limit');if(!validUnicode(s))bad('Invalid Unicode scalar string');const q=JSON.stringify(s);if(q.length>limits.maxTokenChars)cap('Canonical string token limit');emit(q);};
  const data=(obj:object,k:PropertyKey):unknown=>{
    const d=Object.getOwnPropertyDescriptor(obj,k);
    if(!d||!('value' in d)||!d.enumerable)bad('Not an enumerable data property');
    return d?.value;
  };
  const write=(v:unknown,depth:number):void=>{
    token();
    if(v===null){emit('null');return;}
    if(typeof v==='string'){text(v);return;}
    if(typeof v==='boolean'){emit(v?'true':'false');return;}
    if(typeof v==='number'){if(!Number.isFinite(v))bad('Nonfinite number');emit(JSON.stringify(v));return;}
    if(typeof v!=='object'||v===null)return bad('Unsupported canonical value');
    if(depth>=limits.maxDepth)cap('Canonical nesting limit');
    if(active.has(v))bad('Cyclic object');
    active.add(v);
    try{
      if(Array.isArray(v)){
        if(Object.getPrototypeOf(v)!==Array.prototype)bad('Nonplain array');
        if(v.length>limits.maxContainerEntries)cap('Canonical array entry limit');
        const keys=Reflect.ownKeys(v);
        if(keys.length!==v.length+1)bad('Sparse or extended array');
        emit('[');
        for(let i=0;i<v.length;i++){if(i)emit(',');write(data(v,String(i)),depth+1);}
        emit(']');
      }else{
        const proto:unknown=Object.getPrototypeOf(v);
        if(proto!==Object.prototype&&proto!==null)bad('Nonplain record');
        const keys=Reflect.ownKeys(v);
        if(keys.length>limits.maxContainerEntries)cap('Canonical object entry limit');
        if(keys.some(k=>typeof k!=='string'))bad('Symbol key');
        const names=(keys as string[]).sort();
        emit('{');
        names.forEach((k,i)=>{if(i)emit(',');token();text(k);emit(':');write(data(v,k),depth+1);});
        emit('}');
      }
    }finally{active.delete(v);}
  };
  try{
    if(!limitsValid(limits))return {ok:false,code:'INVALID_CONFIGURATION',detail:'Invalid canonical limits',field:null};
    write(input,0);return {ok:true,value:encoder.encode(parts.join(''))};
  }catch(e){
    return {ok:false,code:e instanceof CanonicalFailure&&e.resource?'RESOURCE_LIMIT':'INVALID_EVIDENCE',detail:e instanceof CanonicalFailure?e.message:'Invalid canonical object',field:null};
  }
}
