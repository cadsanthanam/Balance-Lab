/** BL03-R001–R015, §§12–14: sequential, atomic sample/hold lane execution. */
import type {RunHeader,State,PidTransaction,Segment,Terminal,TerminalReason,TerminalEvent,TraceStore,Result,LaneId} from '../core/contracts.js';
import {validatePlantDefinition,initialState,derivative} from '../physics/plant.js';
import {observe} from '../physics/sensors.js';
import {disturbanceAtTick} from '../physics/disturbance.js';
import {stepPid,validateGains} from '../control/pid.js';
import {rk4Step} from './rk4.js';
import {createDense} from './dense.js';
import {locateTrialEvent,resolveTrialEvent,TILT_LIMIT_RAD} from './events.js';
import {advanceSample,nextStep,HORIZON_US} from './schedule.js';
import type {OperationBuffers} from './traceStore.js';
import {TraceBuilder,TRACE_LIMITS} from './traceStore.js';

export type LaneProgress=Readonly<{laneId:LaneId;acceptedSteps:number;acceptedTimeS:number;fraction:number}>;
export type LaneHooks=Readonly<{
 buffers?:OperationBuffers;
 /** Worker-owned cooperative proof after commitment, using the same validation. */
 finalizeYieldTask?:()=>Promise<void>;
 cancelled?:()=>boolean;
 /** Must yield a macrotask in the worker; an already resolved promise is not sufficient. */
 yieldTask?:()=>Promise<void>;
 /** Logical progress notification, throttled here to <=10 Hz except terminal notification. */
 onProgress?:(progress:LaneProgress)=>void;
}>;
export type LaneExecution=Readonly<{
 laneId:LaneId;executionStatus:'TERMINATED'|'INCOMPLETE';
 terminalReason:TerminalReason;executionDiagnostic:string|null;trace:TraceStore|null;
}>;
type Fault=Readonly<{code:string;detail:string}>;
const macrotask=():Promise<void>=>new Promise(resolve=>setTimeout(resolve,0));
const errorText=(e:unknown):string=>e instanceof Error?e.message:'Unexpected lane execution failure';
function reasonFor(f:Fault,internalDefault:TerminalReason='ENGINE_FAULT'):TerminalReason{
 switch(f.code){
 case 'NUMERICAL_FAULT':return 'NUMERICAL_FAULT';
 case 'EVENT_AMBIGUOUS':return 'EVENT_AMBIGUOUS';
 case 'RESOURCE_LIMIT':return 'RESOURCE_LIMIT';
 case 'CANCELLED':return 'CANCELLED';
 default:return internalDefault;
 }
}
function must<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
function outcome(laneId:LaneId,reason:TerminalReason,detail:string|null,trace:TraceStore|null):LaneExecution{
 return Object.freeze({laneId,executionStatus:reason==='HORIZON_REACHED'||reason==='TILT_LIMIT'?'TERMINATED':'INCOMPLETE',terminalReason:reason,executionDiagnostic:detail,trace});
}
const equal=(a:State,b:State)=>a[0]===b[0]&&a[1]===b[1];

/**
 * Input is one already-preflighted resolved lane header. Request-wide rejection and
 * identity admission belong to assemble.ts. No gain resolution, UI state or rendering
 * enters this function. Every invocation owns its controller state and trace buffers.
 */
export async function runLane(header:RunHeader,hooks:LaneHooks={}):Promise<LaneExecution>{
 const laneId=header.laneId;
 const isCancelled=hooks.cancelled??(()=>false),yieldTask=hooks.yieldTask??macrotask;
 let builder:TraceBuilder|undefined;
 let state:State,timeUs=0,timeS=0;
 let normalAttempts=0,acceptedSteps=0,investigations=0,diagnosticSteps=0,commands=0;
 let xINm=0,command:PidTransaction|null=null,nextSampleUs=0;
 let terminal:Terminal|null=null,lastProgressMs=-Infinity;
 const terminate=(reason:TerminalReason,diagnostic:string|null,event:TerminalEvent|null=null):void=>{
  if(terminal===null)terminal=Object.freeze({reason,tS:timeS,lastState:state,diagnostic,event});
 };
 const fault=(f:Fault,defaultReason:TerminalReason='ENGINE_FAULT'):void=>terminate(reasonFor(f,defaultReason),f.detail);
 const checkCancel=():boolean=>{if(isCancelled()){terminate('CANCELLED','Cancellation observed at transaction boundary');return true;}return false;};
 const notify=(final=false):void=>{
  if(!hooks.onProgress)return;
  const now=globalThis.performance.now();
  if(!final&&now-lastProgressMs<100)return;
  lastProgressMs=now;
  // A progress consumer is not permitted to change the scientific outcome.
  try{hooks.onProgress(Object.freeze({laneId,acceptedSteps,acceptedTimeS:timeS,fraction:timeS/(HORIZON_US/1e6)}));}catch{/* telemetry only */}
 };
 try{
  const resolved=header.resolvedExperiment,c=resolved.config;
  const plant=must(validatePlantDefinition(resolved.plantDefinition));
  const lane=resolved.resolvedLanes.find(v=>v.laneId===laneId);
  if(!lane||lane.gain.admissibility!=='ACCEPTED')throw Error('No preflighted lane in trace header');
  const gains=must(validateGains(lane.gain.gains));
  state=must(initialState(c.theta0Rad));
  if(Math.abs(state[0])>=TILT_LIMIT_RAD)throw Error('Initial physical state is outside release domain');
  builder=new TraceBuilder(header,state,hooks.buffers);
  const f=(x:State,u:number,d:number)=>derivative(plant,x,u,d);
  notify();
  // Initial safe boundary: permits actual queued cancellation before first observation.
  await yieldTask();
  while(terminal===null){
   if(checkCancel())break;
   if(timeUs===HORIZON_US){terminate('HORIZON_REACHED',null);break;}
   if(normalAttempts>0&&normalAttempts%128===0){
    notify();await yieldTask();if(checkCancel())break;
   }
   let staged:PidTransaction|null=null;
   if(timeUs===nextSampleUs){
    if(command!==null){
     const committed=builder.commitPreviousAtSample(timeUs);
     if(!committed.ok){fault(committed);break;}
     xINm=committed.value;
     // Once committed this flag survives interruption even without a new command.
     if(checkCancel())break;
    }
    const observation=observe(timeUs,state);
    if(!observation.ok){fault(observation,'NUMERICAL_FAULT');break;}
    const tx=stepPid(observation.value,{xINm},gains,c.tsUs,c.capNm,lane.antiWindup);
    if(!tx.ok){fault(tx,'NUMERICAL_FAULT');break;}
    staged=tx.value;
    const advanced=advanceSample(timeUs,c.tsUs);
    if(!advanced.ok){fault(advanced);break;}
    nextSampleUs=advanced.value;
   }
   const applied=staged??command;
   if(applied===null){terminate('ENGINE_FAULT','No staged or held controller command');break;}
   if(checkCancel())break;
   const schedule=nextStep(timeUs,nextSampleUs,c.hmaxUs);
   if(!schedule.ok){fault(schedule);break;}
   const heldDisturbance=disturbanceAtTick(timeUs,c.disturbanceNm);
   if(!heldDisturbance.ok){fault(heldDisturbance);break;}
   if(acceptedSteps>=TRACE_LIMITS.segments||normalAttempts>=TRACE_LIMITS.normalAttempts||(staged!==null&&commands>=TRACE_LIMITS.commands)){
    terminate('RESOURCE_LIMIT','Lane numerical capacity exhausted');break;
   }
   const attempt=builder.noteNormalAttempt();
   if(!attempt.ok){fault(attempt);break;}
   normalAttempts=attempt.value;
   const dt=schedule.value.dtS,u=applied.appliedNm,d=heldDisturbance.value;
   const rk=rk4Step(f,state,dt,u,d);
   if(!rk.ok){fault(rk,'NUMERICAL_FAULT');break;}
   const dense=createDense(state,rk.value,dt);
   if(!dense.ok){fault(dense,'NUMERICAL_FAULT');break;}
   if(checkCancel())break;
   // Fast transversal/no-contact path: no diagnostic RK steps and no extra yield.
   const preliminary=locateTrialEvent(dense.value,isCancelled);
   let event:ReturnType<typeof resolveTrialEvent>;
   if(preliminary.ok&&!preliminary.value.nearGrazing){
    // The resolver additionally verifies that root time maps to a valid scheduled interval.
    event=resolveTrialEvent(dense.value,schedule.value,f,u,d,investigations,isCancelled,preliminary);
   }else{
    // Investigation work is speculative and bounded; permit queued cancellation first.
    await yieldTask();if(checkCancel())break;
    event=resolveTrialEvent(dense.value,schedule.value,f,u,d,investigations,isCancelled,preliminary);
   }
   if(event.investigation!==null){
    // The diagnostic record describes attempted work even if the trial is not accepted.
    await yieldTask();
    const interrupted=isCancelled();
    const report=interrupted?Object.freeze({...event.investigation,disposition:'CANCELLED' as const,dispositionDiagnostic:'Cancelled before diagnostic transaction commitment'}):event.investigation;
    const recorded=builder.recordInvestigation(report);
    if(!recorded.ok){fault(recorded);break;}
    investigations++;
    diagnosticSteps+=report.diagnosticAttempts;
    if(diagnosticSteps>TRACE_LIMITS.diagnosticSteps){terminate('RESOURCE_LIMIT','Diagnostic step budget exhausted');break;}
    if(interrupted){terminate('CANCELLED','Cancellation observed before accepting diagnostic trial');break;}
   }
   if(event.fault!==null){fault(event.fault);break;}
   if(checkCancel())break;
   const contact=event.contact;
   const q=contact?.root.representativeQ??1;
   const endTime=contact?event.eventTimeS:schedule.value.endS;
   if(endTime===null||!Number.isFinite(endTime)||endTime<=timeS){
    terminate('EVENT_AMBIGUOUS','Contact does not define a positive accepted interval');break;
   }
   const endState=contact?.state??rk.value.x1Trial;
   if(contact===null&&Math.abs(endState[0])>=TILT_LIMIT_RAD){
    terminate('EVENT_AMBIGUOUS','Nonterminal state reaches the physical threshold');break;
   }
   const index=staged===null?commands-1:commands;
   const segment:Segment=Object.freeze({
    t0S:timeS,t1S:endTime,trialDtS:dt,qEnd:q,x0:state,x1Trial:rk.value.x1Trial,
    f0:rk.value.f0,f1:rk.value.f1,commandIndex:index,dNm:d
   });
   // All terminal metadata is prepared before the commit. No new sample at event/H.
   const terminalEvent:TerminalEvent|null=contact===null?null:Object.freeze({
    sign:contact.sign,residualRad:contact.residualRad,segmentIndex:acceptedSteps,
    qualityFlags:contact.qualityFlags,root:contact.root,
    investigationIndex:event.investigation===null?null:investigations-1,
    refinementReports:event.investigation?.refinements??Object.freeze([])
   });
   const appended=builder.append(segment,endState,staged);
   if(!appended.ok){fault(appended);break;}
   acceptedSteps=appended.value;
   if(staged!==null){command=staged;commands++;}
   state=endState;timeS=endTime;
   if(contact!==null){
    terminate('TILT_LIMIT',null,terminalEvent);break;
   }
   timeUs=schedule.value.endUs;
   if(timeUs===HORIZON_US){terminate('HORIZON_REACHED',null);break;}
   notify();
  }
  // Preserve an already committed physical terminal outcome if cancellation arrives here.
  if(terminal===null)terminate('ENGINE_FAULT','Lane loop ended without a terminal decision');
  await yieldTask();
  const final=terminal as Terminal|null;
  if(final===null)return outcome(laneId,'ENGINE_FAULT','Missing terminal transaction',null);
  const trace=hooks.finalizeYieldTask?await builder.finalizeCooperative(final,hooks.finalizeYieldTask):builder.finalize(final);
  if(!trace.ok)return outcome(laneId,'ENGINE_FAULT','Accepted-prefix validation failed: '+trace.detail,null);
  if(trace.value.counts.acceptedSteps!==acceptedSteps||trace.value.counts.normalAttempts!==normalAttempts||trace.value.counts.commandCount!==commands||trace.value.counts.investigations!==investigations||trace.value.counts.diagnosticSteps!==diagnosticSteps||!equal(trace.value.terminal.lastState,state)){
   return outcome(laneId,'ENGINE_FAULT','Lane/trace accounting mismatch',null);
  }
  notify(true);
  return outcome(laneId,final.reason,final.diagnostic,trace.value);
 }catch(e){
  // Preserve only an independently validated accepted prefix, never speculative data.
  const detail=errorText(e);
  if(builder){
   try{
    terminate('ENGINE_FAULT',detail);
    const final=terminal as Terminal|null;
    if(final){const recovered=hooks.finalizeYieldTask?await builder.finalizeCooperative(final,hooks.finalizeYieldTask):builder.finalize(final);if(recovered.ok)return outcome(laneId,final.reason,final.diagnostic,recovered.value);}
   }catch{/* invalid/unavailable prefix must not escape */}
  }
  return outcome(laneId,'ENGINE_FAULT',detail,null);
 }finally{builder?.releaseScratch();}
}

/** Sequential execution after request-wide preflight; later lanes are never started after an incomplete lane. */
export async function runResolvedLanes(headers:readonly RunHeader[],hooks:LaneHooks={}):Promise<readonly LaneExecution[]>{
 if(!Array.isArray(headers)||headers.length<1||headers.length>4)throw Error('Expected one to four preflighted lanes');
 const first=headers[0]!;
 if(new Set(headers.map(h=>h.laneId)).size!==headers.length||
  headers.some(h=>h.requestId!==first.requestId||h.requestHash!==first.requestHash||h.reproductionHash!==first.reproductionHash))throw Error('Inconsistent resolved lane batch');
 const results:LaneExecution[]=[];
 for(const h of headers){
  if(hooks.cancelled?.())break;
  const result=await runLane(h,hooks);results.push(result);
  if(result.executionStatus==='INCOMPLETE')break;
 }
 return Object.freeze(results);
}
