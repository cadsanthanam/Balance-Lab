/** BL03 §12.2: integer microsecond scheduling; no floating accumulation. */
import type {Result} from '../core/contracts.js';
import {isScheduledTick} from '../core/units.js';
import {PULSE_START_US,PULSE_END_US} from '../physics/disturbance.js';
export const HORIZON_US=8_000_000;
export const SAMPLE_PERIODS_US=Object.freeze([5000,10000,25000,50000] as const);
export const MAX_STEPS_US=Object.freeze([250,500,1000] as const);
export type StepSchedule=Readonly<{startUs:number;endUs:number;dtS:number;startS:number;endS:number;reachesSample:boolean;reachesPulseStart:boolean;reachesPulseEnd:boolean;reachesHorizon:boolean}>;
const fault=(detail:string):Result<never>=>({ok:false,code:'ENGINE_FAULT',detail,field:null});
export function nextStep(startUs:number,nextSampleUs:number,hmaxUs:number):Result<StepSchedule>{
 if(!isScheduledTick(startUs)||!isScheduledTick(nextSampleUs)||startUs>=HORIZON_US||nextSampleUs<=startUs||nextSampleUs>HORIZON_US||!MAX_STEPS_US.some(v=>v===hmaxUs))return fault('Invalid step scheduler state');
 const edge=startUs<PULSE_START_US?PULSE_START_US:startUs<PULSE_END_US?PULSE_END_US:HORIZON_US;
 const endUs=Math.min(startUs+hmaxUs,nextSampleUs,edge,HORIZON_US);
 if(!isScheduledTick(endUs)||endUs<=startUs)return fault('Nonpositive scheduled step');
 return {ok:true,value:Object.freeze({startUs,endUs,dtS:(endUs-startUs)/1e6,startS:startUs/1e6,endS:endUs/1e6,reachesSample:endUs===nextSampleUs,reachesPulseStart:endUs===PULSE_START_US,reachesPulseEnd:endUs===PULSE_END_US,reachesHorizon:endUs===HORIZON_US})};
}
export function advanceSample(tickUs:number,tsUs:number):Result<number>{
 if(!isScheduledTick(tickUs)||!SAMPLE_PERIODS_US.some(v=>v===tsUs)||tickUs>=HORIZON_US||tickUs%tsUs!==0||tickUs+tsUs>HORIZON_US)return fault('Invalid sample clock advancement');
 return {ok:true,value:tickUs+tsUs};
}
export function eventTime(s:StepSchedule,q:number):Result<number>{
 if(!Number.isFinite(q)||q<0||q>1)return fault('Invalid event coordinate');
 if(q===0)return {ok:true,value:s.startS};
 if(q===1)return {ok:true,value:s.endS};
 const t=s.startS+q*s.dtS;
 if(!Number.isFinite(t)||t<=s.startS||t>=s.endS)return {ok:false,code:'EVENT_AMBIGUOUS',detail:'Interior root time rounded to scheduled endpoint',field:null};
 return {ok:true,value:t};
}
