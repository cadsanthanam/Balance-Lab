/** BL07 §11/§19/§21: staged wire admission. Correlation never admits evidence. */
import type {Result,ErrorCode,RunBinding,WorkerEnvelope,Progress,LaneId} from '../core/contracts.js';
import {canonicalSha256,isSha256,sha256} from '../core/sha256.js';
import {MODEL_JSON_LIMITS} from '../core/strictJson.js';
import {validUnicode} from '../core/strictJson.js';
import {validateExperimentConfig} from '../experiments/config.js';
export const PROTOCOL_VERSION='1.0.0' as const;
export const ZIP_BYTE_LIMIT=32*1024*1024;
export type Operation='START'|'PREVIEW'|'SUBSET'|'EXPORT'|'IMPORT';
export type Correlation=Readonly<{workerGeneration:number;requestId:string;requestHash:string}>;
export type Active=Correlation & Readonly<{type:Operation}>;
/** Nested evidence stays unknown until the worker/client semantic admission service. */
export type InputIngress=WorkerEnvelope<'START',RunBinding>|WorkerEnvelope<'PREVIEW',RunBinding & {readonly draftRevision:number}>|WorkerEnvelope<'SUBSET',Readonly<{evidenceIdentity:string;laneIds:readonly LaneId[];source:unknown}>>|WorkerEnvelope<'EXPORT',Readonly<{evidenceIdentity:string;source:unknown;subset:unknown}>>|WorkerEnvelope<'IMPORT',Readonly<{bytes:ArrayBuffer;byteSha256:string}>>|WorkerEnvelope<'CANCEL'|'DISPOSE',Readonly<Record<string,never>>>;
export type OutputIngress=WorkerEnvelope<string,Readonly<Record<string,unknown>>>;
const ok=<T>(value:T):Result<T>=>({ok:true,value});
const bad=(detail:string,code:ErrorCode='INVALID_CONFIGURATION'):Result<never>=>({ok:false,code,detail,field:null});
const hash=(v:unknown)=>canonicalSha256(v,MODEL_JSON_LIMITS);
function require(v:unknown,detail:string):asserts v{if(!v)throw Error(detail);}
function record(v:unknown):v is Record<string,unknown>{return v!==null&&typeof v==='object'&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);}
function data(v:unknown,k:string):unknown{require(record(v),'Expected plain record');const d=Object.getOwnPropertyDescriptor(v,k);require(d&&'value' in d&&d.enumerable,'Missing or non-data field');return d.value;}
function exact(v:unknown,keys:readonly string[]):Readonly<Record<string,unknown>>{require(record(v),'Expected plain record');const got=Reflect.ownKeys(v);require(got.length===keys.length&&got.every(k=>typeof k==='string'&&keys.includes(k)),'Unknown or missing field');return Object.freeze(Object.fromEntries(keys.map(k=>[k,data(v,k)])));}
const integer=(v:unknown,min=0,max=Number.MAX_SAFE_INTEGER):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
const text=(v:unknown,max=4096):v is string=>typeof v==='string'&&v.length>0&&v.length<=max&&validUnicode(v);
const lane=(v:unknown):v is LaneId=>v==='lane-1'||v==='lane-2'||v==='lane-3'||v==='lane-4';
function lanes(v:unknown):readonly LaneId[]{require(Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length>=2&&v.length<=4&&Reflect.ownKeys(v).length===v.length+1,'Invalid lane selection');const out:LaneId[]=[];for(let i=0;i<v.length;i++){const d=Object.getOwnPropertyDescriptor(v,String(i));require(d&&'value' in d&&d.enumerable&&lane(d.value),'Invalid lane ID');out.push(d.value);}require(new Set(out).size===out.length,'Duplicate lane ID');return Object.freeze(out);}
export function readCorrelation(v:unknown):Result<Correlation>{try{const workerGeneration=data(v,'workerGeneration'),requestId=data(v,'requestId'),requestHash=data(v,'requestHash');require(integer(workerGeneration,1)&&text(requestId,128)&&isSha256(requestHash),'Invalid correlation header');return ok(Object.freeze({workerGeneration,requestId,requestHash}));}catch{return bad('Uncorrelatable envelope','ENGINE_FAULT');}}
export function matches(a:Correlation,b:Correlation):boolean{return a.workerGeneration===b.workerGeneration&&a.requestId===b.requestId&&a.requestHash===b.requestHash;}
function envelope(v:unknown,c:Correlation){const e=exact(v,['protocolVersion','workerGeneration','requestId','requestHash','type','payload']);require(e.protocolVersion===PROTOCOL_VERSION&&text(e.type,32),'Unsupported protocol/type');return {...c,protocolVersion:PROTOCOL_VERSION,type:e.type,payload:e.payload};}
function runPayload(p:Readonly<Record<string,unknown>>):RunBinding{const c=validateExperimentConfig(p.config);require(c.ok,c.ok?'':c.detail);require(isSha256(p.engineBuildId)&&isSha256(p.artifactManifestSha256),'Invalid build identity');return Object.freeze({config:c.value,engineBuildId:p.engineBuildId,artifactManifestSha256:p.artifactManifestSha256});}
export function runHash(binding:RunBinding):Result<string>{return hash({config:binding.config,engineBuildId:binding.engineBuildId,artifactManifestSha256:binding.artifactManifestSha256});}
/** Caller supplies original-order IDs, after semantic source admission. */
export function evidenceOperationHash(type:'SUBSET'|'EXPORT',evidenceIdentity:string,laneIds:readonly LaneId[]):Result<string>{if(!isSha256(evidenceIdentity)||laneIds.length<(type==='SUBSET'?2:1)||laneIds.length>4||!laneIds.every(lane)||laneIds.some((v,i)=>i>0&&v<=laneIds[i-1]!))return bad('Invalid evidence operation descriptor');return hash({type,evidenceIdentity,laneIds});}
export function importHash(byteSha256:string):Result<string>{return isSha256(byteSha256)?hash({type:'IMPORT',byteSha256}):bad('Invalid import digest');}
function zip(v:unknown):v is ArrayBuffer{return v instanceof ArrayBuffer&&Object.getPrototypeOf(v)===ArrayBuffer.prototype&&v.byteLength>=22&&v.byteLength<=ZIP_BYTE_LIMIT;}
export function decodeInput(v:unknown):Result<InputIngress>{
 const c=readCorrelation(v);if(!c.ok)return c;
 try{
  const e=envelope(v,c.value),p=e.payload;
  require(e.requestId!=='init'||e.type==='DISPOSE','Reserved request ID');
  switch(e.type){
   case 'START':case 'PREVIEW':{
    const preview=e.type==='PREVIEW',r=exact(p,preview?['config','engineBuildId','artifactManifestSha256','draftRevision']:['config','engineBuildId','artifactManifestSha256']);
    const b=runPayload(r),d=runHash(b);require(d.ok&&d.value===e.requestHash,'Run request digest mismatch');
    if(preview){require(integer(r.draftRevision),'Invalid preview revision');return ok(Object.freeze({...e,type:'PREVIEW',payload:Object.freeze({...b,draftRevision:r.draftRevision})}));}
    return ok(Object.freeze({...e,type:'START',payload:b}));
   }
   case 'SUBSET':{const r=exact(p,['evidenceIdentity','laneIds','source']);require(isSha256(r.evidenceIdentity)&&record(r.source),'Invalid subset ingress');const ids=lanes(r.laneIds),d=evidenceOperationHash('SUBSET',r.evidenceIdentity,ids);require(d.ok&&d.value===e.requestHash,'Subset operation digest mismatch');return ok(Object.freeze({...e,type:'SUBSET',payload:Object.freeze({evidenceIdentity:r.evidenceIdentity,laneIds:ids,source:r.source})}));}
   case 'EXPORT':{const r=exact(p,['evidenceIdentity','source','subset']);require(isSha256(r.evidenceIdentity)&&record(r.source)&&(r.subset===null||record(r.subset)),'Invalid export ingress');return ok(Object.freeze({...e,type:'EXPORT',payload:Object.freeze({evidenceIdentity:r.evidenceIdentity,source:r.source,subset:r.subset})}));}
   case 'IMPORT':{const r=exact(p,['bytes','byteSha256']);require(zip(r.bytes)&&isSha256(r.byteSha256),'Invalid import byte envelope');require(sha256(new Uint8Array(r.bytes))===r.byteSha256,'Import byte digest mismatch');const d=importHash(r.byteSha256);require(d.ok&&d.value===e.requestHash,'Import operation digest mismatch');return ok(Object.freeze({...e,type:'IMPORT',payload:Object.freeze({bytes:r.bytes,byteSha256:r.byteSha256})}));}
   case 'CANCEL':case 'DISPOSE':exact(p,[]);return ok(Object.freeze({...e,type:e.type,payload:Object.freeze({})}));
   default:return bad('Unknown input operation');
  }
 }catch(e){return bad(e instanceof Error?e.message:'Invalid input envelope');}
}
const families:Readonly<Record<Operation,readonly string[]>>=Object.freeze({START:['PREFLIGHT','PROGRESS','RESULT','FAULT','CANCELLED'],PREVIEW:['PROGRESS','PREVIEW_RESULT','FAULT','CANCELLED'],SUBSET:['PROGRESS','SUBSET_RESULT','FAULT','CANCELLED'],EXPORT:['PROGRESS','EXPORT_RESULT','FAULT','CANCELLED'],IMPORT:['PROGRESS','IMPORT_RESULT','FAULT','CANCELLED']});
const errors:readonly ErrorCode[]=['INVALID_CONFIGURATION','DESIGN_FAILURE','ML_REJECTED','ANALYSIS_UNAVAILABLE','INCOMPATIBLE_ARTIFACT','RESOURCE_LIMIT','NUMERICAL_FAULT','EVENT_AMBIGUOUS','ENGINE_FAULT','CANCELLED','INVALID_EVIDENCE','UNSUPPORTED_VERSION'];
function progress(v:unknown,op:Operation):Progress{
 const p=exact(v,['phase','laneId','acceptedSteps','completedLanes','totalLanes','fraction']);
 require(typeof p.phase==='string'&&(op==='START'?['PREFLIGHT','SIMULATE','ANALYZE']:[op]).includes(p.phase)&&(p.laneId===null||lane(p.laneId))&&integer(p.acceptedSteps,0,32000)&&integer(p.totalLanes,0,4)&&integer(p.completedLanes,0,p.totalLanes)&&(p.fraction===null||typeof p.fraction==='number'&&Number.isFinite(p.fraction)&&p.fraction>=0&&p.fraction<=1),'Invalid progress');
 require(typeof p.phase==='string'&&(p.phase!=='EXPORT'&&p.phase!=='IMPORT'||p.fraction===null),'Invalid progress phase');return p as unknown as Progress;
}
function reports(v:unknown):void{require(Array.isArray(v)&&Object.getPrototypeOf(v)===Array.prototype&&v.length>=1&&v.length<=4&&Reflect.ownKeys(v).length===v.length+1,'Invalid preflight report count');for(let i=0;i<v.length;i++){const d=Object.getOwnPropertyDescriptor(v,String(i));require(d&&'value' in d,'Invalid report array');const p=exact(d.value,['laneId','preflight']);require(p.laneId==='lane-'+(i+1)&&record(p.preflight),'Invalid report order');}}
function outputPayload(type:string,p:unknown,op:Operation):Readonly<Record<string,unknown>>{
 switch(type){
  case 'PROGRESS':return progress(p,op) as unknown as Readonly<Record<string,unknown>>;
  case 'PREFLIGHT':case 'PREVIEW_RESULT':{const r=exact(p,type==='PREFLIGHT'?['preflightReports','resolvedExperiment']:['draftRevision','preflightReports','resolvedExperiment']);reports(r.preflightReports);require(r.resolvedExperiment===null||record(r.resolvedExperiment),'Invalid resolved experiment');if(type==='PREVIEW_RESULT')require(integer(r.draftRevision),'Invalid draft revision');return r;}
  case 'RESULT':{const r=exact(p,['result']);require(record(r.result),'Missing result');return r;}
  case 'SUBSET_RESULT':{const r=exact(p,['evidenceIdentity','view']);require(isSha256(r.evidenceIdentity)&&record(r.view),'Invalid subset result');return r;}
  // The client must hash bytes asynchronously before accepting the download.
  case 'EXPORT_RESULT':{const r=exact(p,['evidenceIdentity','bytes','filename','sha256']);require(isSha256(r.evidenceIdentity)&&zip(r.bytes)&&text(r.filename,128)&&/^[A-Za-z0-9_.-]+\.zip$/.test(r.filename)&&isSha256(r.sha256),'Invalid export result');return r;}
  case 'IMPORT_RESULT':{const r=exact(p,['result','subset','imported']);require(record(r.result)&&(r.subset===null||record(r.subset))&&r.imported===true,'Invalid import result');return r;}
  case 'FAULT':{const r=exact(p,['code','detail','field','result']);require(errors.some(c=>c===r.code)&&text(r.detail)&&(r.field===null||text(r.field))&&(r.result===null||op==='START'&&record(r.result)),'Invalid fault payload');return r;}
  case 'CANCELLED':{const r=exact(p,['result']);require(r.result===null||op==='START'&&record(r.result),'Invalid cancellation payload');return r;}
  default:throw Error('Unknown output type');
 }
}
export type ResponseDisposition=Readonly<{kind:'STALE'}>|Readonly<{kind:'FAULT';detail:string}>|Readonly<{kind:'INGRESS';envelope:OutputIngress}>;
/** Sender generation is captured by the client, not read from the incoming message. */
export function correlateResponse(senderGeneration:number,currentGeneration:number,active:Active|null,message:unknown):ResponseDisposition{
 if(senderGeneration!==currentGeneration)return {kind:'STALE'};
 const c=readCorrelation(message);if(!c.ok)return {kind:'FAULT',detail:c.detail};
 if(!active||!matches(c.value,active))return {kind:'STALE'};
 try{const e=envelope(message,c.value);require(families[active.type].includes(e.type),'Response family mismatch');return {kind:'INGRESS',envelope:Object.freeze({...e,payload:outputPayload(e.type,e.payload,active.type)})};}
 catch(e){return {kind:'FAULT',detail:e instanceof Error?e.message:'Malformed matching response'};}
}

/** Bounded numeric ownership inspection before any clone, transfer or semantic walk. */
export function traceBuffers(value:unknown):Result<readonly ArrayBuffer[]>{
 try{
  const ls=data(value,'lanes');require(Array.isArray(ls)&&Object.getPrototypeOf(ls)===Array.prototype&&ls.length>=1&&ls.length<=4&&Reflect.ownKeys(ls).length===ls.length+1,'Invalid lane population');
  const buffers=new Set<ArrayBuffer>();let total=0;
  for(let i=0;i<ls.length;i++){const d=Object.getOwnPropertyDescriptor(ls,String(i));require(d&&'value' in d&&d.enumerable,'Invalid lane record');const t=data(d.value,'trace');if(t===null)continue;let size=0;
   for(const k of ['states','segments','commandNumbers','commandFlags']){
    const a=data(t,k),expected=k==='commandFlags'?Uint8Array.prototype:Float64Array.prototype;
    require(ArrayBuffer.isView(a)&&Object.getPrototypeOf(a)===expected&&a.buffer instanceof ArrayBuffer&&a.byteOffset===0&&a.byteLength===a.buffer.byteLength&&!buffers.has(a.buffer),'Invalid or aliased trace backing');
    buffers.add(a.buffer);size+=a.buffer.byteLength;
   }
   require(size<=8*1024*1024,'Lane trace capacity exceeded');total+=size;
  }
  require(total<=32*1024*1024,'Experiment trace capacity exceeded');return ok(Object.freeze([...buffers]));
 }catch(e){return bad(e instanceof Error?e.message:'Invalid trace ownership','INVALID_EVIDENCE');}
}
export function sourceIdentity(value:unknown):Result<string>{
 try{const requestId=data(value,'requestId'),requestHash=data(value,'requestHash'),reproductionHash=data(value,'reproductionHash'),engineBuildId=data(value,'engineBuildId');
  require(text(requestId,128)&&isSha256(requestHash)&&(reproductionHash===null||isSha256(reproductionHash))&&isSha256(engineBuildId),'Invalid evidence identity');
  return hash({requestId,requestHash,reproductionHash,engineBuildId});
 }catch(e){return bad(e instanceof Error?e.message:'Invalid evidence identity','INVALID_EVIDENCE');}
}
