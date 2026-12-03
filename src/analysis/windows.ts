/** BL04 §9.1–9.2: outcome-specific intended and eligible windows. */
import type {TraceStore,Window,WindowId,MetricStatus,TimingOutcome,Result,TerminalReason} from '../core/contracts.js';
export type WindowTrace=Pick<TraceStore,'header'|'terminal'>;
export type WindowDecision=Readonly<{windowId:WindowId;window:Window|null;status:MetricStatus;diagnostic:string|null}>;
export type TimingEligibility<W extends 'INITIAL'|'POST'>=Readonly<{window:Window<W>|null;status:'ELIGIBLE'|'CENSORED'|'UNAVAILABLE'|'NOT_APPLICABLE';diagnostic:string|null}>;
export const HORIZON_S=8,PULSE_START_S=2.5,PULSE_END_S=2.75,DWELL_S=.5;
export const ANGLE_BAND_RAD=Math.PI/180,RATE_BAND_RAD_S=5*Math.PI/180;
export function makeWindow<W extends string>(id:W,startS:number,endS:number):Window<W>{
 if(!Number.isFinite(startS)||!Number.isFinite(endS)||startS<0||endS<startS||endS>HORIZON_S)throw RangeError('Invalid analysis window');
 return Object.freeze({id,startS,endS,durationS:endS-startS});
}
const physical=(r:TerminalReason)=>r==='HORIZON_REACHED'||r==='TILT_LIMIT';
function end(t:WindowTrace):number{
 const e=t.terminal.tS;
 if(!Number.isFinite(e)||e<0||e>HORIZON_S||(t.terminal.reason==='HORIZON_REACHED'&&e!==HORIZON_S))throw Error('Invalid accepted trace terminal');
 return e;
}
/** Inputs are already semantically admitted traces, null means absent/rejected/unexecuted. */
export function commonWindow(selected:readonly (WindowTrace|null)[]):Window<'C'>|null{
 if(selected.length<2||selected.length>4)return null;
 if(selected.some(t=>t===null))return null;
 const traces=selected.filter((t):t is WindowTrace=>t!==null);
 if(new Set(traces.map(t=>t.header.laneId)).size!==traces.length||traces.some(t=>t.header.reproductionHash!==traces[0]!.header.reproductionHash||!physical(t.terminal.reason)||end(t)<=0))return null;
 return makeWindow('C',0,Math.min(...traces.map(end)));
}
const decision=(windowId:WindowId,window:Window|null,status:MetricStatus,diagnostic:string|null=null):WindowDecision=>Object.freeze({windowId,window,status,diagnostic});
export function numericWindows(trace:WindowTrace,selected:readonly (WindowTrace|null)[]):readonly WindowDecision[]{
 const t=end(trace),r=trace.terminal.reason,d=trace.header.resolvedExperiment.config.disturbanceNm;
 const completion=r==='HORIZON_REACHED',tilt=r==='TILT_LIMIT';
 const unavailable=tilt?'CENSORED':'UNAVAILABLE',why=tilt?'Physical threshold censors the intended window':'Incomplete execution';
 const out=[decision('O',makeWindow('O',0,t),'VALID',physical(r)?null:'Observed diagnostic prefix; not rankable'),
 decision('F',makeWindow('F',0,HORIZON_S),completion?'VALID':unavailable,completion?null:why)];
 if(selected.length>=2){const c=selected.some(v=>v!==null&&v.header.laneId===trace.header.laneId&&v.header.reproductionHash===trace.header.reproductionHash)?commonWindow(selected):null;out.push(decision('C',c,c?'VALID':'UNAVAILABLE',c?null:'No valid complete selected common window'));}
 out.push(d===0?decision('POST',null,'NOT_APPLICABLE','Zero disturbance amplitude'):decision('POST',makeWindow('POST',PULSE_END_S,HORIZON_S),completion?'VALID':unavailable,completion?null:why));
 return Object.freeze(out);
}
export function timingEligibility(trace:WindowTrace):Readonly<{initial:TimingEligibility<'INITIAL'>;recovery:TimingEligibility<'POST'>}>{
 const d=trace.header.resolvedExperiment.config.disturbanceNm,r=trace.terminal.reason,t=end(trace);
 const initial=makeWindow('INITIAL',0,d===0?HORIZON_S:PULSE_START_S);
 const post=makeWindow('POST',PULSE_END_S,HORIZON_S);
 const i:TimingEligibility<'INITIAL'>=!physical(r)?{window:initial,status:'UNAVAILABLE',diagnostic:'Incomplete execution'}:t<initial.endS?{window:initial,status:'CENSORED',diagnostic:'Threshold before intended initial window end'}:{window:initial,status:'ELIGIBLE',diagnostic:null};
 const p:TimingEligibility<'POST'>=d===0?{window:null,status:'NOT_APPLICABLE',diagnostic:'Zero disturbance amplitude'}:r==='HORIZON_REACHED'?{window:post,status:'ELIGIBLE',diagnostic:null}:{window:post,status:r==='TILT_LIMIT'?'CENSORED':'UNAVAILABLE',diagnostic:r==='TILT_LIMIT'?'Threshold termination censors recovery':'Incomplete execution'};
 return Object.freeze({initial:Object.freeze(i),recovery:Object.freeze(p)});
}
export function unavailableTiming<W extends 'INITIAL'|'POST'>(id:W,e:TimingEligibility<W>):Result<TimingOutcome>{
 if(e.status==='ELIGIBLE')return {ok:false,code:'ANALYSIS_UNAVAILABLE',detail:'Eligible timing requires certified sustained-band analysis',field:null};
 return {ok:true,value:Object.freeze({status:e.status,valueS:null,windowId:id,window:e.window,diagnostic:e.diagnostic})};
}
