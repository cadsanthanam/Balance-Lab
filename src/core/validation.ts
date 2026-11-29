import type { Result } from './contracts.js';
import { normalizeZero } from './units.js';
import { validUnicode } from './strictJson.js';
/** Generic strict validation primitives. Domain-specific admissibility, recomputation and
 * bounds remain in the owning physics/controller/assembly/trace/AI modules. */
export type Schema<T> = (value:unknown,path:string)=>Result<T>;
type Output<S> = S extends Schema<infer T>?T:never;
const reject=(path:string,detail:string):Result<never>=>({ok:false,code:'INVALID_CONFIGURATION',detail,field:path||null});
const success=<T>(value:T):Result<T>=>({ok:true,value});
const child=(p:string,k:string)=>p+'/'+k.replace(/~/g,'~0').replace(/\//g,'~1');
export function validate<T>(schema:Schema<T>,value:unknown):Result<T>{
  try{return schema(value,'');}catch{return reject('','Uninspectable input');}
}
export const finiteNumber:Schema<number> = (v,p)=>typeof v==='number'&&Number.isFinite(v)?success(normalizeZero(v)):reject(p,'Expected finite number');
export const booleanValue:Schema<boolean> = (v,p)=>typeof v==='boolean'?success(v):reject(p,'Expected boolean');
export function finiteRange(min:number,max:number):Schema<number>{
  if(!Number.isFinite(min)||!Number.isFinite(max)||min>max)throw new RangeError('Invalid schema range');
  return (v,p)=>{const n=finiteNumber(v,p);return n.ok&&n.value>=min&&n.value<=max?n:reject(p,'Number outside finite interval');};
}
export function safeInteger(min:number,max:number):Schema<number>{
  if(!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min>max)throw new RangeError('Invalid integer schema range');
  return (v,p)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max?success(normalizeZero(v)):reject(p,'Expected bounded safe integer');
}
export function stringValue(maxLength:number,minLength=0):Schema<string>{
  if(!Number.isSafeInteger(maxLength)||!Number.isSafeInteger(minLength)||minLength<0||maxLength<minLength)throw new RangeError('Invalid string schema bounds');
  return (v,p)=>typeof v==='string'&&v.length>=minLength&&v.length<=maxLength&&validUnicode(v)?success(v):reject(p,'Expected bounded Unicode string');
}
export function literal<const T extends string|number|boolean|null>(expected:T):Schema<T>{
  return (v,p)=>v===expected?success(expected):reject(p,'Unexpected literal');
}
export function enumeration<const T extends readonly (string|number)[]>(values:T):Schema<T[number]>{
  const allowed=new Set<unknown>(values);
  return (v,p)=>allowed.has(v)?success(v as T[number]):reject(p,'Unknown enum value');
}
export function nullable<T>(schema:Schema<T>):Schema<T|null>{return (v,p)=>v===null?success(null):schema(v,p);}
export function oneOf<const S extends readonly Schema<unknown>[]>(...schemas:S):Schema<Output<S[number]>>{
  return (v,p)=>{for(const s of schemas){const r=s(v,p);if(r.ok)return r as Result<Output<S[number]>>;}return reject(p,'No permitted variant');};
}
function ownValue(value:object,key:PropertyKey):PropertyDescriptor|undefined{
  const d=Object.getOwnPropertyDescriptor(value,key);
  return d&&'value' in d&&d.enumerable?d:undefined;
}
function plainRecord(value:unknown):value is Record<string,unknown>{
  if(typeof value!=='object'||value===null||Array.isArray(value))return false;
  const proto:unknown=Object.getPrototypeOf(value);
  return proto===null||proto===Object.prototype;
}
export function exactObject<const S extends Readonly<Record<string,Schema<unknown>>>>(shape:S):Schema<{readonly [K in keyof S]:Output<S[K]>}>{
  const keys=Object.keys(shape), keyset=new Set(keys);
  return (v,p)=>{
    if(!plainRecord(v))return reject(p,'Expected plain record');
    const got=Reflect.ownKeys(v);
    if(got.length!==keys.length||got.some(k=>typeof k!=='string'||!keyset.has(k)))return reject(p,'Missing or unknown field');
    const out:Record<string,unknown>=Object.create(null) as Record<string,unknown>;
    for(const k of keys){
      const d=ownValue(v,k), decoder=shape[k];
      if(!d||!decoder)return reject(child(p,k),'Missing or non-data field');
      const r=decoder(d.value,child(p,k));if(!r.ok)return r;out[k]=r.value;
    }
    return success(Object.freeze(out) as {readonly [K in keyof S]:Output<S[K]>});
  };
}
export function arrayOf<T>(schema:Schema<T>,min:number,max:number):Schema<readonly T[]>{
  if(!Number.isSafeInteger(min)||!Number.isSafeInteger(max)||min<0||max<min)throw new RangeError('Invalid array schema bounds');
  return (v,p)=>{
    if(!Array.isArray(v)||Object.getPrototypeOf(v)!==Array.prototype||v.length<min||v.length>max||Reflect.ownKeys(v).length!==v.length+1)return reject(p,'Invalid array shape');
    const out:T[]=[];
    for(let i=0;i<v.length;i++){const d=ownValue(v,String(i));if(!d)return reject(child(p,String(i)),'Sparse or non-data array');const r=schema(d.value,child(p,String(i)));if(!r.ok)return r;out.push(r.value);}
    return success(Object.freeze(out));
  };
}
export function tuple2<A,B>(a:Schema<A>,b:Schema<B>):Schema<readonly [A,B]>{
  return (v,p)=>{
    if(!Array.isArray(v)||Object.getPrototypeOf(v)!==Array.prototype||v.length!==2||Reflect.ownKeys(v).length!==3)return reject(p,'Expected dense pair');
    const x=ownValue(v,'0'),y=ownValue(v,'1');if(!x||!y)return reject(p,'Invalid pair property');
    const r=a(x.value,child(p,'0'));if(!r.ok)return r;const s=b(y.value,child(p,'1'));if(!s.ok)return s;return success(Object.freeze([r.value,s.value] as const));
  };
}
export function refine<T>(schema:Schema<T>,predicate:(v:T)=>boolean,detail:string):Schema<T>{
  return (v,p)=>{const r=schema(v,p);return r.ok&&!predicate(r.value)?reject(p,detail):r;};
}
