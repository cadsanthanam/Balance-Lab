/** BL07 R006/R008/R010/R011: atomic preflight and independent execution/analysis axes. */
import type {ExperimentConfig,ExperimentResult,LanePreflight,LaneResult,PreflightReport,ResolvedExperiment,ResolvedLane,RunHeader,RunBinding,Progress,Result,ErrorCode,TimingOutcome,TraceStore} from '../core/contracts.js';
import {METRIC_REGISTRY} from '../core/contracts.js';
import {canonicalSha256,isSha256} from '../core/sha256.js';
import {MODEL_JSON_LIMITS} from '../core/strictJson.js';
import {validateExperimentConfig} from './config.js';
import {createPlant} from '../physics/plant.js';
import {resolveClassicalGain} from '../control/classicalGainResolver.js';
import {analyzeStability} from '../control/stability.js';
import {isValidatedFixedDesign} from '../control/fixedDesign.js';
import type {ValidatedFixedDesign} from '../control/fixedDesign.js';
import {resolveLearnedGain} from '../ai/gainResolver.js';
import type {ArtifactResult,ValidatedModel} from '../ai/artifact.js';
import {validateComparisonFairness} from '../analysis/comparison.js';
import {runLane} from '../runtime/runLane.js';
import {analyzeTrace} from '../analysis/metrics.js';
import type {LaneAnalysis,AnalysisHooks} from '../analysis/metrics.js';
import {numericWindows,timingEligibility} from '../analysis/windows.js';
export type AssemblyContext=Readonly<{engineBuildId:string;artifactManifestSha256:string;fixed:ValidatedFixedDesign|null;model:ArtifactResult<ValidatedModel>|null}>;
export type Prepared=Readonly<{config:ExperimentConfig;requestHash:string;reproductionHash:string|null;preflightReports:readonly LanePreflight[];resolvedExperiment:ResolvedExperiment|null}>;
import type {OperationBuffers} from '../runtime/traceStore.js';
export type PhaseObservation=Readonly<{phase:'PREFLIGHT'|'SIMULATE'|'ANALYZE';laneId:string|null;elapsedMs:number}>;
export type AssemblyHooks=AnalysisHooks & Readonly<{observePhase?:(sample:PhaseObservation)=>void;finalizeYieldTask?:()=>Promise<void>;buffers?:OperationBuffers;onPreflight?:(p:Prepared)=>void;onProgress?:(p:Progress)=>void}>;
export type AssemblyOutcome=Readonly<{type:'RESULT'|'CANCELLED'|'FAULT';result:ExperimentResult;code:ErrorCode|null}>;
const ok=<T>(value:T):Result<T>=>({ok:true,value});
const err=(code:ErrorCode,detail:string,field:string|null=null):Result<never>=>({ok:false,code,detail,field});
const task=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
const hash=(v:unknown)=>canonicalSha256(v,MODEL_JSON_LIMITS);
const cancelled=()=>err('CANCELLED','Cancellation observed before preflight commit');
const blank=Object.freeze({mlReason:null,predictedGains:null,stability:null,resolvedGain:null,rawFeatures:null,canonicalFeatures:null,featureKey:null});
const rejected=(code:ErrorCode,detail:string):PreflightReport=>Object.freeze({...blank,status:'REJECTED',code,detail});
function freeze<T>(v:T):T{if(v!==null&&typeof v==='object'&&!ArrayBuffer.isView(v)&&!Object.isFrozen(v)){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}
/** Context is supplied by the owning build, never by an untrusted request. */
export async function preflight(binding:RunBinding,expectedHash:string,ctx:AssemblyContext,h:AnalysisHooks={}):Promise<Result<Prepared>>{
 try{
  if(h.cancelled?.())return cancelled();
  if(!isSha256(ctx.engineBuildId)||!isSha256(ctx.artifactManifestSha256)||binding.engineBuildId!==ctx.engineBuildId||binding.artifactManifestSha256!==ctx.artifactManifestSha256||ctx.fixed!==null&&!isValidatedFixedDesign(ctx.fixed))return err('INCOMPATIBLE_ARTIFACT','Run does not match trusted build binding');
  const v=validateExperimentConfig(binding.config);if(!v.ok)return v;
  const config=v.value,base={config,engineBuildId:ctx.engineBuildId,artifactManifestSha256:ctx.artifactManifestSha256},digest=hash(base);if(!digest.ok)return digest;
  if(digest.value!==expectedHash)return err('INVALID_CONFIGURATION','Request hash mismatch');
  const p=createPlant(config.plant);if(!p.ok)return p;
  const reports:LanePreflight[]=[],resolved:ResolvedLane[]=[];
  for(const l of config.lanes){
   await(h.yieldTask??task)();if(h.cancelled?.())return cancelled();
   let report:PreflightReport;
   if(l.gainSpec.sourceId==='BL.GAIN.ML.1')report=resolveLearnedGain(l.gainSpec.sourceId,p.value,config.tsUs,ctx.model);
   else{
    const g=resolveClassicalGain(l.gainSpec,p.value,config.tsUs,ctx.fixed);
    if(!g.ok)report=rejected(g.code,g.detail);
    else{const s=analyzeStability(p.value,g.value.gains,config.tsUs);
     if(!s.ok)report=rejected(s.code,s.detail);
     else report=Object.freeze({...blank,status:'ACCEPTED',code:null,detail:s.value.diagnostic,stability:s.value,resolvedGain:g.value});
    }
   }
   reports.push(Object.freeze({laneId:l.laneId,preflight:report}));
   if(report.status==='ACCEPTED'&&report.resolvedGain&&report.stability)resolved.push(Object.freeze({laneId:l.laneId,gain:report.resolvedGain,stability:report.stability,antiWindup:l.antiWindup}));
  }
  await(h.yieldTask??task)();if(h.cancelled?.())return cancelled();
  const re=resolved.length===config.lanes.length?freeze({...base,plantDefinition:p.value,resolvedLanes:Object.freeze(resolved)}):null;
  let reproductionHash:string|null=null;
  if(re){const f=validateComparisonFairness(config,re);if(!f.ok)return f;const r=hash(re);if(!r.ok)return r;reproductionHash=r.value;}
  return ok(Object.freeze({config,requestHash:digest.value,reproductionHash,preflightReports:Object.freeze(reports),resolvedExperiment:re}));
 }catch{return err('ENGINE_FAULT','Unexpected preflight failure');}
}
const emptyAnalysis=(status:'NOT_RUN'|'NOT_APPLICABLE'):LaneAnalysis=>Object.freeze({analysisStatus:status,analysisDiagnostic:null,metrics:Object.freeze([]),initialSettling:null,recovery:null});
function incompleteAnalysis(trace:TraceStore,selected:readonly (TraceStore|null)[],a:LaneAnalysis):LaneAnalysis{
 const diagnostic=a.analysisDiagnostic??'Analysis interrupted before all required values were established';
 const metrics=numericWindows(trace,selected).flatMap(w=>METRIC_REGISTRY.map(([id,unit])=>a.metrics.find(m=>m.id===id&&m.windowId===w.windowId)??Object.freeze({id,unit,windowId:w.windowId,window:w.window,value:null,status:w.status==='VALID'?'ANALYSIS_UNAVAILABLE' as const:w.status,diagnostic:w.diagnostic??diagnostic})));
 const e=timingEligibility(trace);
 const timing=(id:'INITIAL'|'POST'):TimingOutcome=>{const w=id==='INITIAL'?e.initial:e.recovery;return Object.freeze({status:w.status==='ELIGIBLE'?'ANALYSIS_UNAVAILABLE':w.status,valueS:null,windowId:id,window:w.window,diagnostic:w.diagnostic??diagnostic});};
 return Object.freeze({analysisStatus:'INCOMPLETE',analysisDiagnostic:diagnostic,metrics:Object.freeze(metrics),initialSettling:a.initialSettling??timing('INITIAL'),recovery:a.recovery??timing('POST')});
}
/** Preserve actual prefixes; all physical lanes finish before comparison metrics. */
export async function assemble(requestId:string,binding:RunBinding,expectedHash:string,ctx:AssemblyContext,h:AssemblyHooks={}):Promise<Result<AssemblyOutcome>>{
 if(typeof requestId!=='string'||requestId.length<1||requestId.length>128||requestId==='init')return err('INVALID_CONFIGURATION','Invalid operation ID');
 const observe=(phase:PhaseObservation['phase'],laneId:string|null,start:number)=>{try{h.observePhase?.({phase,laneId,elapsedMs:performance.now()-start});}catch{/* observer only */}};
 const preflightStart=performance.now(),ready=await preflight(binding,expectedHash,ctx,h);observe('PREFLIGHT',null,preflightStart);if(!ready.ok)return ready;
 const p=ready.value,re=p.resolvedExperiment,total=p.config.lanes.length;
 let last=-Infinity,completed=0;
 const notify=(progress:Progress)=>{const now=performance.now();if(now-last<100)return;last=now;try{h.onProgress?.(Object.freeze(progress));}catch{/* telemetry cannot alter mathematics */}};
 try{h.onPreflight?.(p);}catch{/* telemetry only */}
 const runs:Awaited<ReturnType<typeof runLane>>[]=[];
 const hooks={cancelled:()=>h.cancelled?.()??false,yieldTask:h.yieldTask??task};
 if(re)for(const l of re.resolvedLanes){
  await hooks.yieldTask();if(hooks.cancelled())break;
  const header:RunHeader=Object.freeze({schemaId:'BL.TRACE.1',schemaVersion:'1.0.0',requestId,runId:requestId+':'+l.laneId,laneId:l.laneId,requestHash:p.requestHash,reproductionHash:p.reproductionHash!,resolvedExperiment:re,units:Object.freeze({theta:'rad',omega:'rad/s',torque:'N m',time:'s'}),profileIds:Object.freeze({runtime:p.config.runtimeId,metrics:p.config.metricsId})});
  const started=performance.now(),r=await runLane(header,{...hooks,...(h.buffers?{buffers:h.buffers}:{}),...(h.finalizeYieldTask?{finalizeYieldTask:h.finalizeYieldTask}:{}),onProgress:x=>notify({phase:'SIMULATE',laneId:x.laneId,acceptedSteps:x.acceptedSteps,completedLanes:completed,totalLanes:total,fraction:(completed+x.fraction)/total})});observe('SIMULATE',l.laneId,started);runs.push(r);completed++;
  if(r.executionStatus==='INCOMPLETE')break;
 }
 const selected=p.config.lanes.map((_,i)=>runs[i]?.trace??null),lanes:LaneResult[]=[];
 for(const [i,l] of p.preflightReports.entries()){
  const r=runs[i],trace=r?.trace??null;
  let a=emptyAnalysis(r?'NOT_RUN':'NOT_APPLICABLE');
  if(trace&&!hooks.cancelled()){
   notify({phase:'ANALYZE',laneId:l.laneId,acceptedSteps:trace.counts.acceptedSteps,completedLanes:completed,totalLanes:total,fraction:null});
   const started=performance.now();a=await analyzeTrace(trace,selected,hooks);observe('ANALYZE',l.laneId,started);
   if(a.analysisStatus==='INCOMPLETE')a=incompleteAnalysis(trace,selected,a);
  }
  lanes.push(Object.freeze({laneId:l.laneId,preflight:l.preflight,executionStatus:r?.executionStatus??'NOT_EXECUTED',terminalReason:r?.terminalReason??null,executionDiagnostic:r?.executionDiagnostic??null,trace,stability:l.preflight.stability,...a}));
 }
 // Cancellation before final publication cannot overwrite physical termination.
 const comparisonStatus=!re?'REJECTED':lanes.every(l=>l.executionStatus==='TERMINATED')?'COMPLETE':'INCOMPLETE';
 const analyzed=lanes.some(l=>l.analysisStatus==='COMPLETE'||l.analysisStatus==='INCOMPLETE');
 const unresolved=lanes.some(l=>l.analysisStatus==='INCOMPLETE'||l.analysisStatus==='NOT_RUN');
 const analysisStatus=!re?'NOT_APPLICABLE':analyzed?(unresolved?'INCOMPLETE':'COMPLETE'):'NOT_RUN';
 const analysisDiagnostic=analysisStatus==='INCOMPLETE'?'One or more applicable lane analyses remain unresolved':null;
 const diagnostics=Object.freeze(lanes.flatMap(l=>[l.preflight.detail,l.executionDiagnostic,l.analysisDiagnostic].filter((s):s is string=>s!==null)));
 const result:ExperimentResult=Object.freeze({requestId,requestHash:p.requestHash,reproductionHash:p.reproductionHash,config:p.config,resolvedExperiment:re,lanes:Object.freeze(lanes),comparisonStatus,diagnostics,engineBuildId:ctx.engineBuildId,analysisStatus,analysisDiagnostic});
 const failure=runs.find(r=>r.executionStatus==='INCOMPLETE'&&r.terminalReason!=='CANCELLED');
 const code= failure?(failure.terminalReason==='NUMERICAL_FAULT'||failure.terminalReason==='EVENT_AMBIGUOUS'||failure.terminalReason==='RESOURCE_LIMIT'?failure.terminalReason:'ENGINE_FAULT'):null;
 const interrupted=hooks.cancelled()||runs.some(r=>r.terminalReason==='CANCELLED');
 return ok(Object.freeze({type:code?'FAULT':interrupted&&re!==null&&!(comparisonStatus==='COMPLETE'&&analysisStatus==='COMPLETE')?'CANCELLED':'RESULT',result,code:code??(interrupted&&re!==null&&!(comparisonStatus==='COMPLETE'&&analysisStatus==='COMPLETE')?'CANCELLED':null)}));
}
