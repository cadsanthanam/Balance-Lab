/** BL.TRACE.COLUMNS.1 — BL03 §14, BL07 §10.1. Ownership: one writer, read-only queries after validation. */
import type {Result,State,StateSample,Segment,CommandInterval,PidTransaction,RunHeader,TraceStore,TraceCounts,Marker,Terminal,EventInvestigation,Page,SampleQuery,RefinementStatus} from '../core/contracts.js';
import {exactScheduledSecondsToTicks} from '../core/units.js';
import {validatePlantDefinition,initialState,derivative} from '../physics/plant.js';
import {disturbanceAtTick,PULSE_START_US,PULSE_END_US} from '../physics/disturbance.js';
import {observe} from '../physics/sensors.js';
import {stepPid} from '../control/pid.js';
import {denseFromSegment,evaluateDense} from './dense.js';
import {nextStep,eventTime,HORIZON_US} from './schedule.js';
import {locateTrialEvent,TILT_LIMIT_RAD} from './events.js';
import {nextDown,nextUp} from './roots.js';
export const TRACE_LAYOUT='BL.TRACE.COLUMNS.1' as const;
export const TRACE_LIMITS=Object.freeze({states:32001,segments:32000,commands:1600,markers:1604,investigations:128,normalAttempts:32004,diagnosticSteps:768,persistentBytes:8*1024*1024,workingBytes:32*1024*1024});
const SW=3,NW=14,CW=18,FW=5;
/** Operation-scoped, explicit backing-store ownership; logical bytes, not heap.
 * All aliases within a category count once. No timing affects numeric results.
 * External encoder/compressor internals and transient JS objects are not measured. */
export type BufferCategory='trace'|'scratch'|'io';
export class BufferLimitError extends Error{}
export class OperationBuffers{
 private readonly buffers=new Map<ArrayBuffer,BufferCategory>();
 private readonly high={trace:0,scratch:0,io:0,total:0};
 private readonly limit={trace:32*1024*1024,scratch:32*1024*1024,io:96*1024*1024};
 get current(){const n={trace:0,scratch:0,io:0,total:0};for(const [b,k] of this.buffers){n[k]+=b.byteLength;n.total+=b.byteLength;}return n;}
 get peak(){return Object.freeze({...this.high});}
 check(k:BufferCategory,bytes:number){const n=this.current;if(!Number.isSafeInteger(bytes)||bytes<0||n[k]+bytes>this.limit[k]||n.total+bytes>160*1024*1024)throw new BufferLimitError('Worker buffer capacity exceeded: '+k);}
 retain(k:BufferCategory,b:ArrayBufferLike){if(!(b instanceof ArrayBuffer))throw new BufferLimitError('Nonexclusive backing store');const prior=this.buffers.get(b);if(prior!==undefined){if(prior!==k)throw new BufferLimitError('Backing store category conflict');return;}this.check(k,b.byteLength);this.buffers.set(b,k);const n=this.current;for(const key of ['trace','scratch','io','total'] as const)this.high[key]=Math.max(this.high[key],n[key]);}
 release(b:ArrayBufferLike){if(b instanceof ArrayBuffer)this.buffers.delete(b);}
 clear(){this.buffers.clear();}
}
const BRANCHES=['INTEGRAL_DISABLED','CONDITIONAL_INTEGRATE','CONDITIONAL_HOLD','BACK_CALCULATION','NONE_INTEGRATE'] as const;
const MODES=['NONE','CONDITIONAL','BACK_CALCULATION'] as const;
const REASONS=['HORIZON_REACHED','TILT_LIMIT','CANCELLED','NUMERICAL_FAULT','EVENT_AMBIGUOUS','RESOURCE_LIMIT','ENGINE_FAULT'] as const;
const STATUSES=['FOUND','NO_EVENT','UNRESOLVED','FAULT','CANCELLED','RESOURCE_LIMIT'] as const;
const DISPOSITIONS=['EVENT_CONFIRMED','NO_EVENT_CONFIRMED','AMBIGUOUS','NUMERICAL_FAULT','CANCELLED','RESOURCE_LIMIT'] as const;
const FLAGS=['ENDPOINT_ROOT','EXACT_ROOT','NEAR_GRAZING','REFINEMENT_CONFIRMED'] as const;
const accepted=new WeakSet<TraceStore>();
const ok=<T>(value:T):Result<T>=>({ok:true,value});
const fail=(detail:string,code:'INVALID_EVIDENCE'|'INVALID_CONFIGURATION'|'ENGINE_FAULT'|'RESOURCE_LIMIT'='INVALID_EVIDENCE'):Result<never>=>({ok:false,code,detail,field:null});
function requireThat(v:unknown,detail:string):asserts v{if(!v)throw Error(detail);}
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
const count=(v:number,max:number)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const finite=(...v:number[])=>v.every(Number.isFinite);
const same=(a:State,b:State)=>a[0]===b[0]&&a[1]===b[1];
const pair=(a:number,b:number):State=>Object.freeze([a,b] as const);
const validState=(v:State)=>Array.isArray(v)&&v.length===2&&finite(v[0],v[1]);
const tick=exactScheduledSecondsToTicks;
function message(e:unknown):string{return e instanceof Error?e.message:'Trace invariant failure';}
function immutable<T>(v:T):T{
 if(v!==null&&typeof v==='object'&&!ArrayBuffer.isView(v)){for(const x of Object.values(v as Record<string,unknown>))immutable(x);Object.freeze(v);}return v;
}
function cloneMetadata<T>(v:T):T{return immutable(structuredClone(v));}
function shape(t:TraceStore):void{
 const c=t.counts;
 requireThat(c&&count(c.segmentCount,TRACE_LIMITS.segments)&&count(c.stateCount,TRACE_LIMITS.states)&&count(c.commandCount,TRACE_LIMITS.commands),'Invalid trace row counts');
 requireThat(c.stateCount===c.segmentCount+1&&c.acceptedSteps===c.segmentCount,'State/segment count mismatch');
 requireThat(count(c.normalAttempts,TRACE_LIMITS.normalAttempts)&&c.normalAttempts>=c.acceptedSteps&&count(c.diagnosticSteps,TRACE_LIMITS.diagnosticSteps)&&count(c.investigations,TRACE_LIMITS.investigations),'Invalid attempt counters');
 requireThat(t.states instanceof Float64Array&&t.segments instanceof Float64Array&&t.commandNumbers instanceof Float64Array&&t.commandFlags instanceof Uint8Array,'Wrong numeric column types');
 requireThat(t.states.length===SW*c.stateCount&&t.segments.length===NW*c.segmentCount&&t.commandNumbers.length===CW*c.commandCount&&t.commandFlags.length===FW*c.commandCount,'Wrong or detached numeric column lengths');
 const buffers=[t.states,t.segments,t.commandNumbers,t.commandFlags];
 requireThat(new Set(buffers.map(b=>b.buffer)).size===4&&buffers.every(b=>b.byteOffset===0&&b.byteLength===b.buffer.byteLength&&b.buffer instanceof ArrayBuffer),'Aliased, shared, or noncompact buffers');
 requireThat(buffers.reduce((s,b)=>s+b.byteLength,0)<=TRACE_LIMITS.persistentBytes,'Persistent trace exceeds byte cap');
 requireThat(Array.isArray(t.markers)&&t.markers.length<=TRACE_LIMITS.markers&&Array.isArray(t.eventDiagnostics)&&t.eventDiagnostics.length===c.investigations,'Invalid trace metadata counts');
}
function stateAt(t:TraceStore,j:number):StateSample{
 const i=j*SW;return Object.freeze({tS:t.states[i]!,thetaRad:t.states[i+1]!,omegaRadS:t.states[i+2]!});
}
function segmentAt(t:TraceStore,j:number):Segment{
 const a=t.segments,i=j*NW;
 return Object.freeze({t0S:a[i]!,t1S:a[i+1]!,trialDtS:a[i+2]!,qEnd:a[i+3]!,x0:pair(a[i+4]!,a[i+5]!),x1Trial:pair(a[i+6]!,a[i+7]!),f0:pair(a[i+8]!,a[i+9]!),f1:pair(a[i+10]!,a[i+11]!),commandIndex:a[i+12]!,dNm:a[i+13]!});
}
function commandAt(t:TraceStore,j:number):CommandInterval{
 const a=t.commandNumbers,i=j*CW,b=t.commandFlags,k=j*FW;
 const transaction:PidTransaction=Object.freeze({observation:Object.freeze({timeUs:a[i+2]!,thetaRad:a[i+3]!,omegaRadS:a[i+4]!,sensorProfileId:'BL.SENSOR.IDEAL_SAMPLE.1'}),gains:Object.freeze({kp:a[i+6]!,ki:a[i+7]!,kd:a[i+8]!}),errorRad:a[i+5]!,pNm:a[i+9]!,iNm:a[i+10]!,dNm:a[i+11]!,rawNm:a[i+12]!,appliedNm:a[i+13]!,capNm:a[i+14]!,xIBeforeNm:a[i+15]!,deltaProposedNm:a[i+16]!,xINextProposedNm:a[i+17]!,clipped:b[k]===1,atLimit:b[k+1]===1,branch:BRANCHES[b[k+3]!]!,antiWindup:MODES[b[k+4]!]!});
 return Object.freeze({t0S:a[i]!,t1S:a[i+1]!,transaction,nextStateCommitted:b[k+2]===1});
}
function txNumbers(t:PidTransaction,start:number,end:number):number[]{
 return [start,end,t.observation.timeUs,t.observation.thetaRad,t.observation.omegaRadS,t.errorRad,t.gains.kp,t.gains.ki,t.gains.kd,t.pNm,t.iNm,t.dNm,t.rawNm,t.appliedNm,t.capNm,t.xIBeforeNm,t.deltaProposedNm,t.xINextProposedNm];
}
function txFlags(t:PidTransaction,committed:boolean):number[]{
 return [Number(t.clipped),Number(t.atLimit),Number(committed),BRANCHES.indexOf(t.branch),MODES.indexOf(t.antiWindup)];
}
function segmentNumbers(s:Segment):number[]{return [s.t0S,s.t1S,s.trialDtS,s.qEnd,...s.x0,...s.x1Trial,...s.f0,...s.f1,s.commandIndex,s.dNm];}
const equalsNumbers=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((v,i)=>v===b[i]);
function headerContext(header:RunHeader){
 requireThat(header?.schemaId==='BL.TRACE.1'&&header.schemaVersion==='1.0.0','Invalid trace schema identity');
 requireThat(typeof header.requestId==='string'&&header.requestId.length>0&&typeof header.runId==='string'&&header.runId.length>0&&/^[a-f0-9]{64}$/.test(header.requestHash)&&/^[a-f0-9]{64}$/.test(header.reproductionHash),'Invalid trace header identity');
 const re=header.resolvedExperiment,c=re.config,p=get(validatePlantDefinition(re.plantDefinition));
 requireThat(c.schemaId==='BL.RUN_CONFIG.1'&&c.schemaVersion==='1.0.0'&&c.runtimeId==='BL.RUNTIME.SAMPLE_HOLD_RK4.1'&&c.runtimeVersion==='1.0.0'&&c.horizonUs===HORIZON_US&&[5000,10000,25000,50000].includes(c.tsUs)&&[250,500,1000].includes(c.hmaxUs),'Invalid trace runtime configuration');
 requireThat(c.plant.modelId===p.config.modelId&&c.plant.modelVersion===p.config.modelVersion&&c.plant.mpKg===p.config.mpKg&&c.plant.hM===p.config.hM,'Physical configuration/header mismatch');
 requireThat(finite(c.theta0Rad,c.capNm,c.disturbanceNm)&&c.capNm>=2&&c.capNm<=20&&Math.abs(c.disturbanceNm)<=5,'Invalid trace configuration quantities');
 const lane=re.resolvedLanes.find(l=>l.laneId===header.laneId),lc=c.lanes.find(l=>l.laneId===header.laneId);
 requireThat(lane&&lc&&lane.gain.admissibility==='ACCEPTED'&&lane.gain.sourceId===lc.gainSpec.sourceId&&lane.antiWindup===lc.antiWindup,'Invalid resolved lane identity');
 return {c,p,lane};
}
type Context=ReturnType<typeof headerContext>;
function validateTransaction(c:Context,tx:PidTransaction,x:State,start:number,integral:number):void{
 const sample=get(observe(tick(start),x));
 requireThat(tx.observation.sensorProfileId===sample.sensorProfileId,'Wrong sensor profile');
 const expected=get(stepPid(sample,{xINm:integral},c.lane.gain.gains,c.c.tsUs,c.c.capNm,c.lane.antiWindup));
 requireThat(equalsNumbers(txNumbers(tx,start,0),txNumbers(expected,start,0))&&equalsNumbers(txFlags(tx,false),txFlags(expected,false)),'Controller transaction inconsistent with header or prior integral');
}
function validateSegment(c:Context,s:Segment,end:State,tx:PidTransaction,partialAllowed:boolean){
 requireThat(validState(s.x0)&&validState(s.x1Trial)&&validState(s.f0)&&validState(s.f1)&&validState(end)&&finite(s.t0S,s.t1S,s.trialDtS,s.qEnd,s.dNm),'Nonfinite segment');
 requireThat(s.qEnd>0&&s.qEnd<=1&&s.t1S>s.t0S&&(s.qEnd===1||partialAllowed),'Invalid accepted segment domain');
 const startUs=tick(s.t0S),scheduled=get(nextStep(startUs,tx.observation.timeUs+c.c.tsUs,c.c.hmaxUs));
 requireThat(s.trialDtS===scheduled.dtS&&s.t1S===get(eventTime(scheduled,s.qEnd)),'Segment deviates from integer schedule or original trial duration');
 requireThat(s.dNm===get(disturbanceAtTick(startUs,c.c.disturbanceNm)),'Incorrect held disturbance');
 requireThat(same(s.f0,get(derivative(c.p,s.x0,tx.appliedNm,s.dNm)))&&same(s.f1,get(derivative(c.p,s.x1Trial,tx.appliedNm,s.dNm))),'Physical derivative mismatch');
 const d=get(denseFromSegment(s));
 requireThat(same(end,get(evaluateDense(d,s.qEnd))),'Accepted endpoint differs from original dense basis');return d;
}
function markersAt(timeUs:number,amplitude:number):Marker[]{
 const out:Marker[]=[];
 if(timeUs===PULSE_START_US)out.push(Object.freeze({tUs:timeUs,kind:'PULSE_START',amplitudeNm:amplitude}));
 if(timeUs===PULSE_END_US)out.push(Object.freeze({tUs:timeUs,kind:'PULSE_END',amplitudeNm:amplitude}));
 if(timeUs===HORIZON_US)out.push(Object.freeze({tUs:timeUs,kind:'HORIZON',amplitudeNm:null}));
 return out;
}
function validatePath(status:RefinementStatus,t:number|null,s:number|null,d:number|null,diagnostic:string|null):void{
 requireThat(STATUSES.includes(status),'Unknown diagnostic path status');
 if(status==='FOUND')requireThat(t!==null&&Number.isFinite(t)&&(s===-1||s===1)&&d===null&&diagnostic===null,'Invalid FOUND path');
 else if(status==='NO_EVENT')requireThat(t===null&&s===null&&d!==null&&Number.isFinite(d)&&d>=0&&diagnostic===null,'Invalid NO_EVENT path');
 else requireThat(t===null&&s===null&&d===null&&typeof diagnostic==='string'&&diagnostic.length>0,'Invalid failed diagnostic path');
}
function validateInvestigations(t:TraceStore):void{
 let attempts=0,prior=-1;
 for(const v of t.eventDiagnostics){
  requireThat(finite(v.trialStartS,v.trialDtS)&&v.trialStartS>=0&&v.trialStartS>prior&&v.trialStartS<=t.terminal.tS&&v.trialDtS>0&&v.trialDtS<=t.header.resolvedExperiment.config.hmaxUs/1e6&&count(v.diagnosticAttempts,6)&&Array.isArray(v.refinements)&&v.refinements.length<=2&&DISPOSITIONS.includes(v.disposition),'Invalid investigation metadata');
  prior=v.trialStartS;attempts+=v.diagnosticAttempts;
  validatePath(v.originalStatus,v.originalEventS,v.originalSign,v.originalMinBoundaryDistanceRad,v.originalDiagnostic);
  for(let i=0;i<v.refinements.length;i++){const r=v.refinements[i]!;requireThat(r.substeps===(i===0?2:4)&&(r.agreement===null||typeof r.agreement==='boolean')&&r.found===(r.status==='FOUND'?true:r.status==='NO_EVENT'?false:null),'Invalid refinement status/order');validatePath(r.status,r.tEventS,r.sign,r.minBoundaryDistanceRad,r.diagnostic);}
  if(v.disposition==='EVENT_CONFIRMED'||v.disposition==='NO_EVENT_CONFIRMED'){
   const found=v.disposition==='EVENT_CONFIRMED';
   requireThat(v.originalStatus===(found?'FOUND':'NO_EVENT')&&v.refinements.length===2&&v.refinements.every(r=>r.status===v.originalStatus&&r.agreement===true)&&v.dispositionDiagnostic===null,'Unsubstantiated confirmation');
   if(found){const times=[v.originalEventS!,...v.refinements.map(r=>r.tEventS!)];requireThat(v.refinements.every(r=>r.sign===v.originalSign)&&Math.max(...times)-Math.min(...times)<=1e-4,'Refined event mismatch');}
   else requireThat(v.refinements.every(r=>r.minBoundaryDistanceRad!>1e-9),'No-event distance insufficient');
  }else requireThat(typeof v.dispositionDiagnostic==='string'&&v.dispositionDiagnostic.length>0,'Missing investigation failure diagnostic');
 }
 requireThat(attempts===t.counts.diagnosticSteps,'Diagnostic attempt sum mismatch');
}
/** Same-build semantic ingress. Caller transfers ownership; do not mutate returned buffers. */
function* validateTraceSteps(input:unknown):Generator<void,Result<TraceStore>,void>{
 try{
  requireThat(input!==null&&typeof input==='object','Expected trace object');
  const t=input as TraceStore;shape(t);const ctx=headerContext(t.header),c=t.counts,terminal=t.terminal;
  requireThat(terminal&&REASONS.includes(terminal.reason)&&validState(terminal.lastState)&&finite(terminal.tS)&&terminal.tS>=0&&terminal.tS<=8,'Invalid terminal');
  requireThat(terminal.reason==='HORIZON_REACHED'?terminal.tS===8:terminal.reason==='TILT_LIMIT'?terminal.tS>0:terminal.tS<8,'Terminal reason/time mismatch');
  requireThat((terminal.reason==='TILT_LIMIT')===(terminal.event!==null),'Terminal event/reason mismatch');
  const first=stateAt(t,0),last=stateAt(t,c.stateCount-1);
  requireThat(first.tS===0&&same(pair(first.thetaRad,first.omegaRadS),get(initialState(ctx.c.theta0Rad)))&&last.tS===terminal.tS&&same(pair(last.thetaRad,last.omegaRadS),terminal.lastState),'Initial or terminal state mismatch');
  requireThat((c.segmentCount===0)===(c.commandCount===0),'Command/segment emptiness mismatch');
  const expectedMarkers:Marker[]=[];let prevCommand=-1,active:CommandInterval|null=null,integral=0,priorState=first;
  for(let j=0;j<c.segmentCount;j++){
   if(j>0&&j%128===0)yield;
   const s=segmentAt(t,j),end=stateAt(t,j+1);
   requireThat(finite(priorState.tS,priorState.thetaRad,priorState.omegaRadS,end.tS,end.thetaRad,end.omegaRadS)&&Math.abs(priorState.thetaRad)<TILT_LIMIT_RAD&&s.t0S===priorState.tS&&s.t1S===end.tS&&same(s.x0,pair(priorState.thetaRad,priorState.omegaRadS)),'State/segment continuity mismatch');
   requireThat(Number.isSafeInteger(s.commandIndex)&&s.commandIndex>=0&&s.commandIndex<c.commandCount&&(s.commandIndex===prevCommand||s.commandIndex===prevCommand+1),'Invalid command index sequence');
   if(s.commandIndex!==prevCommand){
    if(active){requireThat(active.t1S===s.t0S&&active.nextStateCommitted,'Missing preceding integral commitment');integral=active.transaction.xINextProposedNm;}
    active=commandAt(t,s.commandIndex);const f=s.commandIndex*FW,b=t.commandFlags;
    requireThat(b[f]!<=1&&b[f+1]!<=1&&b[f+2]!<=1&&b[f+3]!<BRANCHES.length&&b[f+4]!<MODES.length,'Invalid command flags');
    requireThat(active.t0S===s.t0S&&active.t1S>active.t0S&&active.t1S<= (active.transaction.observation.timeUs+ctx.c.tsUs)/1e6,'Invalid command extent');
    validateTransaction(ctx,active.transaction,s.x0,s.t0S,integral);
    expectedMarkers.push({tUs:active.transaction.observation.timeUs,kind:'SAMPLE',amplitudeNm:null});prevCommand=s.commandIndex;
   }
   requireThat(active&&s.t1S<=active.t1S,'Segment beyond command extent');
   const lastSegment=j===c.segmentCount-1,isEvent=lastSegment&&terminal.reason==='TILT_LIMIT';
   const dense=validateSegment(ctx,s,pair(end.thetaRad,end.omegaRadS),active.transaction,isEvent);
   const proof=get(locateTrialEvent(dense));
   requireThat(isEvent?proof.contact!==null:proof.contact===null,'Physical event inconsistent with accepted segment');
   if(proof.nearGrazing&&!isEvent)requireThat(t.eventDiagnostics.some(v=>v.trialStartS===s.t0S&&v.disposition==='NO_EVENT_CONFIRMED'),'Missing near-grazing no-event investigation');
   if(!isEvent)requireThat(Math.abs(end.thetaRad)<TILT_LIMIT_RAD,'Accepted nonterminal tilt state');
   if(s.qEnd===1)expectedMarkers.push(...markersAt(tick(s.t1S),ctx.c.disturbanceNm));
   if(lastSegment||t.segments[(j+1)*NW+12]!==s.commandIndex)requireThat(s.t1S===active.t1S,'Command end differs from referenced segments');
   priorState=end;
  }
  requireThat(prevCommand===c.commandCount-1,'Unreferenced commands');
  if(active?.nextStateCommitted)requireThat(terminal.reason!=='TILT_LIMIT'&&terminal.reason!=='HORIZON_REACHED'&&terminal.tS===(active.transaction.observation.timeUs+ctx.c.tsUs)/1e6,'Illegal final integral commitment');
  requireThat(expectedMarkers.length===t.markers.length&&expectedMarkers.every((m,i)=>{const n=t.markers[i];return n&&m.tUs===n.tUs&&m.kind===n.kind&&m.amplitudeNm===n.amplitudeNm;}),'Marker identity/order mismatch');
  validateInvestigations(t);
  if(terminal.event){
   const e=terminal.event,s=segmentAt(t,c.segmentCount-1),d=get(denseFromSegment(s)),proof=get(locateTrialEvent(d)),r=e.root;
   requireThat(e.segmentIndex===c.segmentCount-1&&(e.sign===-1||e.sign===1)&&finite(e.residualRad,r.loQ,r.hiQ,r.representativeQ)&&r.loQ>=0&&r.hiQ<=1&&r.loQ<=r.representativeQ&&r.representativeQ<=r.hiQ&&s.qEnd===r.representativeQ&&typeof r.exact==='boolean','Invalid terminal root metadata');
   requireThat(proof.contact&&proof.contact.sign===e.sign&&proof.contact.root.loQ===r.loQ&&proof.contact.root.hiQ===r.hiQ&&proof.contact.root.exact===r.exact&&proof.contact.root.representativeQ===r.representativeQ&&e.residualRad===Math.abs(terminal.lastState[0]-e.sign*TILT_LIMIT_RAD)&&e.residualRad<=1e-9,'Terminal contact proof mismatch');
   requireThat(Array.isArray(e.qualityFlags)&&new Set(e.qualityFlags).size===e.qualityFlags.length&&e.qualityFlags.every(f=>FLAGS.includes(f))&&e.qualityFlags.includes('EXACT_ROOT')===r.exact&&e.qualityFlags.includes('ENDPOINT_ROOT')===(r.exact&&s.qEnd===1)&&e.qualityFlags.includes('NEAR_GRAZING')===proof.nearGrazing,'Invalid event flags');
   if(e.investigationIndex===null)requireThat(!proof.nearGrazing&&e.refinementReports.length===0&&!e.qualityFlags.includes('REFINEMENT_CONFIRMED'),'Unconfirmed grazing event');
   else{requireThat(count(e.investigationIndex,t.eventDiagnostics.length-1),'Invalid event investigation index');const v=t.eventDiagnostics[e.investigationIndex]!;requireThat(v.trialStartS===s.t0S&&v.disposition==='EVENT_CONFIRMED'&&v.originalSign===e.sign&&v.originalEventS===terminal.tS&&e.qualityFlags.includes('REFINEMENT_CONFIRMED')&&JSON.stringify(v.refinements)===JSON.stringify(e.refinementReports),'Event investigation linkage mismatch');}
  }
  immutable(t);accepted.add(t);return ok(t);
 }catch(e){return fail(message(e));}
}
/** Synchronous numerical owner admission; same validation as cooperative ingress. */
export function validateTrace(input:unknown):Result<TraceStore>{
 const steps=validateTraceSteps(input);let step=steps.next();while(!step.done)step=steps.next();return step.value;
}
/** Main-thread ingress only: caller exclusively owns the unadmitted transferred backing
 * stores until completion. A yield does not make a partially checked trace queryable.
 * Cancellation here means abandonment (e.g. client disposal), never rewriting physics.
 */
export async function validateTraceCooperative(input:unknown,yieldTask:()=>Promise<void>,isCurrent:()=>boolean=()=>true,observeSlice?:(ms:number)=>void):Promise<Result<TraceStore>>{
 const steps=validateTraceSteps(input);
 const abandoned:Result<TraceStore>={ok:false,code:'CANCELLED',detail:'Trace admission abandoned',field:null};
 try{
  while(isCurrent()){
   const start=performance.now(),step=steps.next();
   try{observeSlice?.(performance.now()-start);}catch{/* observer only */}
   if(step.done)return step.value;
   await yieldTask();
  }
  return abandoned;
 }finally{steps.return(abandoned);}
}
/** Preallocated single-lane writer. The next sample's proposal is staged by the caller. */
export class TraceBuilder{
 private readonly context:Context;
 private states:Float64Array;
 private segments:Float64Array;
 private commandNumbers:Float64Array;
 private commandFlags:Uint8Array;
 private readonly markers:Marker[]=[];
 private readonly investigations:EventInvestigation[]=[];
 private readonly header:RunHeader;
 private n=0;private commands=0;private attempts=0;private diagnostics=0;private closed=false;
 private endS=0;private partial=false;private lastState:State;private current:PidTransaction|null=null;
 constructor(header:RunHeader,state:State,private readonly buffers?:OperationBuffers){
  this.header=cloneMetadata(header);this.context=headerContext(this.header);
  requireThat(validState(state)&&same(state,get(initialState(this.context.c.theta0Rad))),'Invalid initial accepted state');
  this.lastState=pair(state[0],state[1]);
  const N=HORIZON_US/this.context.c.hmaxUs,C=HORIZON_US/this.context.c.tsUs;
  this.buffers?.check('scratch',8*(SW*(N+1)+NW*N+CW*C)+FW*C);
  this.states=new Float64Array(SW*(N+1));this.segments=new Float64Array(NW*N);this.commandNumbers=new Float64Array(CW*C);this.commandFlags=new Uint8Array(FW*C);
  for(const a of [this.states,this.segments,this.commandNumbers,this.commandFlags])this.buffers?.retain('scratch',a.buffer);
  this.states.set([0,...this.lastState],0);
 }
 /** Release builder capacity even on failed validation or cancelled execution. */
 releaseScratch(){for(const a of [this.states,this.segments,this.commandNumbers,this.commandFlags])this.buffers?.release(a.buffer);this.states=new Float64Array(0);this.segments=new Float64Array(0);this.commandNumbers=new Float64Array(0);this.commandFlags=new Uint8Array(0);}
 private ensureOpen():void{requireThat(!this.closed,'Trace writer finalized');}
 noteNormalAttempt():Result<number>{
  try{this.ensureOpen();if(this.attempts>=TRACE_LIMITS.normalAttempts)return fail('Normal attempt cap reached','RESOURCE_LIMIT');return ok(++this.attempts);}catch(e){return fail(message(e),'ENGINE_FAULT');}
 }
 recordInvestigation(v:EventInvestigation):Result<number>{
  try{this.ensureOpen();if(this.investigations.length>=TRACE_LIMITS.investigations||!count(v.diagnosticAttempts,6)||this.diagnostics+v.diagnosticAttempts>TRACE_LIMITS.diagnosticSteps)return fail('Diagnostic capacity exceeded','RESOURCE_LIMIT');
   requireThat(v.trialStartS===this.endS&&this.attempts>this.n,'Investigation outside pending trial');
   const copy=cloneMetadata(v),index=this.investigations.length;this.investigations.push(copy);this.diagnostics+=copy.diagnosticAttempts;return ok(index);
  }catch(e){return fail(message(e),'ENGINE_FAULT');}
 }
 commitPreviousAtSample(timeUs:number):Result<number>{
  try{this.ensureOpen();requireThat(!this.partial&&this.current&&this.commands>0&&this.endS===timeUs/1e6&&timeUs===this.current.observation.timeUs+this.context.c.tsUs&&timeUs<HORIZON_US&&Math.abs(this.lastState[0])<TILT_LIMIT_RAD,'Illegal controller commit boundary');
   const i=(this.commands-1)*FW+2;requireThat(this.commandFlags[i]===0,'Integral already committed');this.commandFlags[i]=1;return ok(this.current.xINextProposedNm);
  }catch(e){return fail(message(e),'ENGINE_FAULT');}
 }
 append(s:Segment,end:State,newCommand:PidTransaction|null=null):Result<number>{
  try{
   this.ensureOpen();if(this.n>=this.segments.length/NW||(newCommand&&this.commands>=this.commandNumbers.length/CW))return fail('Accepted trace capacity exceeded','RESOURCE_LIMIT');
   requireThat(!this.partial&&this.attempts>this.n&&s.t0S===this.endS&&same(s.x0,this.lastState)&&Math.abs(this.lastState[0])<TILT_LIMIT_RAD,'Append is not the next accepted trial');
   const ctx=this.context,tx=newCommand??this.current;
   requireThat(tx&&s.commandIndex===(newCommand?this.commands:this.commands-1),'Incorrect pending command index');
   if(newCommand){
    const committed=this.commands===0||this.commandFlags[(this.commands-1)*FW+2]===1;
    requireThat(committed,'Previous integral has not been committed');
    validateTransaction(ctx,newCommand,this.lastState,s.t0S,this.current?.xINextProposedNm??0);
   }else requireThat(this.commandFlags[(this.commands-1)*FW+2]===0,'A committed command cannot execute more segments');
   validateSegment(ctx,s,end,tx,true);
   const sn=segmentNumbers(s),state=[s.t1S,...end],nextMarkers:Marker[]=[];
   const snapshot=newCommand?cloneMetadata(newCommand):null;
   if(snapshot)nextMarkers.push(Object.freeze({tUs:snapshot.observation.timeUs,kind:'SAMPLE',amplitudeNm:null}));
   if(s.qEnd===1)nextMarkers.push(...markersAt(tick(s.t1S),ctx.c.disturbanceNm));
   if(this.markers.length+nextMarkers.length>TRACE_LIMITS.markers)return fail('Marker capacity exceeded','RESOURCE_LIMIT');
   const cn=snapshot?txNumbers(snapshot,s.t0S,s.t1S):null,cf=snapshot?txFlags(snapshot,false):null;
   requireThat(sn.length===NW&&state.length===SW&&finite(...sn,...state)&&(!cn||cn.length===CW&&finite(...cn))&&(!cf||cf.length===FW&&cf.every(v=>v>=0)),'Malformed staged trace rows');
   // All fallible arithmetic and capacity checks precede the fixed-size writes.
   if(snapshot&&cn&&cf){this.commandNumbers.set(cn,this.commands*CW);this.commandFlags.set(cf,this.commands*FW);this.commands++;this.current=snapshot;}
   else this.commandNumbers[(this.commands-1)*CW+1]=s.t1S;
   this.segments.set(sn,this.n*NW);this.states.set(state,(this.n+1)*SW);this.markers.push(...nextMarkers);
   this.endS=s.t1S;this.partial=s.qEnd<1;this.lastState=pair(end[0],end[1]);this.n++;return ok(this.n);
  }catch(e){return fail(message(e),'ENGINE_FAULT');}
 }
 private compact(terminal:Terminal):Result<TraceStore>{
  try{
   this.ensureOpen();this.closed=true;
   requireThat(terminal.tS===this.endS&&same(terminal.lastState,this.lastState),'Terminal does not match accepted prefix');
   const counts:TraceCounts=Object.freeze({acceptedSteps:this.n,normalAttempts:this.attempts,diagnosticSteps:this.diagnostics,investigations:this.investigations.length,stateCount:this.n+1,segmentCount:this.n,commandCount:this.commands});
   const reserved=this.states.byteLength+this.segments.byteLength+this.commandNumbers.byteLength+this.commandFlags.byteLength;
   const used=SW*counts.stateCount*8+NW*this.n*8+CW*this.commands*8+FW*this.commands;
   if(used>TRACE_LIMITS.persistentBytes||reserved+used>TRACE_LIMITS.workingBytes)return fail('Trace compaction memory cap exceeded','RESOURCE_LIMIT');
   this.buffers?.check('trace',used);
   const columns={states:this.states.slice(0,SW*counts.stateCount),segments:this.segments.slice(0,NW*this.n),commandNumbers:this.commandNumbers.slice(0,CW*this.commands),commandFlags:this.commandFlags.slice(0,FW*this.commands)};
   for(const a of Object.values(columns))this.buffers?.retain('trace',a.buffer);
   return ok({header:this.header,counts,...columns,markers:Object.freeze([...this.markers]),terminal:cloneMetadata(terminal),eventDiagnostics:Object.freeze([...this.investigations])});
  }catch(e){return fail(message(e),e instanceof BufferLimitError?'RESOURCE_LIMIT':'ENGINE_FAULT');}
  finally{this.releaseScratch();}
 }
 private releaseCompacted(t:TraceStore){for(const a of [t.states,t.segments,t.commandNumbers,t.commandFlags])this.buffers?.release(a.buffer);}
 finalize(terminal:Terminal):Result<TraceStore>{const t=this.compact(terminal);if(!t.ok)return t;const result=validateTrace(t.value);if(!result.ok)this.releaseCompacted(t.value);return result;}
 /** The physical terminal is already committed. Yield during complete admission, but
  * never discard an established terminal because cancellation arrives during proof. */
 async finalizeCooperative(terminal:Terminal,yieldTask:()=>Promise<void>):Promise<Result<TraceStore>>{
  const t=this.compact(terminal);if(!t.ok)return t;
  try{const result=await validateTraceCooperative(t.value,yieldTask);if(!result.ok)this.releaseCompacted(t.value);return result;}catch(e){this.releaseCompacted(t.value);return fail(message(e),'ENGINE_FAULT');}
 }
}
/** O(1) shape checks prevent detached-buffer access; semantic admission is explicit once per owner. */
function admitted(t:TraceStore):void{requireThat(accepted.has(t),'Trace must pass semantic ingress before query');shape(t);}
export function sampleAt(t:TraceStore,tS:number):Result<SampleQuery>{
 try{
  admitted(t);if(!Number.isFinite(tS)||tS<0||tS>t.terminal.tS)return fail('Query time outside accepted trace','INVALID_CONFIGURATION');
  if(tS===t.terminal.tS)return ok(Object.freeze({state:t.terminal.lastState,timeS:tS,ended:true,currentCommand:null,currentDisturbanceNm:null,lastApplied:t.counts.commandCount?commandAt(t,t.counts.commandCount-1):null}));
  let l=0,r=t.counts.segmentCount;
  while(l<r){const m=l+Math.floor((r-l)/2);if(t.segments[m*NW+1]!<=tS)l=m+1;else r=m;}
  requireThat(l<t.counts.segmentCount,'No accepted segment for interior time');
  const s=segmentAt(t,l);requireThat(s.t0S<=tS&&tS<s.t1S,'Query interval mismatch');
  let state:State;
  if(tS===s.t0S)state=s.x0;
  else{let q=(tS-s.t0S)/s.trialDtS;if(q<0&&q>=nextDown(0))q=0;if(q>s.qEnd&&q<=nextUp(s.qEnd))q=s.qEnd;requireThat(q>=0&&q<=s.qEnd,'Dense query coordinate outside accepted domain');state=get(evaluateDense(get(denseFromSegment(s)),q));}
  return ok(Object.freeze({state,timeS:tS,ended:false,currentCommand:commandAt(t,s.commandIndex),currentDisturbanceNm:s.dNm,lastApplied:null}));
 }catch(e){return fail(message(e));}
}
function page<T>(t:TraceStore,offset:number,limit:number,total:number,read:(i:number)=>T):Result<Page<T>>{
 try{admitted(t);if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>100)return fail('Invalid page arguments','INVALID_CONFIGURATION');
  if(offset>=total)return ok(Object.freeze({records:Object.freeze([] as T[]),totalCount:total,nextOffset:null}));
  const n=Math.min(limit,total-offset),records=Array.from({length:n},(_,j)=>read(offset+j));return ok(Object.freeze({records:Object.freeze(records),totalCount:total,nextOffset:offset+n<total?offset+n:null}));
 }catch(e){return fail(message(e));}
}
export function pageStates(t:TraceStore,offset:number,limit:number):Result<Page<StateSample>>{return page(t,offset,limit,t.counts.stateCount,i=>stateAt(t,i));}
export function pageCommands(t:TraceStore,offset:number,limit:number):Result<Page<CommandInterval>>{return page(t,offset,limit,t.counts.commandCount,i=>commandAt(t,i));}
export function readSegment(t:TraceStore,index:number):Result<Segment>{
 try{admitted(t);if(!Number.isSafeInteger(index)||index<0||index>=t.counts.segmentCount)return fail('Invalid segment index','INVALID_CONFIGURATION');return ok(segmentAt(t,index));}catch(e){return fail(message(e));}
}
