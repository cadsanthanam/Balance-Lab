/** BL04-R002/R010 and BL07-R008/R011/§10.2: comparison is a derived view, not a rerun. */
import type {Result,ExperimentResult,ExperimentConfig,ResolvedExperiment,LaneResult,LaneId,TraceStore,ComparisonView,Window,MetricValue,TimingOutcome,MetricId} from '../core/contracts.js';
import {METRIC_REGISTRY} from '../core/contracts.js';
import {canonicalBytes} from '../core/canonical.js';
import {canonicalSha256,isSha256} from '../core/sha256.js';
import {commonWindow} from './windows.js';
import {analyzeCommonMetrics,isAdmittedTrace} from './metrics.js';
import type {AnalysisHooks} from './metrics.js';
const LIMITS=Object.freeze({maxBytes:128*1024,maxDepth:32,maxTokens:32768,maxTokenChars:16384,maxContainerEntries:2048});
const ok=<T>(value:T):Result<T>=>({ok:true,value});
const bad=(detail:string,field:string|null=null):Result<never>=>({ok:false,code:'INVALID_EVIDENCE',detail,field});
const refusal=(detail:string,field:string|null=null):Result<never>=>({ok:false,code:'INVALID_CONFIGURATION',detail,field});
const cancelled=():Result<never>=>({ok:false,code:'CANCELLED',detail:'Comparison cancelled before derived view commitment',field:null});
function requireThat(v:unknown,detail:string):asserts v{if(!v)throw Error(detail);}
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
function canonical(v:unknown):string{return new TextDecoder().decode(get(canonicalBytes(v,LIMITS)));}
const same=(a:unknown,b:unknown)=>canonical(a)===canonical(b);
const digest=(v:unknown)=>get(canonicalSha256(v,LIMITS));
const physical=(l:LaneResult)=>l.preflight.status==='ACCEPTED'&&l.executionStatus==='TERMINATED'&&(l.terminalReason==='HORIZON_REACHED'||l.terminalReason==='TILT_LIMIT');
const ids=['lane-1','lane-2','lane-3','lane-4'] as const;
/** Verify shared conditions and the sole permitted varying factor; gain equality is canonical, not rounded. */
export function validateComparisonFairness(config:ExperimentConfig,resolved?:ResolvedExperiment):Result<true>{
 try{
  const lanes=config.lanes;
  requireThat(Array.isArray(lanes)&&lanes.length>=1&&lanes.length<=4&&lanes.every((l,i)=>l.laneId===ids[i]),'Invalid original lane order');
  const specs=lanes.map(l=>canonical(l.gainSpec)),sources=lanes.map(l=>l.gainSpec.sourceId),modes=lanes.map(l=>l.antiWindup);
  requireThat(modes.every(v=>v==='NONE'||v==='CONDITIONAL'||v==='BACK_CALCULATION'),'Invalid anti-windup mode');
  requireThat(lanes.every(l=>l.gainSpec.sourceId!=='BL.GAIN.ML.1'||config.tsUs===5000),'Unsupported ML period');
  const unique=(v:readonly string[])=>new Set(v).size===v.length;
  switch(config.comparisonFactor){
   case 'GAIN_SOURCE':requireThat(unique(sources)&&new Set(modes).size===1,'Gain source must be the only varying factor');break;
   case 'MANUAL_GAINS':requireThat(lanes.length>=2&&sources.every(s=>s==='BL.GAIN.MANUAL.1')&&unique(specs)&&new Set(modes).size===1,'Manual gains must be the only varying factor');break;
   case 'ANTI_WINDUP':requireThat(lanes.length>=2&&lanes.length<=3&&new Set(specs).size===1&&unique(modes),'Anti-windup must be the only varying factor');break;
   default:throw Error('Unknown comparison factor');
  }
  if(resolved){
   requireThat(same(config,resolved.config)&&resolved.resolvedLanes.length===lanes.length,'Resolved configuration does not match original');
   requireThat(same(config.plant,resolved.plantDefinition.config),'Resolved plant differs from original');
   for(const [i,l] of lanes.entries()){
    const r=resolved.resolvedLanes[i]!;
    requireThat(r.laneId===l.laneId&&r.antiWindup===l.antiWindup&&r.gain.sourceId===l.gainSpec.sourceId&&r.gain.admissibility==='ACCEPTED','Resolved lane differs from declared factor');
    if(l.gainSpec.sourceId==='BL.GAIN.MANUAL.1')requireThat(same(l.gainSpec.gains,r.gain.gains),'Resolved manual gains differ');
   }
   if(config.comparisonFactor==='ANTI_WINDUP')requireThat(resolved.resolvedLanes.every(l=>same(l.gain,resolved.resolvedLanes[0]!.gain)),'Anti-windup comparison changed resolved gain or provenance');
  }
  return ok(true);
 }catch(e){return refusal(e instanceof Error?e.message:'Invalid comparison factor','/lanes');}
}
export function evidenceIdentity(source:Pick<ExperimentResult,'requestId'|'requestHash'|'reproductionHash'|'engineBuildId'>):Result<string>{
 if(typeof source.requestId!=='string'||!source.requestId||!isSha256(source.requestHash)||!isSha256(source.engineBuildId)||(source.reproductionHash!==null&&!isSha256(source.reproductionHash)))return bad('Invalid evidence identity');
 return canonicalSha256({requestId:source.requestId,requestHash:source.requestHash,reproductionHash:source.reproductionHash,engineBuildId:source.engineBuildId},LIMITS);
}
/** The owning ingress must admit traces before this operation; hashes are integrity, not authenticity. */
function validateSource(source:ExperimentResult):Result<true>{
 try{
  get(evidenceIdentity(source));
  const re=source.resolvedExperiment;
  requireThat(re&&source.reproductionHash&&isSha256(re.artifactManifestSha256)&&re.engineBuildId===source.engineBuildId,'Missing resolved original reproduction identity');
  get(validateComparisonFairness(source.config,re));
  requireThat(source.requestHash===digest({config:source.config,engineBuildId:source.engineBuildId,artifactManifestSha256:re.artifactManifestSha256}),'Original request hash mismatch');
  requireThat(source.reproductionHash===digest({config:source.config,resolvedLanes:re.resolvedLanes,plantDefinition:re.plantDefinition,engineBuildId:source.engineBuildId,artifactManifestSha256:re.artifactManifestSha256}),'Original reproduction hash mismatch');
  requireThat(Array.isArray(source.lanes)&&source.lanes.length===source.config.lanes.length,'Original lane population mismatch');
  for(const [i,l] of source.lanes.entries()){
   const r=re.resolvedLanes[i]!;
   requireThat(l.laneId===r.laneId,'Original lane order mismatch');
   requireThat(l.preflight.status==='ACCEPTED'&&same(l.preflight.resolvedGain,r.gain)&&same(l.stability,r.stability),'Resolved lane provenance mismatch');
   if(l.trace){
    const h=l.trace.header;
    requireThat(l.executionStatus!=='NOT_EXECUTED'&&l.terminalReason===l.trace.terminal.reason,'Lane/trace outcome mismatch');
    requireThat(h.laneId===l.laneId&&h.requestId===source.requestId&&h.runId===source.requestId+':'+l.laneId&&h.requestHash===source.requestHash&&h.reproductionHash===source.reproductionHash&&same(h.resolvedExperiment,re),'Foreign or altered trace provenance');
    requireThat(isAdmittedTrace(l.trace),'Trace has not passed owner admission');
    requireThat((l.executionStatus==='TERMINATED')===(l.terminalReason==='HORIZON_REACHED'||l.terminalReason==='TILT_LIMIT'),'Physical termination status mismatch');
   }else requireThat(l.executionStatus==='NOT_EXECUTED'&&l.terminalReason===null||l.executionStatus==='INCOMPLETE'&&l.terminalReason==='ENGINE_FAULT','Absent trace cannot represent a physical outcome');
  }
  requireThat(source.comparisonStatus===(source.lanes.every(physical)?'COMPLETE':'INCOMPLETE'),'Original comparison status mismatch');
  return ok(true);
 }catch(e){return bad(e instanceof Error?e.message:'Invalid original evidence');}
}
type Selection=Readonly<{laneIds:readonly LaneId[];traces:readonly TraceStore[];commonWindow:Window<'C'>;subsetId:string}>;
/** Explicit proper subset only. Full selection is the original comparison; singleton has no C. */
export function prepareSubset(source:ExperimentResult,requested:readonly LaneId[]):Result<Selection>{
 const admitted=validateSource(source);if(!admitted.ok)return admitted;
 if(!Array.isArray(requested)||requested.length<2||requested.length>4||new Set(requested).size!==requested.length)return refusal('Select two to four distinct original lanes','/laneIds');
 const wanted=new Set(requested),selected=source.lanes.filter(l=>wanted.has(l.laneId));
 if(selected.length!==requested.length)return refusal('Unknown original lane ID','/laneIds');
 if(selected.length===source.lanes.length)return refusal('Full selection is the original comparison, not a derived subset','/laneIds');
 if(selected.some(l=>!physical(l)||!l.trace))return refusal('Every selected lane must have a valid physical outcome','/laneIds');
 const traces=selected.map(l=>l.trace!);const window=commonWindow(traces);
 if(!window)return refusal('Selected lanes lack a positive common window','/laneIds');
 const laneIds=Object.freeze(selected.map(l=>l.laneId));
 const hash=canonicalSha256({reproductionHash:source.reproductionHash,laneIds},LIMITS);if(!hash.ok)return hash;
 return ok(Object.freeze({laneIds,traces:Object.freeze(traces),commonWindow:window,subsetId:hash.value}));
}
/** Derived C-only view, atomic publication and stable original-order identity. */
export async function deriveSubset(source:ExperimentResult,requested:readonly LaneId[],h:AnalysisHooks={}):Promise<Result<ComparisonView>>{
 if(h.cancelled?.())return cancelled();
 const selection=prepareSubset(source,requested);if(!selection.ok)return selection;
 const {laneIds,traces,commonWindow:window,subsetId}=selection.value;
 const metricsByLane:ComparisonView['metricsByLane'][number][]=[];
 for(const [i,t] of traces.entries()){
  if(h.cancelled?.())return cancelled();
  const r=await analyzeCommonMetrics(t,window,h);if(!r.ok)return r;
  if(h.cancelled?.())return cancelled();
  metricsByLane.push(Object.freeze({laneId:laneIds[i]!,metrics:r.value}));
 }
 const incomplete=metricsByLane.some(l=>l.metrics.some(m=>m.status!=='VALID'));
 if(h.cancelled?.())return cancelled();
 return ok(Object.freeze({subsetId,reproductionHash:source.reproductionHash!,laneIds,commonWindow:window,metricsByLane:Object.freeze(metricsByLane),analysisStatus:incomplete?'INCOMPLETE':'COMPLETE',analysisDiagnostic:incomplete?'One or more selected common-window metrics unavailable':null}));
}
function validFullMetric(l:LaneResult,id:MetricId):MetricValue|null{
 if(!physical(l)||l.terminalReason!=='HORIZON_REACHED'||!l.trace||l.trace.terminal.tS!==8||!isAdmittedTrace(l.trace))return null;
 const rows=l.metrics.filter(m=>m.id===id&&m.windowId==='F');
 const m=rows[0],unit=METRIC_REGISTRY.find(x=>x[0]===id)?.[1];
 return rows.length===1&&m&&m.unit===unit&&m.status==='VALID'&&typeof m.value==='number'&&Number.isFinite(m.value)&&m.window?.id==='F'&&m.window.startS===0&&m.window.endS===8&&m.window.durationS===8?m:null;
}
export type RelativeDifference=Readonly<{metricId:MetricId;candidateLaneId:LaneId;referenceLaneId:LaneId;candidate:number;reference:number;percent:number|null}>;
/** Optional signed difference only for two valid F values from the same admitted run. No score or winner. */
export function relativeDifference(source:ExperimentResult,candidate:LaneId,reference:LaneId,id:MetricId):Result<RelativeDifference|null>{
 const v=validateSource(source);if(!v.ok)return v;
 if(candidate===reference)return refusal('Candidate and reference must be distinct');
 const a=source.lanes.find(l=>l.laneId===candidate),b=source.lanes.find(l=>l.laneId===reference);
 if(!a||!b||!METRIC_REGISTRY.some(x=>x[0]===id))return refusal('Unknown lane or metric');
 const x=validFullMetric(a,id),y=validFullMetric(b,id);if(!x||!y)return ok(null);
 const av=x.value!,bv=y.value!,percent=bv===0?null:(av-bv)/Math.abs(bv)*100;
 if(percent!==null&&!Number.isFinite(percent))return ok(null);
 return ok(Object.freeze({metricId:id,candidateLaneId:candidate,referenceLaneId:reference,candidate:av,reference:bv,percent:percent===0?0:percent}));
}
export type TimingDifference=Readonly<{candidateLaneId:LaneId;referenceLaneId:LaneId;windowId:'INITIAL'|'POST';candidateS:number;referenceS:number;differenceS:number}>;
/** Both numeric positive-status timing outcomes on exactly the same intended window. */
export function timingDifference(source:ExperimentResult,candidate:LaneId,reference:LaneId,windowId:'INITIAL'|'POST'):Result<TimingDifference|null>{
 const v=validateSource(source);if(!v.ok)return v;
 if(candidate===reference)return refusal('Candidate and reference must be distinct');
 const a=source.lanes.find(l=>l.laneId===candidate),b=source.lanes.find(l=>l.laneId===reference);
 if(!a||!b)return refusal('Unknown lane');
 const expected=windowId==='INITIAL'?'SETTLED':'RECOVERED';
 const timing=(l:LaneResult):TimingOutcome|null=>windowId==='INITIAL'?l.initialSettling:l.recovery;
 const x=timing(a),y=timing(b);
 if(!physical(a)||!physical(b)||!x||!y||x.status!==expected||y.status!==expected||x.windowId!==windowId||y.windowId!==windowId||!x.window||!y.window||!same(x.window,y.window)||x.window.id!==windowId||x.valueS===null||y.valueS===null||!Number.isFinite(x.valueS)||!Number.isFinite(y.valueS)||x.valueS<0||y.valueS<0||!a.trace||!b.trace||x.window.endS>a.trace.terminal.tS||y.window.endS>b.trace.terminal.tS)return ok(null);
 return ok(Object.freeze({candidateLaneId:candidate,referenceLaneId:reference,windowId,candidateS:x.valueS,referenceS:y.valueS,differenceS:x.valueS-y.valueS}));
}
