import type { JsonValue, Result } from './contracts.js';
/** R004/R011/§13.1: caller chooses limits for each schema before decoding. */
export type JsonLimits = Readonly<{maxBytes:number;maxDepth:number;maxTokens:number;maxTokenChars:number;maxContainerEntries:number}>;
export const MODEL_JSON_LIMITS:JsonLimits = Object.freeze({maxBytes:128*1024,maxDepth:32,maxTokens:32_768,maxTokenChars:16_384,maxContainerEntries:16_384});
export const EVIDENCE_JSON_LIMITS:JsonLimits = Object.freeze({maxBytes:32*1024*1024,maxDepth:32,maxTokens:2_000_000,maxTokenChars:1_048_576,maxContainerEntries:1_000_000});
export function limitsValid(l:JsonLimits):boolean {
  return Object.values(l).every(v=>Number.isSafeInteger(v)&&v>0) &&
    l.maxBytes<=32*1024*1024 && l.maxDepth<=32 &&
    l.maxTokens<=2_000_000 && l.maxTokenChars<=l.maxBytes && l.maxContainerEntries<=l.maxTokens;
}
export function validUnicode(s:string):boolean {
  for(let i=0;i<s.length;i++){
    const c=s.charCodeAt(i);
    if(c>=0xd800&&c<=0xdbff){const d=s.charCodeAt(++i);if(!(d>=0xdc00&&d<=0xdfff))return false;}
    else if(c>=0xdc00&&c<=0xdfff)return false;
  }
  return true;
}
class JsonFailure extends Error {
  constructor(readonly resource:boolean,message:string){super(message);}
}
export function parseStrictJson(input:Uint8Array, limits:JsonLimits):Result<JsonValue> {
  let i=0, tokens=0;
  const bad=(message:string):never=>{throw new JsonFailure(false,message+' at character '+i);};
  const cap=(message:string):never=>{throw new JsonFailure(true,message);};
  try{
    if(!limitsValid(limits)) return {ok:false,code:'INVALID_CONFIGURATION',detail:'Invalid JSON limits',field:null};
    if(!(input instanceof Uint8Array)) bad('Expected UTF-8 bytes');
    if(input.byteLength>limits.maxBytes) cap('JSON byte limit');
    if(input[0]===0xef&&input[1]===0xbb&&input[2]===0xbf) bad('BOM forbidden');
    const s=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(input);
    const ws=()=>{while(i<s.length&&(s[i]===' '||s[i]==='\t'||s[i]==='\r'||s[i]==='\n'))i++;};
    const takeToken=()=>{if(++tokens>limits.maxTokens)cap('JSON token limit');};
    const string=():string=>{
      const start=i++; let closed=false;
      while(i<s.length){
        if(i-start>limits.maxTokenChars)cap('JSON string token limit');
        const c=s.charCodeAt(i++);
        if(c===34){closed=true;break;}
        if(c<32)bad('Unescaped control');
        if(c===92){
          if(i>=s.length)bad('Incomplete escape');
          const esc=s[i++];
          if(esc==='u'){
            if(!/^[0-9a-fA-F]{4}$/.test(s.slice(i,i+4)))bad('Invalid Unicode escape');
            i+=4;
          }else if(!esc||!'"\\/bfnrt'.includes(esc))bad('Invalid escape');
        }
      }
      if(!closed)bad('Unterminated string');
      if(i-start>limits.maxTokenChars)cap('JSON string token limit');
      const decoded:unknown=JSON.parse(s.slice(start,i));
      if(typeof decoded!=='string'||!validUnicode(decoded))bad('Invalid Unicode scalar string');
      return decoded as string;
    };
    const value=(depth:number):JsonValue=>{
      ws();takeToken();const c=s[i];
      if(c==='"')return string();
      if(c==='{'||c==='['){
        if(depth>=limits.maxDepth)cap('JSON nesting limit');
        i++;ws();
        if(c==='['){
          const a:JsonValue[]=[];
          if(s[i]===']'){i++;return Object.freeze(a);}
          for(;;){
            if(a.length>=limits.maxContainerEntries)cap('JSON array entry limit');
            a.push(value(depth+1));ws();
            const end=s[i++];
            if(end===']')return Object.freeze(a);
            if(end!==',')bad('Expected array separator');
          }
        }
        const obj:Record<string,JsonValue>=Object.create(null) as Record<string,JsonValue>;
        const keys=new Set<string>();
        if(s[i]==='}'){i++;return Object.freeze(obj);}
        for(;;){
          ws();if(s[i]!=='"')bad('Expected object key');
          takeToken();const key=string();
          if(keys.has(key))bad('Duplicate decoded key');
          if(keys.size>=limits.maxContainerEntries)cap('JSON object entry limit');
          keys.add(key);ws();if(s[i++]!==':')bad('Expected colon');
          obj[key]=value(depth+1);ws();const end=s[i++];
          if(end==='}')return Object.freeze(obj);
          if(end!==',')bad('Expected object separator');
        }
      }
      if(s.startsWith('true',i)){i+=4;return true;}
      if(s.startsWith('false',i)){i+=5;return false;}
      if(s.startsWith('null',i)){i+=4;return null;}
      if(c==='-'||(c!==undefined&&c>='0'&&c<='9')){
        const start=i;
        while(i<s.length&&/[0-9eE+.\-]/.test(s[i]??'')){
          i++;if(i-start>limits.maxTokenChars)cap('JSON number token limit');
        }
        const raw=s.slice(start,i);
        if(!/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(raw))bad('Invalid JSON number');
        const n=Number(raw);if(!Number.isFinite(n))bad('Numeric overflow');
        const mantissa=raw.split(/[eE]/,1)[0]??'';
        if(n===0&&/[1-9]/.test(mantissa))bad('Nonzero numeric underflow');
        return n===0?0:n;
      }
      return bad('Unexpected JSON token');
    };
    const result=value(0);ws();if(i!==s.length)bad('Trailing content');
    return {ok:true,value:result};
  }catch(e){
    return {ok:false,code:e instanceof JsonFailure&&e.resource?'RESOURCE_LIMIT':'INVALID_EVIDENCE',detail:e instanceof JsonFailure?e.message:'Invalid UTF-8 or JSON',field:null};
  }
}
