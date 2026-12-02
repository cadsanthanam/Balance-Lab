/** Initial Wave 7A service tests; actual Worker/message transfer tests follow F100/F101. */
import {describe,it,expect} from 'vitest';
import type {ExperimentConfig,RunBinding,Result,WorkerEnvelope,Progress} from '../../src/core/contracts.js';
import {makePreset} from '../../src/experiments/presets.js';
import {commitDraft} from '../../src/experiments/config.js';
import {assemble,preflight} from '../../src/experiments/assemble.js';
import type {AssemblyContext} from '../../src/experiments/assemble.js';
import {runHash,decodeInput,readCorrelation,correlateResponse,evidenceOperationHash,importHash} from '../../src/workers/protocol.js';
import {sha256,canonicalSha256} from '../../src/core/sha256.js';
import {MODEL_JSON_LIMITS} from '../../src/core/strictJson.js';
import {analyzeTrace} from '../../src/analysis/metrics.js';
import {sampleAt} from '../../src/runtime/traceStore.js';
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
const h='a'.repeat(64),other='b'.repeat(64);
const ctx:AssemblyContext=Object.freeze({engineBuildId:h,artifactManifestSha256:other,fixed:null,model:null});
const base=get(makePreset('EXP-02'));
const manual=(kp:number)=>({sourceId:'BL.GAIN.MANUAL.1' as const,gains:{kp,ki:0,kd:0}});
const schedule={sourceId:'BL.GAIN.SCHEDULED.1' as const};
const config=(c:Partial<ExperimentConfig>={})=>get(commitDraft({...base,theta0Rad:0,disturbanceNm:0,hmaxUs:1000,lanes:[{laneId:'lane-1',gainSpec:schedule,antiWindup:'CONDITIONAL'}],...c}));
const binding=(c=config()):RunBinding=>({config:c,engineBuildId:h,artifactManifestSha256:other});
const envelope=(type:string,payload:unknown,requestHash=get(runHash(binding())),requestId='op-1',workerGeneration=1):WorkerEnvelope<string,unknown>=>({type,payload,requestId,requestHash,workerGeneration,protocolVersion:'1.0.0'});
const macro=()=>new Promise<void>(r=>setTimeout(r,0));
const fast=async()=>{}; // arithmetic diagnostics only; cancellation tests use actual macrotasks.
describe('Wave 7A atomic assembly',()=>{
 it('preview and start share exact canonical identity; no trajectory allocation during preview',async()=>{
  const b=binding(),d=get(runHash(b)),p=get(await preflight(b,d,ctx));
  expect(p.preflightReports[0]?.preflight.status).toBe('ACCEPTED');expect(p.resolvedExperiment).not.toBeNull();
  expect(p.reproductionHash).toBe(get(canonicalSha256(p.resolvedExperiment,MODEL_JSON_LIMITS)));
  expect(Object.isFrozen(p.config.lanes)).toBe(true);expect(Object.isFrozen(p.resolvedExperiment?.resolvedLanes)).toBe(true);
  expect((await preflight(b,other,ctx)).ok).toBe(false);expect((await preflight({...b,engineBuildId:other},d,ctx)).ok).toBe(false);
  expect((await preflight({...b,config:{...b.config,overrides:[]}},d,ctx)).ok).toBe(false);
 });
 it('unavailable learned lane rejects the entire valid comparison, retains all decisions',async()=>{
  const b=binding(config({lanes:[{laneId:'lane-1',gainSpec:{sourceId:'BL.GAIN.ML.1'},antiWindup:'CONDITIONAL'},{laneId:'lane-2',gainSpec:schedule,antiWindup:'CONDITIONAL'}]}));
  const p=get(await assemble('reject',b,get(runHash(b)),ctx,{yieldTask:fast}));
  expect(p.type).toBe('RESULT');expect(p.result.comparisonStatus).toBe('REJECTED');expect(p.result.reproductionHash).toBeNull();
  expect(p.result.lanes.map(l=>l.preflight.status)).toEqual(['REJECTED','ACCEPTED']);expect(p.result.lanes[0]?.preflight.mlReason).toBe('ARTIFACT_INVALID');
  expect(p.result.lanes.every(l=>l.trace===null&&l.terminalReason===null&&l.metrics.length===0&&l.executionStatus==='NOT_EXECUTED'&&l.analysisStatus==='NOT_APPLICABLE')).toBe(true);
 });
 it('manual unstable source is admitted without substituting gains; physical tilt does not stop the next lane',async()=>{
  const c=config({theta0Rad:25*Math.PI/180,capNm:2,comparisonFactor:'MANUAL_GAINS',lanes:[{laneId:'lane-1',gainSpec:manual(0),antiWindup:'CONDITIONAL'},{laneId:'lane-2',gainSpec:manual(.1),antiWindup:'CONDITIONAL'}]});
  const b=binding(c),d=get(runHash(b)),p=get(await assemble('tilt',b,d,ctx,{yieldTask:fast}));
  expect(p.result.comparisonStatus).toBe('COMPLETE');expect(p.result.lanes.map(l=>l.terminalReason)).toEqual(['TILT_LIMIT','TILT_LIMIT']);
  expect(p.result.lanes[0]?.stability?.discrete.status).toBe('UNSTABLE');expect(p.result.lanes[0]?.preflight.resolvedGain?.gains.kp).toBe(0);
  const t=p.result.lanes[0]?.trace;expect(t?.header.requestHash).toBe(d);expect(t?.header.reproductionHash).toBe(p.result.reproductionHash);
  if(!t)throw Error('missing tilt trace');expect(get(sampleAt(t,t.terminal.tS)).ended).toBe(true);
  expect(p.result.lanes.every(l=>l.metrics.filter(m=>m.windowId==='C').length===21)).toBe(true);
 },180000);
 it('four sequential lanes preserve the exact deterministic single-lane numeric trace',async()=>{
  const c=config({theta0Rad:25*Math.PI/180,capNm:2,comparisonFactor:'MANUAL_GAINS',lanes:[{laneId:'lane-1',gainSpec:manual(0),antiWindup:'CONDITIONAL'},{laneId:'lane-2',gainSpec:manual(.1),antiWindup:'CONDITIONAL'},{laneId:'lane-3',gainSpec:manual(.2),antiWindup:'CONDITIONAL'},{laneId:'lane-4',gainSpec:manual(.3),antiWindup:'CONDITIONAL'}]});
  const b=binding(c),all=get(await assemble('four',b,get(runHash(b)),ctx,{yieldTask:fast}));
  expect(all.result.comparisonStatus).toBe('COMPLETE');expect(all.result.lanes.length).toBe(4);
  const single=binding(config({theta0Rad:c.theta0Rad,capNm:c.capNm,lanes:[c.lanes[2]!].map(l=>({...l,laneId:'lane-1'}))}));
  const one=get(await assemble('one',single,get(runHash(single)),ctx,{yieldTask:fast}));
  const a=all.result.lanes[2]?.trace,z=one.result.lanes[0]?.trace;if(!a||!z)throw Error('missing comparison trace');
  for(const key of ['states','segments','commandNumbers','commandFlags'] as const)expect(a[key]).toEqual(z[key]);
  expect(a.terminal).toEqual(z.terminal);expect(a.counts).toEqual(z.counts);
 },180000);
 it('actual macrotask cancellation during preflight does not invent evidence',async()=>{
  const b=binding();let flag=false;setTimeout(()=>{flag=true;},0);
  const p=await assemble('cancel-preflight',b,get(runHash(b)),ctx,{cancelled:()=>flag});expect(p).toMatchObject({ok:false,code:'CANCELLED'});
 });
 it('actual queued cancellation retains accepted prefix and stops later lanes',async()=>{
  const b=binding(config({comparisonFactor:'MANUAL_GAINS',lanes:[{laneId:'lane-1',gainSpec:manual(0),antiWindup:'CONDITIONAL'},{laneId:'lane-2',gainSpec:manual(.1),antiWindup:'CONDITIONAL'}]}));
  let flag=false,queued=false;const progress:Progress[]=[];
  const p=get(await assemble('cancel',b,get(runHash(b)),ctx,{cancelled:()=>flag,yieldTask:macro,onProgress:x=>{progress.push(x);if(!queued&&x.phase==='SIMULATE'){queued=true;setTimeout(()=>{flag=true;},0);}}}));
  expect(queued).toBe(true);expect(p.type).toBe('CANCELLED');expect(p.result.comparisonStatus).toBe('INCOMPLETE');
  expect(p.result.lanes[0]?.terminalReason).toBe('CANCELLED');expect(p.result.lanes[0]?.trace).not.toBeNull();expect(p.result.lanes[1]?.executionStatus).toBe('NOT_EXECUTED');expect(p.result.lanes[1]?.trace).toBeNull();expect(p.result.analysisStatus).toBe('NOT_RUN');expect(progress.every(x=>x.completedLanes<=x.totalLanes)).toBe(true);
 },180000);
 it('equilibrium horizon completes with exact zero RMS',async()=>{
  const b=binding(),p=get(await assemble('equilibrium',b,get(runHash(b)),ctx,{yieldTask:fast}));const l=p.result.lanes[0]!;
  expect(p.type).toBe('RESULT');expect(l.terminalReason).toBe('HORIZON_REACHED');expect(l.analysisStatus).toBe('COMPLETE');expect(l.metrics.length).toBe(63);expect(l.metrics.find(m=>m.id==='rms_angle'&&m.windowId==='F')?.value).toBe(0);
 },180000);
 it('assembled cancellation during analysis retains physical completion and explicit unresolved rows',async()=>{
  const b=binding(config({disturbanceNm:.01}));let ticks=0,flag=false;
  const p=get(await assemble('cancel-analysis',b,get(runHash(b)),ctx,{cancelled:()=>flag,yieldTask:async()=>{if(++ticks===130){setTimeout(()=>{flag=true;},0);await macro();}}}));
  const l=p.result.lanes[0]!;expect(flag).toBe(true);expect(p.type).toBe('CANCELLED');expect(p.result.comparisonStatus).toBe('COMPLETE');
  expect(l.terminalReason).toBe('HORIZON_REACHED');expect(l.executionStatus).toBe('TERMINATED');expect(l.analysisStatus).toBe('INCOMPLETE');expect(p.result.analysisStatus).toBe('INCOMPLETE');
  expect(l.metrics.length).toBe(63);expect(l.metrics.some(m=>m.windowId==='O'&&m.status==='VALID')).toBe(true);expect(l.metrics.some(m=>m.windowId==='POST'&&m.status==='ANALYSIS_UNAVAILABLE'&&m.value===null)).toBe(true);
 },180000);
 it('interruption of later analysis preserves established rows and physical horizon',async()=>{
  const b=binding(config({disturbanceNm:.01})),p=get(await assemble('disturbed',b,get(runHash(b)),ctx,{yieldTask:fast})),l=p.result.lanes[0]!;
  expect(l.terminalReason).toBe('HORIZON_REACHED');if(!l.trace)throw Error('missing completed trace');let ticks=0,flag=false;const a=await analyzeTrace(l.trace,[l.trace],{cancelled:()=>flag,yieldTask:async()=>{if(++ticks===63)flag=true;}});
  expect(a.analysisStatus).toBe('INCOMPLETE');expect(a.metrics.length).toBeGreaterThan(0);expect(l.trace.terminal.reason).toBe('HORIZON_REACHED');
 },180000);
});
describe('Wave 7A staged worker protocol',()=>{
 it('validates exact run and preview fields and binds immutable config hash',()=>{
  const b=binding(),d=get(runHash(b)),e=envelope('START',b,d);expect(get(decodeInput(e)).type).toBe('START');
  expect(decodeInput({...e,payload:{...b,extra:true}}).ok).toBe(false);expect(decodeInput({...e,requestHash:other}).ok).toBe(false);
  expect(decodeInput(envelope('PREVIEW',{...b,draftRevision:2},d)).ok).toBe(true);expect(decodeInput(envelope('PREVIEW',{...b,draftRevision:-1},d)).ok).toBe(false);
  expect(decodeInput(envelope('START',b,d,'init')).ok).toBe(false);expect(decodeInput(envelope('DISPOSE',{},d,'init')).ok).toBe(true);
 });
 it('strict input envelope rejects accessors, extras, malformed generation, unknown kind and payloads',()=>{
  const e=envelope('CANCEL',{});let read=false;const bad={...e};Object.defineProperty(bad,'payload',{enumerable:true,get(){read=true;return {};}});
  expect(decodeInput(bad).ok).toBe(false);expect(read).toBe(false);
  for(const x of [{...e,workerGeneration:0},{...e,workerGeneration:1.1},{...e,workerGeneration:Number.MAX_SAFE_INTEGER+1},{...e,protocolVersion:'2.0.0'},{...e,extra:1},{...e,type:'UNKNOWN'},{...e,payload:{extra:0}}])expect(decodeInput(x).ok).toBe(false);
  expect(decodeInput(e).ok).toBe(true);expect(readCorrelation({}).ok).toBe(false);
 });
 it('derived operation hashes preserve lane order; untrusted source is not a typed admitted result',()=>{
  const d=get(evidenceOperationHash('SUBSET',h,['lane-1','lane-3']));expect(evidenceOperationHash('SUBSET',h,['lane-3','lane-1']).ok).toBe(false);
  expect(d).not.toBe(get(evidenceOperationHash('EXPORT',h,['lane-1','lane-3'])));expect(evidenceOperationHash('SUBSET',h,['lane-1','lane-1']).ok).toBe(false);
  expect(decodeInput(envelope('SUBSET',{evidenceIdentity:h,laneIds:['lane-1','lane-1'],source:{}},d)).ok).toBe(false);
  expect(decodeInput(envelope('SUBSET',{evidenceIdentity:h,laneIds:['lane-1','lane-3'],source:{}},other)).ok).toBe(false);
  const p=get(decodeInput(envelope('SUBSET',{evidenceIdentity:h,laneIds:['lane-1','lane-3'],source:{}},d)));expect(p.type).toBe('SUBSET'); // full source validation is a later ingress stage
 });
 it('exact import byte hash, operation digest and byte cap',()=>{
  const bytes=new ArrayBuffer(22),byteSha256=sha256(new Uint8Array(bytes)),d=get(importHash(byteSha256));
  expect(decodeInput(envelope('IMPORT',{bytes,byteSha256},d)).ok).toBe(true);
  new Uint8Array(bytes)[0]=1;expect(decodeInput(envelope('IMPORT',{bytes,byteSha256},d)).ok).toBe(false);
  expect(decodeInput(envelope('IMPORT',{bytes:new ArrayBuffer(21),byteSha256},d)).ok).toBe(false);
  expect(decodeInput(envelope('IMPORT',{bytes:new SharedArrayBuffer(22),byteSha256},d)).ok).toBe(false);
 });
 it('stale sender and stale correlation are discarded before any payload access',()=>{
  const e=envelope('RESULT',null),a={...get(readCorrelation(e)),type:'START' as const};let read=false;const foreign={...e,requestId:'old'};Object.defineProperty(foreign,'payload',{get(){read=true;throw Error('must not read');},enumerable:true});
  expect(correlateResponse(0,1,a,foreign).kind).toBe('STALE');expect(correlateResponse(1,1,a,foreign).kind).toBe('STALE');expect(read).toBe(false);
  expect(correlateResponse(1,1,a,{...e,requestHash:other,protocolVersion:'wrong'}).kind).toBe('STALE');
  expect(correlateResponse(1,1,a,{...e,protocolVersion:'wrong'}).kind).toBe('FAULT');expect(correlateResponse(1,1,a,e).kind).toBe('FAULT');expect(correlateResponse(1,1,a,{}).kind).toBe('FAULT');
  expect(correlateResponse(1,1,null,e).kind).toBe('STALE');
 });
 it('matching wrong operation family, malformed progress and non-start prefixes fault',()=>{
  const e=envelope('RESULT',{result:{}}),a={...get(readCorrelation(e)),type:'PREVIEW' as const};
  expect(correlateResponse(1,1,a,e).kind).toBe('FAULT');expect(correlateResponse(1,1,a,{...e,type:'CANCELLED',payload:{result:{}}}).kind).toBe('FAULT');
  const p={phase:'PREVIEW',laneId:null,acceptedSteps:0,completedLanes:0,totalLanes:2,fraction:null};
  expect(correlateResponse(1,1,a,{...e,type:'PROGRESS',payload:p}).kind).toBe('INGRESS');expect(correlateResponse(1,1,a,{...e,type:'PROGRESS',payload:{...p,fraction:1.1}}).kind).toBe('FAULT');
  expect(correlateResponse(1,1,a,{...e,type:'CANCELLED',payload:{result:null}}).kind).toBe('INGRESS');
 });
});

// Actual MessagePort task delivery and transfer detachment; browser Worker entry
// and device timing are qualified separately from this host/client fixture.
import {createEngineHost} from '../../src/workers/engine.worker.js';
import type {WorkerResourceObservation} from '../../src/workers/engine.worker.js';
import {OperationBuffers,BufferLimitError} from '../../src/runtime/traceStore.js';
import {WorkerClient} from '../../src/app/workerClient.js';
import type {WorkerHandle} from '../../src/app/workerClient.js';
import type {WorkerOutput,ExperimentResult} from '../../src/core/contracts.js';
import {traceBuffers} from '../../src/workers/protocol.js';
function portFixture(transform?:(v:WorkerOutput)=>WorkerOutput,alterInput?:(v:unknown)=>unknown){
 const detached:boolean[]=[],sent:WorkerOutput['type'][]=[],observations:WorkerResourceObservation[]=[];let count=0;
 const factory=()=>{
  count++;const {port1,port2}=new MessageChannel();
  const handle={onmessage:null,onerror:null,onmessageerror:null,postMessage:(v:unknown,t:Transferable[])=>port1.postMessage(v,t),terminate:()=>{host.dispose();port1.close();port2.close();}} as unknown as WorkerHandle;
  const host=createEngineHost({post:(v,t)=>{sent.push(v.type);port2.postMessage(transform?transform(v):v,t);detached.push(...t.map(b=>b.byteLength===0));},close:()=>port2.close(),fatal:()=>port2.close(),observeResources:r=>observations.push(r)},ctx,h);
  port2.onmessage=e=>host.receive(alterInput?alterInput(e.data):e.data);port1.onmessage=e=>handle.onmessage?.call(handle as Worker,e);return handle;
 };
 return {client:new WorkerClient(ctx,factory),detached,sent,observations,created:()=>count};
}
function resultOf(v:Result<WorkerOutput>):ExperimentResult{const r=get(v);if(r.type!=='RESULT'&&r.type!=='IMPORT_RESULT')throw Error('Expected result: '+JSON.stringify(r));return r.payload.result;}
const tiltConfig=()=>config({theta0Rad:25*Math.PI/180,capNm:2,comparisonFactor:'MANUAL_GAINS',lanes:[{laneId:'lane-1',gainSpec:manual(0),antiWindup:'CONDITIONAL'},{laneId:'lane-2',gainSpec:manual(.1),antiWindup:'CONDITIONAL'},{laneId:'lane-3',gainSpec:manual(.2),antiWindup:'CONDITIONAL'}]});
describe('Wave 7B asynchronous worker host and client',()=>{
 it('preview, sequential run, subset, ZIP round trip and transfer ownership',async()=>{
  const f=portFixture(),c=f.client;try{
   const b=binding(tiltConfig()),p=get(await c.preview(b,7));expect(p.type).toBe('PREVIEW_RESULT');expect(c.retainedCount).toBe(0);expect(c.resources.totalBoundBytes).toBe(0);
   const run=c.start(b);expect(c.resources.activeTraceReservationBytes).toBe(32*1024*1024);expect(c.resources.totalBoundBytes).toBeLessThanOrEqual(192*1024*1024);
   const r=resultOf(await run),buf=get(traceBuffers(r)),lengths=buf.map(x=>x.byteLength);expect(r.comparisonStatus).toBe('COMPLETE');expect(buf.length).toBe(12);expect(f.detached.every(Boolean)).toBe(true);expect(c.resources.traceBytes).toBe(lengths.reduce((n,b)=>n+b,0));expect(c.resources.activeTraceReservationBytes).toBe(0);
   const work=c.subset(r,['lane-1','lane-3']);expect(c.resources.activeTraceReservationBytes).toBe(c.resources.traceBytes);expect(c.resources.traceSets).toBe(2);const view=get(await work);if(view.type!=='SUBSET_RESULT')throw Error('Expected subset: '+JSON.stringify(view));expect(view.payload.view.laneIds).toEqual(['lane-1','lane-3']);expect(buf.map(x=>x.byteLength)).toEqual(lengths);
   const zip=get(await c.export(r,view.payload.view));if(zip.type!=='EXPORT_RESULT')throw Error('Expected export: '+JSON.stringify(zip));expect(zip.payload.bytes.byteLength).toBeGreaterThan(22);expect(c.resources.archiveBytes).toBe(zip.payload.bytes.byteLength);expect(c.resources.blobReservationBytes).toBe(zip.payload.bytes.byteLength);expect(buf.map(x=>x.byteLength)).toEqual(lengths);
   const copy=zip.payload.bytes.slice(0);expect((await c.start(b)).ok).toBe(false);c.release(zip.payload.bytes);
   const imported=resultOf(await c.import(copy));expect(copy.byteLength).toBe(0);expect(imported.reproductionHash).toBe(r.reproductionHash);expect(c.retainedCount).toBe(2);
   expect((await c.subset(r,['lane-1','lane-3'])).ok).toBe(false);expect(buf.map(x=>x.byteLength)).toEqual(lengths);expect(f.detached.every(Boolean)).toBe(true);
   c.release(imported);c.release(r);expect(c.retainedCount).toBe(0);expect(c.resources.totalBoundBytes).toBe(0);expect(f.created()).toBe(1);
   const startSample=f.observations.find(x=>x.operation==='START')!;expect(startSample.peak.trace).toBe(lengths.reduce((n,b)=>n+b,0));expect(startSample.peak.scratch).toBeGreaterThan(0);expect(startSample.phases.map(p=>p.phase)).toEqual(['PREFLIGHT','SIMULATE','SIMULATE','SIMULATE','ANALYZE','ANALYZE','ANALYZE']);expect(startSample.transferredBytes).toBe(startSample.peak.trace);expect(startSample.detached).toBe(true);expect(f.observations.every(x=>x.releasedBytes===0&&x.peak.total<=160*1024*1024)).toBe(true);expect(f.observations.find(x=>x.operation==='EXPORT')!.peak.io).toBeGreaterThan(0);expect(f.observations.find(x=>x.operation==='IMPORT')!.peak.io).toBeGreaterThan(0);console.log('Wave 9B-B worker allocation observations '+JSON.stringify(f.observations));
  }finally{c.dispose();}
 },180000);
 it('actual queued preview cancellation, one terminal, then retry',async()=>{
  const f=portFixture(),c=f.client;try{const b=binding(),p=c.preview(b,1);c.cancel();const v=get(await p);expect(v.type).toBe('CANCELLED');expect(f.sent.filter(t=>t==='CANCELLED').length).toBe(1);expect(get(await c.preview(b,2)).type).toBe('PREVIEW_RESULT');}finally{c.dispose();}
 },180000);
 it('malformed matching output faults while earlier retained evidence survives',async()=>{
  let corrupt=false;const f=portFixture(v=>{if(corrupt&&v.type==='PREVIEW_RESULT')return {...v,payload:{...v.payload,draftRevision:999}};return v;});const c=f.client;
  try{const b=binding(tiltConfig()),r=resultOf(await c.start(b)),lengths=get(traceBuffers(r)).map(x=>x.byteLength);corrupt=true;expect(await c.preview(b,1)).toMatchObject({ok:false,code:'ENGINE_FAULT'});expect(c.retainedCount).toBe(1);expect(get(traceBuffers(r)).map(x=>x.byteLength)).toEqual(lengths);corrupt=false;expect(get(await c.preview(b,2)).type).toBe('PREVIEW_RESULT');expect(f.created()).toBe(2);}finally{c.dispose();}
 },180000);
 it('worker revalidates incoming clone metrics and rejects tampered numeric evidence',async()=>{
  const f=portFixture(undefined,v=>{const m=v as {type:string;payload?:{source?:ExperimentResult}};if(m.type==='SUBSET'&&m.payload?.source){const rows=m.payload.source.lanes[0]!.metrics as unknown as {value:number|null;status:string}[];const r=rows.find(x=>x.status==='VALID');if(r)r.value=999;}return v;});const c=f.client;
  try{const r=resultOf(await c.start(binding(tiltConfig()))),before=r.lanes[0]!.metrics[0]!.value;const v=get(await c.subset(r,['lane-1','lane-3']));expect(v.type).toBe('FAULT');expect(r.lanes[0]!.metrics[0]!.value).toBe(before);expect(c.retainedCount).toBe(1);}finally{c.dispose();}
 },180000);
 it('aliased numeric backing rejected prior to clone or transfer',async()=>{
  const f=portFixture(),c=f.client;try{const r=resultOf(await c.start(binding(tiltConfig()))),t=r.lanes[0]!.trace!;expect(traceBuffers({...r,lanes:[{...r.lanes[0]!,trace:{...t,segments:t.states}}]}).ok).toBe(false);expect(traceBuffers({...r,lanes:[r.lanes[0],r.lanes[0]]}).ok).toBe(false);}finally{c.dispose();}
 },180000);
 it('foreground watchdog terminates a nonresponding worker with no invented result',async()=>{
  let terminated=0;const c=new WorkerClient(ctx,()=>({onmessage:null,onerror:null,onmessageerror:null,postMessage:()=>{},terminate:()=>{terminated++;}} as unknown as WorkerHandle));
  try{const p=c.start(binding());c.cancel();expect(await p).toMatchObject({ok:false,code:'ENGINE_FAULT'});expect(terminated).toBe(1);expect(c.retainedCount).toBe(0);}finally{c.dispose();}
 },10000);
});

it('Wave 9B-B backing-store ownership counts aliases once and rejects over-budget before allocation',()=>{const b=new OperationBuffers(),a=new Uint8Array(128);b.retain('io',a.buffer);b.retain('io',a.subarray(8).buffer);expect(b.current.io).toBe(128);expect(()=>b.retain('trace',a.buffer)).toThrow(BufferLimitError);expect(()=>b.check('io',96*1024*1024)).toThrow(BufferLimitError);b.release(a.buffer);expect(b.current.total).toBe(0);expect(b.peak.io).toBe(128);});

it('Wave 9B-D1 worker macrotask scheduling preserves cancellation and permits retry',async()=>{
 const f=portFixture(),c=f.client;try{let issued=false;const result=await c.start(binding(),{progress:p=>{if(!issued&&p.phase==='SIMULATE'){issued=true;c.cancel();}}});
 const terminal=get(result);expect(issued).toBe(true);expect(terminal.type).toBe('CANCELLED');if(terminal.type==='CANCELLED'&&terminal.payload.result)c.release(terminal.payload.result);
 expect(c.resources.totalBoundBytes).toBe(0);expect(get(await c.preview(binding(),9)).type).toBe('PREVIEW_RESULT');
 const observation=f.observations.find(x=>x.operation==='START')!;expect(observation.cancelToTerminalMs).not.toBeNull();expect(observation.detached).toBe(true);
 }finally{c.dispose();}
},180000);
