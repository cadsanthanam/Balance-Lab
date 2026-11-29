import {describe,it,expect} from 'vitest';
import type {Result,State} from '../../src/core/contracts.js';
import {rk4Step} from '../../src/runtime/rk4.js';
import {createDense,evaluateDense,denseTimeDerivative} from '../../src/runtime/dense.js';
import {advanceSample,nextStep,eventTime,HORIZON_US,SAMPLE_PERIODS_US,MAX_STEPS_US} from '../../src/runtime/schedule.js';
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
const result=(x:State):Result<State>=>({ok:true,value:x});
describe('RK4 and dense runtime primitives',()=>{
 it('constant acceleration is reproduced by RK4 and Hermite',()=>{
 const t=get(rk4Step(([x,v],u,d)=>result([v,u+d]),[0,1],.125,2,2));
 expect(t.x1Trial).toEqual([.15625,1.5]);expect(t.f0).toEqual([1,4]);expect(t.f1).toEqual([1.5,4]);
 const p=get(createDense([0,1],t,.125));
 expect(get(evaluateDense(p,0))).toEqual([0,1]);expect(get(evaluateDense(p,1))).toEqual(t.x1Trial);
 expect(get(evaluateDense(p,.5))).toEqual([.0703125,1.25]);expect(denseTimeDerivative(p.theta,.5,.125)).toBe(1.25);
 });
 it('fourth-order convergence on harmonic oscillator',()=>{
 const f=([x,v]:State)=>result([v,-x]);
 const err=(n:number)=>{let s:State=[1,0];for(let i=0;i<n;i++)s=get(rk4Step(f,s,1/n,0,0)).x1Trial;return Math.hypot(s[0]-Math.cos(1),s[1]+Math.sin(1));};
 expect(err(10)/err(20)).toBeGreaterThan(15);
 });
 it('checks final derivative separately from k4',()=>{
 let calls=0;const r=rk4Step(()=>{calls++;return calls===5?{ok:false,code:'NUMERICAL_FAULT',detail:'injected endpoint failure',field:null}:result([1,0]);},[0,0],.001,0,0);
 expect(calls).toBe(5);expect(r.ok).toBe(false);
 });
 it('rejects overflow and invalid duration',()=>{expect(rk4Step(()=>result([Number.MAX_VALUE,0]),[0,0],2,0,0).ok).toBe(false);expect(rk4Step(()=>result([0,0]),[0,0],0,0,0).ok).toBe(false);});
 it('exact zero equilibrium',()=>expect(get(rk4Step(()=>result([0,0]),[0,0],.001,0,0)).x1Trial).toEqual([0,0]));
 for(const ts of SAMPLE_PERIODS_US)for(const h of MAX_STEPS_US)it('exact schedule '+ts+'/'+h,()=>{
 let tick=0,next=0,steps=0,samples=0,starts=0,ends=0;
 while(tick<HORIZON_US){if(tick===next){samples++;next=get(advanceSample(tick,ts));}const s=get(nextStep(tick,next,h));if(s.reachesPulseStart)starts++;if(s.reachesPulseEnd)ends++;expect(s.endUs).toBeGreaterThan(tick);tick=s.endUs;steps++;}
 expect(steps).toBe(HORIZON_US/h);expect(samples).toBe(HORIZON_US/ts);expect(starts).toBe(1);expect(ends).toBe(1);
 });
 it('event endpoints preserve exact ticks',()=>{const s=get(nextStep(2499750,2500000,250));expect(get(eventTime(s,0))).toBe(s.startS);expect(get(eventTime(s,1))).toBe(2.5);expect(get(eventTime(s,.5))).toBeGreaterThan(s.startS);expect(eventTime(s,Number.MIN_VALUE).ok).toBe(false);});
});


// Integrated release-profile runner tests: use the production physical/control ports.
import type {RunHeader,ExperimentConfig,ResolvedGain,ResolvedLane,LaneConfig,Gains} from '../../src/core/contracts.js';
import {createPlant} from '../../src/physics/plant.js';
import {analyzeStability} from '../../src/control/stability.js';
import {runLane,runResolvedLanes} from '../../src/runtime/runLane.js';
import {sampleAt,pageCommands,readSegment,validateTrace} from '../../src/runtime/traceStore.js';

const H='1'.repeat(64);
const nominal:Gains={kp:8.7318,ki:5.184,kd:1.288};
function laneFixture({angle=0,gains=nominal,disturbance=0,ts=5000,h=1000,two=false}:{
 angle?:number;gains?:Gains;disturbance?:number;ts?:ExperimentConfig['tsUs'];h?:ExperimentConfig['hmaxUs'];two?:boolean
}={}):RunHeader{
 const plant=get(createPlant({modelId:'BL.PENDULUM.FIXED_PIVOT.1',modelVersion:'1.0.0',mpKg:0,hM:.6}));
 const ids=two?(['lane-1','lane-2'] as const):(['lane-1'] as const);
 const lanes:LaneConfig[]=ids.map(laneId=>({laneId,gainSpec:{sourceId:'BL.GAIN.MANUAL.1',gains},antiWindup:'CONDITIONAL'}));
 const gain:ResolvedGain={sourceId:'BL.GAIN.MANUAL.1',gains,targetId:null,targetVersion:null,designMpKg:null,designHM:null,designScale:null,designArtifactSha256:null,modelArtifactSha256:null,admissibility:'ACCEPTED'};
 const resolvedLanes:ResolvedLane[]=ids.map(laneId=>({laneId,gain,antiWindup:'CONDITIONAL',stability:get(analyzeStability(plant,gains,ts))}));
 const config:ExperimentConfig={schemaId:'BL.RUN_CONFIG.1',schemaVersion:'1.0.0',experimentId:'EXP-01',experimentVersion:'1.0.0',overrides:[],comparisonFactor:'MANUAL_GAINS',plant:plant.config,theta0Rad:angle,disturbanceNm:disturbance,capNm:10,tsUs:ts,hmaxUs:h,horizonUs:8000000,seed:null,lanes,runtimeId:'BL.RUNTIME.SAMPLE_HOLD_RK4.1',runtimeVersion:'1.0.0',metricsId:'BL.METRICS.DENSE.1',metricsVersion:'1.0.0'};
 return {schemaId:'BL.TRACE.1',schemaVersion:'1.0.0',requestId:'runtime-fixture',runId:'run-1',laneId:'lane-1',requestHash:H,reproductionHash:H,resolvedExperiment:{config,plantDefinition:plant,resolvedLanes,artifactManifestSha256:H,engineBuildId:H},units:{},profileIds:{}};
}
function task():Promise<void>{return new Promise(resolve=>setTimeout(resolve,0));}
describe('integrated closed-loop execution',()=>{
 it('full horizon equilibrium: exact step/command counts, zero state, no horizon sample',async()=>{
  const r=await runLane(laneFixture({ts:50000}),{yieldTask:task});
  expect(r.terminalReason).toBe('HORIZON_REACHED');expect(r.executionStatus).toBe('TERMINATED');
  const t=r.trace;if(!t)throw Error(r.executionDiagnostic??'Missing trace');
  expect(t.counts.acceptedSteps).toBe(8000);expect(t.counts.normalAttempts).toBe(8000);
  expect(t.counts.commandCount).toBe(160);expect(t.counts.stateCount).toBe(8001);
  for(let i=0;i<t.counts.stateCount;i++){expect(t.states[3*i+1]).toBe(0);expect(t.states[3*i+2]).toBe(0);}
  expect(t.markers.filter(m=>m.tUs===8000000).map(m=>m.kind)).toEqual(['HORIZON']);
  expect(t.markers.filter(m=>m.tUs===2500000).map(m=>m.kind)).toEqual(['PULSE_START','SAMPLE']);
  expect(t.markers.filter(m=>m.tUs===2750000).map(m=>m.kind)).toEqual(['PULSE_END','SAMPLE']);
  expect(get(pageCommands(t,159,1)).records[0]?.nextStateCommitted).toBe(false);
  expect(get(sampleAt(t,8)).currentCommand).toBeNull();expect(get(sampleAt(t,8)).lastApplied).not.toBeNull();
 },60000);
 it('initial cancellation publishes singleton accepted state only',async()=>{
  const r=await runLane(laneFixture(),{cancelled:()=>true,yieldTask:task});
  expect(r.terminalReason).toBe('CANCELLED');expect(r.trace?.counts.stateCount).toBe(1);
  expect(r.trace?.counts.commandCount).toBe(0);expect(r.trace?.markers).toEqual([]);
 });
 it('queued macrotask cancellation stops at first 128-attempt boundary',async()=>{
  let calls=0,cancel=false;
  const r=await runLane(laneFixture(),{cancelled:()=>cancel,yieldTask:async()=>{calls++;await task();if(calls===2)cancel=true;}});
  expect(r.terminalReason).toBe('CANCELLED');expect(r.trace?.counts.acceptedSteps).toBe(128);
  expect(r.trace?.counts.normalAttempts).toBe(128);expect(r.trace?.terminal.tS).toBe(.128);
  expect(r.trace?.counts.commandCount).toBe(26);
  if(!r.trace)throw Error(r.executionDiagnostic??'Missing accepted prefix');
  expect(validateTrace(structuredClone(r.trace)).ok).toBe(true);
 });
 it('cancellation at sample boundary before commitment retains prior proposal as uncommitted',async()=>{
  let calls=0,cancel=false;
  const r=await runLane(laneFixture(),{cancelled:()=>cancel,yieldTask:async()=>{calls++;await task();if(calls===6)cancel=true;}});
  expect(r.terminalReason).toBe('CANCELLED');const t=r.trace;if(!t)throw Error(r.executionDiagnostic??'Missing trace');
  expect(t.terminal.tS).toBe(.64);expect(t.counts.commandCount).toBe(128);
  expect(get(pageCommands(t,127,1)).records[0]?.nextStateCommitted).toBe(false);
  expect(t.markers.some(m=>m.kind==='SAMPLE'&&m.tUs===640000)).toBe(false);
 });
 it('unstable open-loop contact truncates the original trial and does not commit terminal integral',async()=>{
  const r=await runLane(laneFixture({angle:.4,gains:{kp:0,ki:0,kd:0}}),{yieldTask:task});
  expect(r.terminalReason).toBe('TILT_LIMIT');const t=r.trace;if(!t)throw Error(r.executionDiagnostic??'Missing tilt trace');
  expect(t.terminal.event?.sign).toBe(1);expect(t.terminal.tS).toBeGreaterThan(0);expect(t.terminal.tS).toBeLessThan(8);
  expect(Math.abs(t.terminal.lastState[0]-Math.PI/2)).toBeLessThanOrEqual(1e-9);
  const s=get(readSegment(t,t.counts.segmentCount-1));
  expect(s.qEnd).toBeGreaterThan(0);expect(s.qEnd).toBeLessThanOrEqual(1);
  expect(get(pageCommands(t,t.counts.commandCount-1,1)).records[0]?.nextStateCommitted).toBe(false);
  expect(get(sampleAt(t,t.terminal.tS)).currentCommand).toBeNull();
  expect(sampleAt(t,t.terminal.tS+1e-6).ok).toBe(false);
 },30000);
 it('same-build accepted prefixes are deterministic independent of task scheduling',async()=>{
  const h=laneFixture({angle:.1});let a=0,b=0;
  const r1=await runLane(h,{cancelled:()=>a>=2,yieldTask:async()=>{await task();a++;}});
  const r2=await runLane(h,{cancelled:()=>b>=2,yieldTask:async()=>{await task();await task();b++;}});
  expect(r1.terminalReason).toBe('CANCELLED');expect(r2.terminalReason).toBe('CANCELLED');
  expect(r1.trace?.counts).toEqual(r2.trace?.counts);
  expect(r1.trace?.states).toEqual(r2.trace?.states);expect(r1.trace?.segments).toEqual(r2.trace?.segments);
  expect(r1.trace?.commandNumbers).toEqual(r2.trace?.commandNumbers);expect(r1.trace?.commandFlags).toEqual(r2.trace?.commandFlags);
 });
 it('unexpected yield rejection preserves a validated accepted prefix',async()=>{
  let yields=0;
  const r=await runLane(laneFixture(),{yieldTask:async()=>{await task();if(++yields===2)throw Error('fixture scheduler failure');}});
  expect(r.terminalReason).toBe('ENGINE_FAULT');expect(r.trace?.counts.acceptedSteps).toBe(128);
 });
 it('invalid resolved header is rejected without a fabricated trace',async()=>{
  const h=laneFixture(),r=await runLane({...h,laneId:'lane-4'});
  expect(r.terminalReason).toBe('ENGINE_FAULT');expect(r.trace).toBeNull();
 });
 it('batch stops after first incomplete lane; no later trajectory is fabricated',async()=>{
  const h=laneFixture({two:true});let calls=0,cancel=false;
  const r=await runResolvedLanes([h,{...h,laneId:'lane-2',runId:'run-2'}],{cancelled:()=>cancel,yieldTask:async()=>{await task();if(++calls===2)cancel=true;}});
  expect(r).toHaveLength(1);expect(r[0]?.laneId).toBe('lane-1');expect(r[0]?.terminalReason).toBe('CANCELLED');
 });
});
