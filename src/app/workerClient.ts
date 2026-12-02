/** BL07 §11/§21: transport and evidence lease owner, no solver on rendering path. */
import type {MetricValue,LaneResult,ExperimentResult,ComparisonView,RunBinding,Result,WorkerOutput,WorkerInput,Progress,ErrorCode,LaneId} from '../core/contracts.js';
import {METRIC_REGISTRY} from '../core/contracts.js';
import {canonicalSha256,isSha256,createSha256Hasher} from '../core/sha256.js';
import {MODEL_JSON_LIMITS,EVIDENCE_JSON_LIMITS} from '../core/strictJson.js';
import {validateTraceCooperative} from '../runtime/traceStore.js';
import {decodeInput,correlateResponse,runHash,sourceIdentity,traceBuffers,evidenceOperationHash,importHash,ZIP_BYTE_LIMIT} from '../workers/protocol.js';
import type {Active,Operation} from '../workers/protocol.js';
export type WorkerHandle=Pick<Worker,'postMessage'|'terminate'|'onmessage'|'onerror'|'onmessageerror'>;
export type WorkerFactory=()=>WorkerHandle;
export type ClientBinding=Readonly<{engineBuildId:string;artifactManifestSha256:string}>;
export type ClientEvents=Readonly<{progress?:(p:Progress)=>void;preflight?:(p:Extract<WorkerOutput,{type:'PREFLIGHT'}>['payload'])=>void}>;
const fail=(code:ErrorCode,detail:string):Result<never>=>({ok:false,code,detail,field:null});
const good=<T>(value:T):Result<T>=>({ok:true,value});
const task=()=>new Promise<void>(r=>setTimeout(r,0));
/** A real macrotask, without repeated nested timer clamping. One channel per admission.
 * Port is closed in finally; no global listener, no numerical dependency on scheduling. */
async function withAdmissionTask<T>(work:(yieldTask:()=>Promise<void>)=>Promise<T>):Promise<T>{
 if(typeof MessageChannel!=='function')return work(task);
 const channel=new MessageChannel();let pending:(()=>void)|null=null;
 channel.port1.onmessage=()=>{const resolve=pending;pending=null;resolve?.();};
 try{return await work(()=>new Promise<void>(resolve=>{pending=resolve;channel.port2.postMessage(null);}));}
 finally{channel.port1.close();channel.port2.close();}
}
const createBrowserWorker:WorkerFactory=()=>new Worker(new URL('../workers/engine.worker.ts',import.meta.url),{type:'module'});
function require(v:unknown,detail:string):asserts v{if(!v)throw Error(detail);}
function take<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
function keys<T>(v:T,names:string):asserts v is T & Record<string,unknown>{
 require(v!==null&&typeof v==='object'&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null),'Expected plain metadata record');
 const expected=names.split(' '),actual=Reflect.ownKeys(v);require(actual.length===expected.length&&actual.every(k=>typeof k==='string'&&expected.includes(k)),'Unknown or missing metadata field');
 for(const k of actual){const d=Object.getOwnPropertyDescriptor(v,k);require(d&&'value' in d&&d.enumerable,'Non-data metadata field');}
}
const digest=(v:unknown)=>take(canonicalSha256(v,EVIDENCE_JSON_LIMITS));
const same=(a:unknown,b:unknown)=>digest(a)===digest(b);
const physical=(r:unknown)=>r==='HORIZON_REACHED'||r==='TILT_LIMIT';
const text=(v:unknown)=>typeof v==='string'&&v.length<=4096;
const nullable=(v:unknown)=>v===null||text(v);
const analysis=(v:unknown)=>['NOT_RUN','COMPLETE','INCOMPLETE','NOT_APPLICABLE'].includes(String(v));
function freeze<T>(v:T):T{if(v&&typeof v==='object'&&!ArrayBuffer.isView(v)&&!(v instanceof ArrayBuffer)){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}
function window(v:unknown,id:string):void{keys(v,'id startS endS durationS');require(v.id===id&&typeof v.startS==='number'&&typeof v.endS==='number'&&typeof v.durationS==='number'&&v.startS>=0&&v.endS<=8&&v.endS>=v.startS&&v.durationS===v.endS-v.startS,'Invalid metric window');}
function metric(v:unknown):void{keys(v,'id unit value status windowId window diagnostic');require(METRIC_REGISTRY.some(([id,unit])=>id===v.id&&unit===v.unit)&&['O','F','C','POST'].includes(String(v.windowId))&&['VALID','CENSORED','NOT_APPLICABLE','UNAVAILABLE','ANALYSIS_UNAVAILABLE'].includes(String(v.status))&&nullable(v.diagnostic),'Invalid metric');require(v.status==='VALID'?typeof v.value==='number'&&Number.isFinite(v.value)&&v.window!==null:v.value===null,'Invalid metric value');if(v.window!==null)window(v.window,String(v.windowId));}
function timing(v:unknown,id:string):void{if(v===null)return;keys(v,'status valueS windowId window diagnostic');const yes=id==='INITIAL'?'SETTLED':'RECOVERED',no=id==='INITIAL'?'NOT_SETTLED':'NOT_RECOVERED';require(v.windowId===id&&[yes,no,'CENSORED','NOT_APPLICABLE','UNAVAILABLE','ANALYSIS_UNAVAILABLE'].includes(String(v.status))&&nullable(v.diagnostic),'Invalid timing');if(v.window!==null)window(v.window,id);require(v.status===yes?typeof v.valueS==='number'&&Number.isFinite(v.valueS)&&v.valueS>=0&&v.window!==null&&v.valueS<=(v.window as {durationS:number}).durationS:v.valueS===null,'Invalid timing value');}
// Verify scientific disposition and exact intended windows without a second metric solver.
function validateMetricDisposition(l:LaneResult,r:ExperimentResult):void{
 const t=l.trace;if(!t||l.analysisStatus==='NOT_RUN')return;
 const end=t.terminal.tS,full=t.terminal.reason==='HORIZON_REACHED',tilt=t.terminal.reason==='TILT_LIMIT',d=r.config.disturbanceNm;
 const omitted=tilt?'CENSORED':'UNAVAILABLE',whole=r.lanes.every(x=>x.trace!==null&&physical(x.terminalReason)&&x.trace.terminal.tS>0);
 const commonEnd=whole&&r.lanes.length>=2?Math.min(...r.lanes.map(x=>x.trace!.terminal.tS)):null;
 const win=(id:string,startS:number,endS:number)=>({id,startS,endS,durationS:endS-startS});
 const expected=new Map<string,{window:unknown;status:string}>([['O',{window:win('O',0,end),status:'VALID'}],['F',{window:win('F',0,8),status:full?'VALID':omitted}],['POST',{window:d===0?null:win('POST',2.75,8),status:d===0?'NOT_APPLICABLE':full?'VALID':omitted}]]);
 if(r.lanes.length>=2)expected.set('C',{window:commonEnd===null?null:win('C',0,commonEnd),status:commonEnd===null?'UNAVAILABLE':'VALID'});
 for(const m of l.metrics){const e=expected.get(m.windowId);require(e&&same(m.window,e.window),'Metric window provenance mismatch');
  const zeroDuration=m.windowId==='O'&&end===0&&['rms_angle','rms_rate','band_time_fraction','peak_raw_torque','peak_applied_torque','torque_rms','clipped_fraction'].includes(m.id);
  require(e.status==='VALID'?(m.status==='VALID'||zeroDuration&&m.status==='UNAVAILABLE'||l.analysisStatus==='INCOMPLETE'&&m.status==='ANALYSIS_UNAVAILABLE'):m.status===e.status,'Metric disposition mismatch');
 }
 const initialEnd=d===0?8:2.5;
 for(const [v,id,expectedWindow,status] of [[l.initialSettling,'INITIAL',win('INITIAL',0,initialEnd),!physical(t.terminal.reason)?'UNAVAILABLE':end<initialEnd?'CENSORED':'ELIGIBLE'],[l.recovery,'POST',d===0?null:win('POST',2.75,8),d===0?'NOT_APPLICABLE':full?'ELIGIBLE':omitted]] as const){
  if(v===null){require(l.analysisStatus==='INCOMPLETE','Missing timing outcome');continue;}
  require(same(v.window,expectedWindow),'Timing window provenance mismatch');
  require(status==='ELIGIBLE'?(v.status===(id==='INITIAL'?'SETTLED':'RECOVERED')||v.status===(id==='INITIAL'?'NOT_SETTLED':'NOT_RECOVERED')||l.analysisStatus==='INCOMPLETE'&&v.status==='ANALYSIS_UNAVAILABLE'):v.status===status,'Timing disposition mismatch');
 }
}
function validatePreflight(p:unknown,config:RunBinding['config'],b:ClientBinding):void{
 keys(p,'preflightReports resolvedExperiment');require(Array.isArray(p.preflightReports)&&p.preflightReports.length===config.lanes.length,'Preflight population mismatch');
 const reports=p.preflightReports;
 for(const [i,r] of reports.entries()){keys(r,'laneId preflight');require(r.laneId===config.lanes[i]!.laneId,'Preflight lane order');keys(r.preflight,'status code detail mlReason predictedGains stability resolvedGain rawFeatures canonicalFeatures featureKey');require(['ACCEPTED','REJECTED'].includes(String(r.preflight.status))&&nullable(r.preflight.detail),'Invalid preflight disposition');require(r.preflight.status==='ACCEPTED'?r.preflight.code===null&&r.preflight.resolvedGain!==null&&r.preflight.stability!==null:r.preflight.resolvedGain===null&&r.preflight.code!==null,'Contradictory preflight');digest(r.preflight);}
 if(p.resolvedExperiment===null){require(reports.some(r=>r.preflight.status==='REJECTED'),'Missing resolved experiment');return;}
 const re=p.resolvedExperiment;keys(re,'config plantDefinition resolvedLanes artifactManifestSha256 engineBuildId');
 require(re.engineBuildId===b.engineBuildId&&re.artifactManifestSha256===b.artifactManifestSha256&&same(re.config,config)&&Array.isArray(re.resolvedLanes)&&re.resolvedLanes.length===reports.length,'Resolved build/config mismatch');
 for(const [i,l] of re.resolvedLanes.entries()){keys(l,'laneId gain stability antiWindup');const p=reports[i]!.preflight;require(p.status==='ACCEPTED'&&l.laneId===config.lanes[i]!.laneId&&l.antiWindup===config.lanes[i]!.antiWindup&&same(l.gain,p.resolvedGain)&&same(l.stability,p.stability),'Resolved preflight mismatch');}
 digest(re);
}
/** Worker has already performed owner metric evaluation (or imported-data replay).
 * Main checks exact identities, metadata, complete rows and TraceStore admission.
 * This is not an independent second metric solver or authenticity proof. */
async function admitResult(input:unknown,b:ClientBinding,expected:Active|null,run:RunBinding|null,preflight:unknown,yieldTask:()=>Promise<void>,isCurrent:()=>boolean,observeSlice:(ms:number)=>void):Promise<ExperimentResult>{
 take(traceBuffers(input));keys(input,'requestId requestHash reproductionHash config resolvedExperiment lanes comparisonStatus diagnostics engineBuildId analysisStatus analysisDiagnostic');
 const r=input as unknown as ExperimentResult;
 require(take(sourceIdentity(r))&&r.engineBuildId===b.engineBuildId&&(!expected||r.requestId===expected.requestId&&r.requestHash===expected.requestHash),'Result identity mismatch');
 const binding={config:r.config,...b};require(take(runHash(binding))===r.requestHash&&(!run||same(run,binding)),'Result request mismatch');
 take(decodeInput({protocolVersion:'1.0.0',workerGeneration:1,requestId:r.requestId,requestHash:r.requestHash,type:'START',payload:binding}));
 require(Array.isArray(r.lanes)&&r.lanes.length===r.config.lanes.length&&Array.isArray(r.diagnostics)&&r.diagnostics.length<=128&&r.diagnostics.every(text)&&analysis(r.analysisStatus)&&nullable(r.analysisDiagnostic),'Invalid result metadata');
 const p={preflightReports:r.lanes.map(l=>({laneId:l.laneId,preflight:l.preflight})),resolvedExperiment:r.resolvedExperiment};validatePreflight(p,r.config,b);
 require(preflight===null||same(p,preflight),'Result contradicts committed preflight');
 require(r.reproductionHash===(r.resolvedExperiment?take(canonicalSha256(r.resolvedExperiment,MODEL_JSON_LIMITS)):null),'Reproduction hash mismatch');
 for(const [i,l] of r.lanes.entries()){
  keys(l as unknown,'laneId preflight executionStatus terminalReason executionDiagnostic trace stability metrics initialSettling recovery analysisStatus analysisDiagnostic');
  require(l.laneId===r.config.lanes[i]!.laneId&&same(l.stability,l.preflight.stability)&&['NOT_EXECUTED','TERMINATED','INCOMPLETE'].includes(l.executionStatus)&&analysis(l.analysisStatus)&&nullable(l.executionDiagnostic)&&nullable(l.analysisDiagnostic)&&Array.isArray(l.metrics)&&l.metrics.length<=84,'Lane metadata mismatch');
  const t=l.trace;
  if(t){keys(t as unknown,'header counts states segments commandNumbers commandFlags markers terminal eventDiagnostics');require(l.preflight.status==='ACCEPTED'&&l.executionStatus!=='NOT_EXECUTED'&&(l.executionStatus==='TERMINATED')===physical(l.terminalReason)&&l.terminalReason===t.terminal.reason&&l.analysisStatus!=='NOT_APPLICABLE','Trace disposition mismatch');
   require(t.header.requestId===r.requestId&&t.header.requestHash===r.requestHash&&t.header.reproductionHash===r.reproductionHash&&t.header.laneId===l.laneId&&t.header.runId===r.requestId+':'+l.laneId&&same(t.header.resolvedExperiment,r.resolvedExperiment),'Trace provenance mismatch');
   const {states,segments,commandNumbers,commandFlags,...metadata}=t;void states;void segments;void commandNumbers;void commandFlags;digest(metadata);
   await yieldTask();require(isCurrent(),'Result admission abandoned');take(await validateTraceCooperative(t,yieldTask,isCurrent,observeSlice));
  }else require(l.executionStatus==='NOT_EXECUTED'&&l.terminalReason===null&&l.analysisStatus==='NOT_APPLICABLE'||l.executionStatus==='INCOMPLETE'&&l.terminalReason==='ENGINE_FAULT'&&l.analysisStatus==='NOT_RUN','Absent trace disposition');
  for(const m of l.metrics)metric(m);timing(l.initialSettling,'INITIAL');timing(l.recovery,'POST');
  require(new Set(l.metrics.map((m:MetricValue)=>m.windowId+':'+m.id)).size===l.metrics.length,'Duplicate metric rows');
  if(!t||l.analysisStatus==='NOT_RUN')require(l.metrics.length===0&&l.initialSettling===null&&l.recovery===null,'Unexecuted metrics');
  validateMetricDisposition(l,r);
  if(l.analysisStatus==='COMPLETE'){
   const windows=r.lanes.length===1?['O','F','POST']:['O','F','C','POST'];
   require(l.metrics.length===windows.length*21&&windows.every((w,i)=>METRIC_REGISTRY.every(([id,unit],j)=>{const m=l.metrics[i*21+j];return m?.id===id&&m.unit===unit&&m.windowId===w&&m.status!=='ANALYSIS_UNAVAILABLE';}))&&l.initialSettling!==null&&l.recovery!==null&&l.initialSettling.status!=='ANALYSIS_UNAVAILABLE'&&l.recovery.status!=='ANALYSIS_UNAVAILABLE','Incomplete metric registry');
  }
 }
 require(r.comparisonStatus===(r.resolvedExperiment===null?'REJECTED':r.lanes.every(l=>l.executionStatus==='TERMINATED')?'COMPLETE':'INCOMPLETE'),'Comparison status mismatch');
 require(r.resolvedExperiment===null?r.analysisStatus==='NOT_APPLICABLE'&&r.lanes.every(l=>l.trace===null&&l.executionStatus==='NOT_EXECUTED'):r.analysisStatus!=='NOT_APPLICABLE'&&(r.analysisStatus!=='COMPLETE'||r.lanes.every(l=>l.analysisStatus==='COMPLETE'||l.analysisStatus==='NOT_APPLICABLE'))&&(r.analysisStatus!=='NOT_RUN'||r.lanes.every(l=>l.analysisStatus==='NOT_RUN'||l.analysisStatus==='NOT_APPLICABLE')),'Analysis status mismatch');
 return freeze(r);
}
function admitView(value:unknown,r:ExperimentResult,ids:readonly LaneId[]):ComparisonView{
 keys(value,'subsetId reproductionHash laneIds commonWindow metricsByLane analysisStatus analysisDiagnostic');const v=value as unknown as ComparisonView;
 require(r.reproductionHash!==null&&ids.length>=2&&ids.length<r.lanes.length&&same(v.laneIds,ids)&&v.reproductionHash===r.reproductionHash&&v.subsetId===take(canonicalSha256({reproductionHash:r.reproductionHash,laneIds:ids},MODEL_JSON_LIMITS)),'Subset identity mismatch');
 const chosen=ids.map(id=>r.lanes.find(l=>l.laneId===id));require(chosen.every(l=>l?.trace&&l.executionStatus==='TERMINATED'&&l.trace.terminal.tS>0),'Subset requires physical evidence');
 const end=Math.min(...chosen.map(l=>l!.trace!.terminal.tS));require(same(v.commonWindow,{id:'C',startS:0,endS:end,durationS:end})&&Array.isArray(v.metricsByLane)&&v.metricsByLane.length===ids.length&&['COMPLETE','INCOMPLETE'].includes(v.analysisStatus)&&nullable(v.analysisDiagnostic),'Subset window/status mismatch');
 for(const [i,l] of v.metricsByLane.entries()){keys(l,'laneId metrics');require(l.laneId===ids[i]&&Array.isArray(l.metrics)&&l.metrics.length===21,'Subset registry mismatch');for(const [j,m] of l.metrics.entries()){metric(m);require(m.id===METRIC_REGISTRY[j]![0]&&m.windowId==='C'&&same(m.window,v.commonWindow)&&(v.analysisStatus!=='COMPLETE'||m.status==='VALID'),'Subset metric mismatch');}}
 return freeze(v);
}
export type StartObservation=Readonly<{requestToTerminalMs:number|null;terminalAdmissionMs:number|null;traceValidationCpuMs:number;maxValidationSliceMs:number;validationSlices:number;outcome:string}>;
type Pending={startedAt:number;terminalAt:number|null;validationMs:number;maxSliceMs:number;slices:number;id:Active;resolve:(v:Result<WorkerOutput>)=>void;events:ClientEvents;binding:RunBinding|null;revision:number|null;source:ExperimentResult|null;ids:readonly LaneId[];preflight:unknown;receiving:boolean;cancelled:boolean;remaining:number;visibleSince:number|null;timer:ReturnType<typeof setTimeout>|null};
/** BL07 §11.3: exact retained backing bytes, separately identified upper-bound reservations.
 * Worker-internal scratch and IO reservations are not measurements of heap or actual allocations.
 */
const MIB=1024*1024;
export type ResourceUsage=Readonly<{traceBytes:number;archiveBytes:number;blobReservationBytes:number;activeTraceReservationBytes:number;scratchReservationBytes:number;ioReservationBytes:number;totalBoundBytes:number;traceSets:number}>;
function backingBytes(results:Iterable<ExperimentResult>):number{
 const seen=new Set<ArrayBuffer>();let n=0;
 for(const result of results)for(const b of take(traceBuffers(result))){require(!seen.has(b),'Cross-result trace backing alias');seen.add(b);n+=b.byteLength;}
 return n;
}
function resourceUsage(held:Iterable<ExperimentResult>,archives:Iterable<ArrayBuffer>,type:Operation|null,source:ExperimentResult|null):ResourceUsage{
 const retained=[...held],traceBytes=backingBytes(retained),archiveBytes=[...archives].reduce((n,b)=>n+b.byteLength,0);
 const activeTraceReservationBytes=type==='START'||type==='IMPORT'?32*MIB:source?backingBytes([source]):0;
 const scratchReservationBytes=type&&type!=='PREVIEW'?32*MIB:0;
 const ioReservationBytes=type==='IMPORT'||type==='EXPORT'?96*MIB:0;
 // Blob is a potentially separate browser-owned copy of the generated bytes.
 const blobReservationBytes=archiveBytes;
 const totalBoundBytes=traceBytes+archiveBytes+blobReservationBytes+activeTraceReservationBytes+scratchReservationBytes+ioReservationBytes;
 return Object.freeze({traceBytes,archiveBytes,blobReservationBytes,activeTraceReservationBytes,scratchReservationBytes,ioReservationBytes,totalBoundBytes,traceSets:retained.length+(activeTraceReservationBytes>0?1:0)});
}
/** Session explicitly releases a retained result/ZIP; no automatic evidence eviction. */
export class WorkerClient{
 private worker:WorkerHandle|null=null;private generation=0;private sequence=0;private active:Pending|null=null;private disposed=false;private hashing=false;private hashCancelled=false;
 private lastStart:StartObservation|null=null;
 private readonly held=new Set<ExperimentResult>();private readonly archives=new Set<ArrayBuffer>();
 constructor(private readonly build:ClientBinding,private readonly factory:WorkerFactory=createBrowserWorker){require(isSha256(build.engineBuildId)&&isSha256(build.artifactManifestSha256),'Invalid expected build');this.build=Object.freeze({engineBuildId:build.engineBuildId,artifactManifestSha256:build.artifactManifestSha256});}
 get busy(){return this.active!==null||this.hashing;}
 get retainedCount(){return this.held.size;}
 get startObservation(){return this.lastStart;}
 get resources():ResourceUsage{return resourceUsage(this.held,this.archives,this.active?.id.type??(this.hashing?'IMPORT':null),this.active?.source??null);}
 retainGeneratedSummary(bytes:ArrayBuffer){require(bytes.byteLength>0&&bytes.byteLength<=ZIP_BYTE_LIMIT&&!this.busy&&this.archives.size===0,'Summary archive reservation unavailable');this.archives.add(bytes);}
 release(value:ExperimentResult|ArrayBuffer){if(value instanceof ArrayBuffer)this.archives.delete(value);else this.held.delete(value);}
 private clear(p:Pending){if(p.timer!==null)clearTimeout(p.timer);p.timer=null;globalThis.document?.removeEventListener('visibilitychange',this.visibility);}
 private drop(){const w=this.worker;this.worker=null;if(w){w.onmessage=null;w.onerror=null;w.onmessageerror=null;w.terminate();}}
 private finish(p:Pending,r:Result<WorkerOutput>){if(this.active!==p)return;this.clear(p);if(p.id.type==='START'){const now=performance.now();this.lastStart=Object.freeze({requestToTerminalMs:p.terminalAt===null?null:p.terminalAt-p.startedAt,terminalAdmissionMs:p.terminalAt===null?null:now-p.terminalAt,traceValidationCpuMs:p.validationMs,maxValidationSliceMs:p.maxSliceMs,validationSlices:p.slices,outcome:r.ok?r.value.type:r.code});}this.active=null;p.resolve(r);}
 private fault(p:Pending,detail:string){if(this.active!==p)return;this.drop();this.finish(p,fail('ENGINE_FAULT',detail));}
 private connect(){if(this.worker)return this.worker;require(this.generation<Number.MAX_SAFE_INTEGER,'Worker generation exhausted');const w=this.factory(),g=++this.generation;this.worker=w;
  w.onmessage=e=>{if(this.worker!==w)return;void this.receive(g,e.data);};w.onerror=e=>{e.preventDefault();if(this.worker===w){const p=this.active;if(p)this.fault(p,'Dedicated worker error');else this.drop();}};w.onmessageerror=()=>{if(this.worker===w){const p=this.active;if(p)this.fault(p,'Worker message error');else this.drop();}};return w;
 }
 private async receive(g:number,value:unknown){const p=this.active,d=correlateResponse(g,this.generation,p?.id??null,value);if(d.kind==='STALE')return;if(!p){if(d.kind==='FAULT')this.drop();return;}if(d.kind==='FAULT'){this.fault(p,d.detail);return;}if(p.receiving)return;
  try{
   const e=d.envelope;if(e.type==='PROGRESS'){try{p.events.progress?.(e.payload as unknown as Progress);}catch{/* observer only */}return;}
   if(e.type==='PREFLIGHT'){require(p.binding&&p.preflight===null,'Duplicate preflight');validatePreflight(e.payload,p.binding.config,this.build);p.preflight=freeze(e.payload);try{p.events.preflight?.(p.preflight as Extract<WorkerOutput,{type:'PREFLIGHT'}>['payload']);}catch{/* observer only */}return;}
   p.receiving=true;p.terminalAt=performance.now();this.clear(p);let message=e as unknown as WorkerOutput;
   if(message.type==='PREVIEW_RESULT'){require(p.binding&&message.payload.draftRevision===p.revision,'Preview revision mismatch');const {draftRevision,...rest}=message.payload;void draftRevision;validatePreflight(rest,p.binding.config,this.build);}
   else if(message.type==='RESULT'||message.type==='CANCELLED'||message.type==='FAULT'||message.type==='IMPORT_RESULT'){
    const r=message.payload.result;if(r!==null){const admitted=await withAdmissionTask(yieldTask=>admitResult(r,this.build,p.id.type==='START'?p.id:null,p.binding,p.preflight,yieldTask,()=>this.active===p&&!this.disposed,ms=>{p.validationMs+=ms;p.maxSliceMs=Math.max(p.maxSliceMs,ms);p.slices++;}));
     if(this.active!==p)return;require(this.held.size<2,'No trace slot for terminal result');require(backingBytes([...this.held,admitted])<=64*MIB,'Retained trace budget exceeded');if(message.type==='IMPORT_RESULT'&&message.payload.subset)admitView(message.payload.subset,admitted,message.payload.subset.laneIds);
     this.held.add(admitted);message=freeze({...message,payload:{...message.payload,result:admitted}}) as WorkerOutput;
    }
   }else if(message.type==='SUBSET_RESULT'){require(p.source&&message.payload.evidenceIdentity===take(sourceIdentity(p.source)),'Subset source identity mismatch');admitView(message.payload.view,p.source,p.ids);}
   else if(message.type==='EXPORT_RESULT'){require(p.source&&message.payload.evidenceIdentity===take(sourceIdentity(p.source)),'Export source identity mismatch');const hash=await byteHash(message.payload.bytes);if(this.active!==p)return;require(hash===message.payload.sha256,'Export byte digest mismatch');this.archives.add(message.payload.bytes);}
   if(message.type==='FAULT')this.drop();
   this.finish(p,good(freeze(message)));
  }catch(e){this.fault(p,e instanceof Error?e.message:'Response admission failed');}
 }
 private launch(type:Operation,payload:unknown,requestHash:string,events:ClientEvents={},binding:RunBinding|null=null,revision:number|null=null,source:ExperimentResult|null=null,ids:readonly LaneId[]=[],transfer:ArrayBuffer[]=[]):Promise<Result<WorkerOutput>>{
  if(this.disposed||this.busy)return Promise.resolve(fail('INVALID_CONFIGURATION','Worker client unavailable or busy'));
  if(this.held.size>=2||this.archives.size>0)return Promise.resolve(fail('RESOURCE_LIMIT','Release retained evidence or archive explicitly before another operation'));
  // Check actual retained backing bytes and operation-specific upper bounds before postMessage clones.
  const budget=resourceUsage(this.held,this.archives,type,source);
  if(budget.traceSets>2||budget.traceBytes+budget.activeTraceReservationBytes>64*MIB||budget.archiveBytes+budget.blobReservationBytes+budget.ioReservationBytes>96*MIB||budget.totalBoundBytes>192*MIB)
   return Promise.resolve(fail('RESOURCE_LIMIT','Operation would exceed reserved buffer budget'));
  try{const w=this.connect();require(this.sequence<Number.MAX_SAFE_INTEGER,'Request counter exhausted');const id:Active={workerGeneration:this.generation,requestId:'op-'+(++this.sequence),requestHash,type};
   const e={...id,protocolVersion:'1.0.0',payload};if(type!=='IMPORT')take(decodeInput(e)); // Worker verifies actual transferred bytes; no synchronous main-thread rehash.
   return new Promise(resolve=>{const p:Pending={startedAt:performance.now(),terminalAt:null,validationMs:0,maxSliceMs:0,slices:0,id,resolve,events,binding,revision,source,ids,preflight:null,receiving:false,cancelled:false,remaining:2000,visibleSince:null,timer:null};this.active=p;try{w.postMessage(e,transfer);}catch(error){this.fault(p,String(error));}});
  }catch(e){return Promise.resolve(fail('ENGINE_FAULT',e instanceof Error?e.message:'Worker creation failed'));}
 }
 start(binding:RunBinding,events:ClientEvents={}){return this.run('START',binding,null,events);}
 preview(binding:RunBinding,revision:number,events:ClientEvents={}){return this.run('PREVIEW',binding,revision,events);}
 private run(type:'START'|'PREVIEW',binding:RunBinding,revision:number|null,events:ClientEvents){try{const b=freeze(structuredClone(binding));require(b.engineBuildId===this.build.engineBuildId&&b.artifactManifestSha256===this.build.artifactManifestSha256,'Request build mismatch');return this.launch(type,type==='START'?b:{...b,draftRevision:revision},take(runHash(b)),events,b,revision);}catch(e){return Promise.resolve(fail('INVALID_CONFIGURATION',String(e)));}}
 subset(source:ExperimentResult,laneIds:readonly LaneId[],events:ClientEvents={}){try{require(this.held.has(source),'Source is not retained');take(traceBuffers(source));const ids=Object.freeze([...laneIds]),evidenceIdentity=take(sourceIdentity(source));return this.launch('SUBSET',{source,laneIds:ids,evidenceIdentity},take(evidenceOperationHash('SUBSET',evidenceIdentity,ids)),events,null,null,source,ids);}catch(e){return Promise.resolve(fail('INVALID_EVIDENCE',String(e)));}}
 export(source:ExperimentResult,subset:ComparisonView|null=null,events:ClientEvents={}){try{require(this.held.has(source),'Source is not retained');take(traceBuffers(source));const v=subset?admitView(subset,source,subset.laneIds):null,ids=v?.laneIds??source.lanes.map(l=>l.laneId),evidenceIdentity=take(sourceIdentity(source));return this.launch('EXPORT',{source,subset:v,evidenceIdentity},take(evidenceOperationHash('EXPORT',evidenceIdentity,ids)),events,null,null,source,ids);}catch(e){return Promise.resolve(fail('INVALID_EVIDENCE',String(e)));}}
 async import(bytes:ArrayBuffer,events:ClientEvents={}):Promise<Result<WorkerOutput>>{
  if(this.disposed||this.busy)return fail('INVALID_CONFIGURATION','Worker client unavailable or busy');if(this.held.size>=2||this.archives.size>0)return fail('RESOURCE_LIMIT','No reserved evidence slot');
  if(!(bytes instanceof ArrayBuffer)||bytes.byteLength<22||bytes.byteLength>ZIP_BYTE_LIMIT)return fail('INVALID_EVIDENCE','Invalid ZIP byte bound');
  this.hashing=true;this.hashCancelled=false;let byteSha256:string;try{byteSha256=await byteHash(bytes,()=>this.disposed||this.hashCancelled);}catch(e){return this.disposed||this.hashCancelled?fail('CANCELLED','Import cancelled before transfer'):fail('ENGINE_FAULT',String(e));}finally{this.hashing=false;}
  if(this.disposed||this.hashCancelled)return fail('CANCELLED','Import cancelled before transfer');
  return this.launch('IMPORT',{bytes,byteSha256},take(importHash(byteSha256)),events,null,null,null,[],[bytes]);
 }
 private visibility=()=>{const p=this.active;if(!p||!p.cancelled||p.receiving)return;if(p.timer!==null)clearTimeout(p.timer);p.timer=null;
  const now=performance.now();if(p.visibleSince!==null)p.remaining-=now-p.visibleSince;p.visibleSince=null;
  if(p.remaining<=0){this.fault(p,'Cancellation watchdog expired; no accepted prefix returned');return;}
  if(!globalThis.document||globalThis.document.visibilityState==='visible'){p.visibleSince=now;p.timer=setTimeout(this.visibility,p.remaining);}
 };
 cancel(){if(this.hashing){this.hashCancelled=true;return;}const p=this.active;if(!p||p.cancelled||p.receiving)return;p.cancelled=true;try{const e:WorkerInput={...p.id,type:'CANCEL',protocolVersion:'1.0.0',payload:{}};this.worker?.postMessage(e);globalThis.document?.addEventListener('visibilitychange',this.visibility);this.visibility();}catch(e){this.fault(p,String(e));}}
 dispose(){if(this.disposed)return;this.disposed=true;this.hashCancelled=true;const p=this.active;if(p)this.finish(p,fail('CANCELLED','Worker disposed'));this.drop();this.held.clear();this.archives.clear();}
}
async function byteHash(bytes:ArrayBuffer,cancelled:()=>boolean=()=>false):Promise<string>{
 const subtle=globalThis.crypto?.subtle;
 if(subtle){const d=await subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(d),b=>b.toString(16).padStart(2,'0')).join('');}
 // file: environments need not expose SubtleCrypto. No full-buffer copy.
 const h=createSha256Hasher(),view=new Uint8Array(bytes),chunk=256*1024;
 for(let i=0;i<view.length;i+=chunk){if(cancelled())throw Error('Digest cancelled');h.update(view.subarray(i,Math.min(view.length,i+chunk)));await new Promise<void>(resolve=>setTimeout(resolve,0));}
 if(cancelled())throw Error('Digest cancelled');
 return h.digest();
}
