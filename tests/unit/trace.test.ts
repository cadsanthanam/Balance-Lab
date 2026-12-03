import {describe,it,expect} from 'vitest';
import type {Result,RunHeader,State,Segment,PidTransaction,TraceStore,ExperimentConfig,ResolvedGain,Terminal} from '../../src/core/contracts.js';
import {createPlant,derivative} from '../../src/physics/plant.js';
import {observe} from '../../src/physics/sensors.js';
import {disturbanceAtTick} from '../../src/physics/disturbance.js';
import {stepPid} from '../../src/control/pid.js';
import {rk4Step} from '../../src/runtime/rk4.js';
import {nextStep} from '../../src/runtime/schedule.js';
import {analyzeStability} from '../../src/control/stability.js';
import {TraceBuilder,validateTrace,validateTraceCooperative,sampleAt,pageStates,pageCommands,readSegment} from '../../src/runtime/traceStore.js';
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
const ZERO:State=[0,0],HASH='0'.repeat(64);
function fixture(tsUs:ExperimentConfig['tsUs']=5000,disturbanceNm=0):RunHeader{
 const plant=get(createPlant({modelId:'BL.PENDULUM.FIXED_PIVOT.1',modelVersion:'1.0.0',mpKg:0,hM:.6}));
 const gains={kp:8.7318,ki:5.184,kd:1.288};
 const config:ExperimentConfig={schemaId:'BL.RUN_CONFIG.1',schemaVersion:'1.0.0',experimentId:'EXP-01',experimentVersion:'1.0.0',overrides:[],comparisonFactor:'GAIN_SOURCE',plant:plant.config,theta0Rad:0,disturbanceNm,capNm:10,tsUs,hmaxUs:1000,horizonUs:8000000,seed:null,lanes:[{laneId:'lane-1',gainSpec:{sourceId:'BL.GAIN.MANUAL.1',gains},antiWindup:'CONDITIONAL'}],runtimeId:'BL.RUNTIME.SAMPLE_HOLD_RK4.1',runtimeVersion:'1.0.0',metricsId:'BL.METRICS.DENSE.1',metricsVersion:'1.0.0'};
 const gain:ResolvedGain={sourceId:'BL.GAIN.MANUAL.1',gains,targetId:null,targetVersion:null,designMpKg:null,designHM:null,designScale:null,designArtifactSha256:null,modelArtifactSha256:null,admissibility:'ACCEPTED'};
 return {schemaId:'BL.TRACE.1',schemaVersion:'1.0.0',requestId:'trace-fixture',runId:'trace-fixture-lane',laneId:'lane-1',requestHash:HASH,reproductionHash:HASH,resolvedExperiment:{config,plantDefinition:plant,resolvedLanes:[{laneId:'lane-1',gain,antiWindup:'CONDITIONAL',stability:get(analyzeStability(plant,gains,tsUs))}],artifactManifestSha256:HASH,engineBuildId:HASH},units:{},profileIds:{}};
}
const terminal=(tS:number,lastState:State=ZERO):Terminal=>({reason:'CANCELLED',tS,lastState,diagnostic:'fixture interruption',event:null});
function transaction(h:RunHeader,tUs:number,x:State,integral:number):PidTransaction{
 const r=h.resolvedExperiment,c=r.config,l=r.resolvedLanes[0]!;
 return get(stepPid(get(observe(tUs,x)),{xINm:integral},l.gain.gains,c.tsUs,c.capNm,l.antiWindup));
}
function trial(h:RunHeader,tUs:number,x:State,tx:PidTransaction,index:number):{s:Segment;end:State}{
 const r=h.resolvedExperiment,c=r.config;
 const schedule=get(nextStep(tUs,tx.observation.timeUs+c.tsUs,c.hmaxUs));
 const dNm=get(disturbanceAtTick(tUs,c.disturbanceNm));
 const v=get(rk4Step((a,u,d)=>derivative(r.plantDefinition,a,u,d),x,schedule.dtS,tx.appliedNm,dNm));
 return {s:{t0S:schedule.startS,t1S:schedule.endS,trialDtS:schedule.dtS,qEnd:1,x0:x,x1Trial:v.x1Trial,f0:v.f0,f1:v.f1,commandIndex:index,dNm},end:v.x1Trial};
}
function makeTrace(untilUs=10000,commitFinal=false,h=fixture()):TraceStore{
 const b=new TraceBuilder(h,ZERO);let x:State=ZERO,tx:PidTransaction|null=null,t=0,index=-1,integral=0;
 const c=h.resolvedExperiment.config;
 while(t<untilUs){
  const sample=t%c.tsUs===0;
  if(sample){if(tx)integral=get(b.commitPreviousAtSample(t));tx=transaction(h,t,x,integral);index++;}
  if(!tx)throw Error('Missing fixture command');
  get(b.noteNormalAttempt());const v=trial(h,t,x,tx,index);get(b.append(v.s,v.end,sample?tx:null));t=Math.round(v.s.t1S*1e6);x=v.end;
 }
 if(commitFinal)get(b.commitPreviousAtSample(t));
 return get(b.finalize(terminal(t/1e6,x)));
}
describe('BL.TRACE.COLUMNS.1 accepted prefix',()=>{
 it('singleton cancellation without phantom sample or segment',()=>{
  const b=new TraceBuilder(fixture(),ZERO),t=get(b.finalize(terminal(0)));
  expect(t.states.length).toBe(3);expect(t.segments.length).toBe(0);expect(t.commandNumbers.length).toBe(0);expect(t.commandFlags.length).toBe(0);expect(t.markers).toEqual([]);
  expect(get(sampleAt(t,0))).toEqual({state:[0,0],timeS:0,ended:true,currentCommand:null,currentDisturbanceNm:null,lastApplied:null});
 });
 it('exact compact columns, counts and immutable metadata',()=>{
  const t=makeTrace();
  expect(t.counts).toEqual({acceptedSteps:10,normalAttempts:10,diagnosticSteps:0,investigations:0,stateCount:11,segmentCount:10,commandCount:2});
  expect(t.states.length).toBe(33);expect(t.segments.length).toBe(140);expect(t.commandNumbers.length).toBe(36);expect(t.commandFlags.length).toBe(10);
  expect(t.states.buffer.byteLength).toBe(t.states.byteLength);expect(Object.isFrozen(t.header)).toBe(true);expect(Object.isFrozen(t.markers)).toBe(true);
  expect(t.markers.map(m=>[m.tUs,m.kind])).toEqual([[0,'SAMPLE'],[5000,'SAMPLE']]);
 });
 it('right-held sample boundary and no fictitious terminal command',()=>{
  const t=makeTrace(),a=get(sampleAt(t,.0045)),b=get(sampleAt(t,.005)),end=get(sampleAt(t,.01));
  expect(a.currentCommand?.transaction.observation.timeUs).toBe(0);
  expect(b.currentCommand?.transaction.observation.timeUs).toBe(5000);
  expect(b.state).toEqual([0,0]);expect(b.currentDisturbanceNm).toBe(0);
  expect(end.ended).toBe(true);expect(end.currentCommand).toBeNull();expect(end.currentDisturbanceNm).toBeNull();expect(end.lastApplied?.transaction.observation.timeUs).toBe(5000);
 });
 it('prior integral commitment and terminal proposal not implicitly committed',()=>{
  const t=makeTrace(),commands=get(pageCommands(t,0,100)).records;
  expect(commands.map(c=>c.nextStateCommitted)).toEqual([true,false]);
  expect(commands[1]?.transaction.xIBeforeNm).toBe(commands[0]?.transaction.xINextProposedNm);
 });
 it('commit followed by cancellation without positive next command is preserved',()=>{
  const t=makeTrace(5000,true);expect(t.counts.commandCount).toBe(1);
  expect(get(pageCommands(t,0,1)).records[0]?.nextStateCommitted).toBe(true);expect(t.markers).toHaveLength(1);
 });
 it('failed append does not materialize command or marker',()=>{
  const h=fixture(),b=new TraceBuilder(h,ZERO),tx=transaction(h,0,ZERO,0),v=trial(h,0,ZERO,tx,0);
  get(b.noteNormalAttempt());expect(b.append({...v.s,dNm:1},v.end,tx).ok).toBe(false);
  const t=get(b.finalize(terminal(0)));expect(t.counts.normalAttempts).toBe(1);expect(t.counts.acceptedSteps).toBe(0);expect(t.markers).toEqual([]);
 });
 it('cannot append a command without attempt or commit a command twice',()=>{
  const h=fixture(),b=new TraceBuilder(h,ZERO),tx=transaction(h,0,ZERO,0),v=trial(h,0,ZERO,tx,0);
  expect(b.append(v.s,v.end,tx).ok).toBe(false);expect(b.commitPreviousAtSample(0).ok).toBe(false);
  get(b.noteNormalAttempt());get(b.append(v.s,v.end,tx));
  expect(b.commitPreviousAtSample(1000).ok).toBe(false);
  expect(b.finalize(terminal(.001)).ok).toBe(true);expect(b.noteNormalAttempt().ok).toBe(false);
 });
 it('page boundaries and invalid inputs do not clamp',()=>{
  const t=makeTrace();expect(get(pageStates(t,0,3)).nextOffset).toBe(3);
  expect(get(pageStates(t,10,100)).records).toHaveLength(1);
  expect(get(pageStates(t,Number.MAX_SAFE_INTEGER,100))).toEqual({records:[],totalCount:11,nextOffset:null});
  for(const [o,n] of [[-1,1],[0,0],[0,101],[.5,1]] as const)expect(pageStates(t,o,n).ok).toBe(false);
  for(const q of [-1,NaN,Infinity,.010001])expect(sampleAt(t,q).ok).toBe(false);
  expect(readSegment(t,10).ok).toBe(false);expect(get(readSegment(t,0)).t1S).toBe(.001);
 });
 it('pulse marker order and actual disturbance, independent of sample clock',()=>{
  const t=makeTrace(2751000,false,fixture(50000,.1));
  expect(t.markers.filter(m=>m.tUs===2500000).map(m=>m.kind)).toEqual(['PULSE_START','SAMPLE']);
  expect(t.markers.filter(m=>m.tUs===2750000).map(m=>m.kind)).toEqual(['PULSE_END','SAMPLE']);
  expect(get(sampleAt(t,2.4995)).currentDisturbanceNm).toBe(0);
  expect(get(sampleAt(t,2.5)).currentDisturbanceNm).toBe(.1);
  expect(get(sampleAt(t,2.75)).currentDisturbanceNm).toBe(0);
 });
});
describe('semantic trace ingress rejects corrupted evidence',()=>{
 it('valid structured clone is admitted, unvalidated clone cannot be queried',()=>{
  const t=structuredClone(makeTrace());expect(sampleAt(t,0).ok).toBe(false);
  expect(validateTrace(t).ok).toBe(true);expect(sampleAt(t,0).ok).toBe(true);
 });
 it('wrong widths and detached storage',()=>{
  const t=structuredClone(makeTrace());expect(validateTrace({...t,states:t.states.slice(1)}).ok).toBe(false);
  const b=structuredClone(makeTrace());structuredClone(b.states.buffer,{transfer:[b.states.buffer]});expect(validateTrace(b).ok).toBe(false);
 });
 it('wrong command index, state continuity, derivative, disturbance and proposal',()=>{
  const corruptions:((t:TraceStore)=>void)[]=[
   t=>{t.segments[12]=2;},t=>{t.states[4]=.1;},t=>{t.segments[8]=1;},t=>{t.segments[13]=.1;},t=>{t.commandNumbers[17]=1;},t=>{t.commandFlags[0]=2;},t=>{t.commandFlags[2]=0;}
  ];
  for(const change of corruptions){const t=structuredClone(makeTrace());change(t);expect(validateTrace(t).ok).toBe(false);}
 });
 it('rejects fabricated future marker and inconsistent terminal',()=>{
  const t=structuredClone(makeTrace());
  expect(validateTrace({...t,markers:[...t.markers,{tUs:10000,kind:'SAMPLE',amplitudeNm:null}]}).ok).toBe(false);
  expect(validateTrace({...t,terminal:{...t.terminal,reason:'HORIZON_REACHED'}}).ok).toBe(false);
  expect(validateTrace({...t,terminal:{...t.terminal,lastState:[.01,0]}}).ok).toBe(false);
 });
 it('rejects speculative partial segment and forged integral commitment at non-sample',()=>{
  const t=structuredClone(makeTrace(1000));t.segments[3]=.5;expect(validateTrace(t).ok).toBe(false);
  const u=structuredClone(makeTrace(1000));u.commandFlags[2]=1;expect(validateTrace(u).ok).toBe(false);
 });
});

describe('Wave 9B-C cooperative trace admission',()=>{
 it('shares the complete owner validation, preserves data and yields without partial publication',async()=>{
  const source=makeTrace(300000),a=structuredClone(source),b=structuredClone(source);let yields=0,slices=0;
  expect(sampleAt(a,0).ok).toBe(false);
  const r=await validateTraceCooperative(a,async()=>{yields++;expect(sampleAt(a,0).ok).toBe(false);},()=>true,()=>{slices++;});
  expect(r).toEqual(validateTrace(b));expect(yields).toBe(2);expect(slices).toBe(3);expect(get(sampleAt(a,.3))).toEqual(get(sampleAt(b,.3)));
 });
 it('rejects late corruption and abandoned admission without exposing either trace',async()=>{
  const late=structuredClone(makeTrace(300000));late.segments[(late.counts.segmentCount-1)*14+13]=1;
  const r=await validateTraceCooperative(late,async()=>{});expect(r.ok).toBe(false);expect(r).toEqual(validateTrace(structuredClone(late)));expect(sampleAt(late,0).ok).toBe(false);
  const abandoned=structuredClone(makeTrace(300000));let active=true;
  expect(await validateTraceCooperative(abandoned,async()=>{active=false;},()=>active)).toMatchObject({ok:false,code:'CANCELLED'});expect(sampleAt(abandoned,0).ok).toBe(false);
 });
});
