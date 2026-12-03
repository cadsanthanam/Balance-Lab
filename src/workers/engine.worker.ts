/** BL07 §11: one worker, one active operation, owner-side evidence admission. */
import type {WorkerOutput,Result,ErrorCode,ExperimentResult,ComparisonView,Progress} from '../core/contracts.js';
import {isSha256} from '../core/sha256.js';
import {assemble,preflight} from '../experiments/assemble.js';
import type {AssemblyContext,PhaseObservation} from '../experiments/assemble.js';
import {admitWireEvidence,exportEvidence,importEvidence} from '../evidence/package.js';
import type {EvidenceContext} from '../evidence/schema.js';
import {deriveSubset} from '../analysis/comparison.js';
import {decodeInput,readCorrelation,matches,runHash,evidenceOperationHash,sourceIdentity,traceBuffers} from './protocol.js';
import type {Correlation,InputIngress} from './protocol.js';
import {validateFixedDesign} from '../control/fixedDesign.js';
import {OperationBuffers,BufferLimitError} from '../runtime/traceStore.js';
export type WorkerResourceObservation=Readonly<{operation:string;phases:readonly PhaseObservation[];peak:OperationBuffers['peak'];transferredBytes:number;detached:boolean;releasedBytes:number;elapsedMs:number;cancelToTerminalMs:number|null}>;
export type EnginePort=Readonly<{post:(message:WorkerOutput,transfer:ArrayBuffer[])=>void;close:()=>void;fatal:(detail:string)=>void;observeResources?:(sample:WorkerResourceObservation)=>void}>;
const task=()=>new Promise<void>(r=>setTimeout(r,0));
/** Each call still yields a macrotask. Avoid nested-timer clamping for most
 * checkpoints, periodically yielding to timers as well. No solver decisions
 * depend on elapsed time; the channel is operation-scoped and always closed. */
function operationTasks(){
 if(typeof MessageChannel!=='function')return {yieldTask:task,close:()=>{}};
 const channel=new MessageChannel();let resolve: (()=>void)|null=null,sequence=0;
 channel.port1.onmessage=()=>{const r=resolve;resolve=null;r?.();};
 return {yieldTask:()=>++sequence%8===0?task():new Promise<void>(r=>{resolve=r;channel.port2.postMessage(null);}),close:()=>{channel.port1.close();channel.port2.close();}};
}
function take<T>(v:Result<T>):T{if(!v.ok)throw new OperationError(v.code,v.detail,v.field);return v.value;}
class OperationError extends Error{constructor(readonly code:ErrorCode,message:string,readonly field:string|null=null){super(message);}}
function require(v:unknown,detail:string):asserts v{if(!v)throw new OperationError('INVALID_EVIDENCE',detail);}
export function createEngineHost(port:EnginePort,ctx:AssemblyContext,baselineManifestSha256:string){
 if(![ctx.engineBuildId,ctx.artifactManifestSha256,baselineManifestSha256].every(isSha256))throw Error('Missing trusted worker build binding');
 let active:{id:Correlation;cancelled:boolean;cancelAt:number|null}|null=null,generation:number|null=null,disposed=false,lastSequence=0;
 const stop=()=>{disposed=true;if(active)active.cancelled=true;active=null;port.close();};
 const send=(id:Correlation,type:WorkerOutput['type'],payload:WorkerOutput['payload'],transfer:ArrayBuffer[]=[])=>{if(!disposed)port.post({...id,protocolVersion:'1.0.0',type,payload} as WorkerOutput,transfer);};
 const fail=(id:Correlation,code:ErrorCode,detail:string,field:string|null=null)=>send(id,'FAULT',{code,detail,field,result:null});
 const evidence:EvidenceContext={engineBuildId:ctx.engineBuildId,artifactManifestSha256:ctx.artifactManifestSha256,baselineManifestSha256,preflight:async(config,h)=>{
  const b={config,engineBuildId:ctx.engineBuildId,artifactManifestSha256:ctx.artifactManifestSha256},d=runHash(b);if(!d.ok)return d;
  const p=await preflight(b,d.value,ctx,h);return p.ok?{ok:true,value:{resolvedExperiment:p.value.resolvedExperiment,reports:p.value.preflightReports.map(l=>l.preflight)}}:p;
 }};
 async function execute(e:InputIngress,op:NonNullable<typeof active>){
  const id=op.id,buffers=new OperationBuffers(),phases:PhaseObservation[]=[],started=performance.now(),scheduler=operationTasks(),h={observePhase:(p:PhaseObservation)=>{phases.push(p);},buffers,cancelled:()=>op.cancelled||disposed,yieldTask:scheduler.yieldTask,finalizeYieldTask:scheduler.yieldTask};let last=-Infinity,transferredBytes=0,detached=true,terminalAt:number|null=null;
  const progress=(p:Progress)=>{const now=performance.now();if(now-last>=100&&active===op&&!disposed){last=now;send(id,'PROGRESS',p);}};
  const final=(type:WorkerOutput['type'],payload:WorkerOutput['payload'],transfer:ArrayBuffer[]=[])=>{if(active!==op||disposed)return;transferredBytes=transfer.reduce((n,b)=>n+b.byteLength,0);send(id,type,payload,transfer);detached=transfer.every(b=>b.byteLength===0);for(const b of transfer)buffers.release(b);terminalAt=performance.now();active=null;};
  const checkCancel=()=>{if(h.cancelled())throw new OperationError('CANCELLED','Operation cancelled');};
  const resultTransfer=(r:ExperimentResult)=>[...take(traceBuffers(r))];
  try{
   await h.yieldTask();checkCancel();
   switch(e.type){
    case 'START':{
     const a=take(await assemble(id.requestId,e.payload,id.requestHash,ctx,{...h,onProgress:progress,onPreflight:p=>send(id,'PREFLIGHT',{preflightReports:p.preflightReports,resolvedExperiment:p.resolvedExperiment})}));
     const transfer=resultTransfer(a.result);
     if(a.type==='FAULT')final('FAULT',{code:a.code??'ENGINE_FAULT',detail:'Execution fault',field:null,result:a.result},transfer);
     else final(a.type,{result:a.result},transfer);return;
    }
    case 'PREVIEW':{const p=take(await preflight(e.payload,id.requestHash,ctx,h));checkCancel();final('PREVIEW_RESULT',{draftRevision:e.payload.draftRevision,preflightReports:p.preflightReports,resolvedExperiment:p.resolvedExperiment});return;}
    case 'SUBSET':case 'EXPORT':{
     for(const b of take(traceBuffers(e.payload.source)))buffers.retain('trace',b);require(take(sourceIdentity(e.payload.source))===e.payload.evidenceIdentity,'Evidence identity mismatch');
     const source=take(await admitWireEvidence(e.payload.source,evidence,h));checkCancel();
     if(e.type==='SUBSET'){const v=take(await deriveSubset(source,e.payload.laneIds,h));checkCancel();final('SUBSET_RESULT',{evidenceIdentity:e.payload.evidenceIdentity,view:v});return;}
     const subset=e.payload.subset as ComparisonView|null,ids=subset?subset.laneIds:source.lanes.map(l=>l.laneId);
     require(take(evidenceOperationHash('EXPORT',e.payload.evidenceIdentity,ids))===id.requestHash,'Export descriptor mismatch');
     const out=take(await exportEvidence(source,evidence,subset,h));checkCancel();
     require(out.bytes.buffer instanceof ArrayBuffer&&out.bytes.byteOffset===0&&out.bytes.byteLength===out.bytes.buffer.byteLength,'Noncompact ZIP output');
     final('EXPORT_RESULT',{evidenceIdentity:e.payload.evidenceIdentity,bytes:out.bytes.buffer,filename:out.filename,sha256:out.sha256},[out.bytes.buffer]);return;
    }
    case 'IMPORT':{const v=take(await importEvidence(new Uint8Array(e.payload.bytes),evidence,h));checkCancel();final('IMPORT_RESULT',v,resultTransfer(v.result));return;}
    default:throw new OperationError('INVALID_CONFIGURATION','Invalid operation');
   }
  }catch(e){if(active!==op||disposed)return;const x=e instanceof OperationError?e:new OperationError(e instanceof BufferLimitError?'RESOURCE_LIMIT':'ENGINE_FAULT',e instanceof Error?e.message:'Worker failure');
   if(x.code==='CANCELLED')final('CANCELLED',{result:null});else final('FAULT',{code:x.code,detail:x.message,field:x.field,result:null});
  }finally{scheduler.close();const peak=buffers.peak;buffers.clear();if(active===op)active=null;try{port.observeResources?.({operation:e.type,phases:Object.freeze(phases),peak,transferredBytes,detached,releasedBytes:buffers.current.total,elapsedMs:performance.now()-started,cancelToTerminalMs:op.cancelAt!==null&&terminalAt!==null?terminalAt-op.cancelAt:null});}catch{/* instrumentation only */}}
 }
 return Object.freeze({receive:(message:unknown)=>{
  if(disposed)return;const c=readCorrelation(message);if(!c.ok){port.fatal(c.detail);stop();return;}
  if(generation!==null&&c.value.workerGeneration!==generation)return;
  const decoded=decodeInput(message);
  if(!decoded.ok){fail(c.value,decoded.code,decoded.detail,decoded.field);if(active&&matches(active.id,c.value))stop();return;}
  const e=decoded.value;if(generation===null)generation=e.workerGeneration;
  if(e.type==='DISPOSE'){if(e.requestId==='init'||active&&matches(active.id,c.value))stop();return;}
  if(e.type==='CANCEL'){if(active&&matches(active.id,c.value)&&!active.cancelled){active.cancelled=true;active.cancelAt=performance.now();}return;}
  if(active){if(!matches(active.id,c.value))fail(c.value,'INVALID_CONFIGURATION','Worker already has an active operation');return;}
  const seq=/^op-([1-9][0-9]*)$/.exec(e.requestId);if(seq){const n=Number(seq[1]);if(!Number.isSafeInteger(n)||n<=lastSequence)return;lastSequence=n;}
  const op={id:c.value,cancelled:false,cancelAt:null};active=op;void execute(e,op).catch(error=>{if(!disposed){port.fatal(String(error));stop();}});
 },dispose:stop});
}
/** Build-only injected binding. No participant message can install artifacts. */
declare const __BL_WORKER_BINDING__:Readonly<{engineBuildId:string;artifactManifestSha256:string;baselineManifestSha256:string;fixedArtifactText:string}>|undefined;
type DedicatedPort={postMessage:(v:WorkerOutput,t:ArrayBuffer[])=>void;close:()=>void;onmessage:((e:MessageEvent<unknown>)=>void)|null;onmessageerror:((e:MessageEvent<unknown>)=>void)|null;importScripts?:unknown;document?:unknown};
const scope=globalThis as unknown as DedicatedPort;
if(typeof scope.postMessage==='function'&&typeof scope.close==='function'&&scope.document===undefined){
 if(typeof __BL_WORKER_BINDING__==='undefined')throw Error('Worker build binding not generated');
 const b=__BL_WORKER_BINDING__,fixed=take(validateFixedDesign(new TextEncoder().encode(b.fixedArtifactText)));
 const host=createEngineHost({post:(m,t)=>scope.postMessage(m,t),close:()=>scope.close(),fatal:d=>{scope.postMessage({type:'WORKER_PROTOCOL_FAULT',detail:d} as unknown as WorkerOutput,[]);}},Object.freeze({engineBuildId:b.engineBuildId,artifactManifestSha256:b.artifactManifestSha256,fixed,model:null}),b.baselineManifestSha256);
 scope.onmessage=e=>host.receive(e.data);scope.onmessageerror=()=>{host.dispose();throw Error('Worker message deserialization failure');};
}
