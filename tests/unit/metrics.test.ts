import {describe,it,expect} from 'vitest';
import type {Result,RunHeader,TerminalReason,Segment} from '../../src/core/contracts.js';
import {makePreset} from '../../src/experiments/presets.js';
import {createPlant} from '../../src/physics/plant.js';
import {commonWindow,numericWindows,timingEligibility,unavailableTiming,makeWindow} from '../../src/analysis/windows.js';
import type {WindowTrace} from '../../src/analysis/windows.js';
import {acceptedOverlap,gauss4,NeumaierSum,nonnegative,coveredFraction} from '../../src/analysis/quadrature.js';
import {nextUp} from '../../src/runtime/roots.js';
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
// Policy-only metadata fixture. It is not admitted numerical evidence.
function policy(reason:TerminalReason,tS:number,d=1,laneId:RunHeader['laneId']='lane-1',hash='a'.repeat(64)):WindowTrace{
 const config={...get(makePreset('EXP-02')),disturbanceNm:d};
 return {header:{schemaId:'BL.TRACE.1',schemaVersion:'1.0.0',requestId:'policy',runId:laneId,laneId,requestHash:hash,reproductionHash:hash,resolvedExperiment:{config,plantDefinition:get(createPlant(config.plant)),resolvedLanes:[],artifactManifestSha256:hash,engineBuildId:hash},units:{},profileIds:{}},terminal:{reason,tS,lastState:[0,0],diagnostic:null,event:null}};
}
describe('Observed, intended and comparison-window policy',()=>{
 it('full completion has O F POST; single lane never emits C',()=>{
  const t=policy('HORIZON_REACHED',8);const r=numericWindows(t,[t]);
  expect(r.map(w=>[w.windowId,w.status,w.window?.durationS])).toEqual([['O','VALID',8],['F','VALID',8],['POST','VALID',5.25]]);
 });
 it('threshold at horizon still censors F and POST',()=>{
  const t=policy('TILT_LIMIT',8);const r=numericWindows(t,[t]);
  expect(r[1]?.status).toBe('CENSORED');expect(r[1]?.window?.endS).toBe(8);
  expect(r[2]?.status).toBe('CENSORED');expect(timingEligibility(t).initial.status).toBe('ELIGIBLE');
 });
 it('threshold before pulse censors initial; later threshold preserves initial eligibility',()=>{
  expect(timingEligibility(policy('TILT_LIMIT',2.499)).initial.status).toBe('CENSORED');
  expect(timingEligibility(policy('TILT_LIMIT',2.5)).initial.status).toBe('ELIGIBLE');
  expect(timingEligibility(policy('TILT_LIMIT',7)).recovery.status).toBe('CENSORED');
 });
 it('zero pulse is not applicable even with incomplete prefix',()=>{
  const t=policy('CANCELLED',0,0);const r=numericWindows(t,[t]);
  expect(r[0]?.window?.durationS).toBe(0);expect(r[0]?.status).toBe('VALID');expect(r[0]?.diagnostic).not.toBeNull();
  expect(r[1]?.status).toBe('UNAVAILABLE');expect(r[2]?.status).toBe('NOT_APPLICABLE');expect(r[2]?.window).toBeNull();
  const e=timingEligibility(t);expect(e.initial.status).toBe('UNAVAILABLE');expect(get(unavailableTiming('POST',e.recovery)).valueS).toBeNull();
 });
 it('eligible timing cannot be fabricated by window selection',()=>{
  const e=timingEligibility(policy('HORIZON_REACHED',8));expect(unavailableTiming('INITIAL',e.initial).ok).toBe(false);
 });
 it('common window requires all selected valid positive physical outcomes',()=>{
  const a=policy('HORIZON_REACHED',8),b=policy('TILT_LIMIT',.7,1,'lane-2');
  expect(commonWindow([a,b])).toEqual(makeWindow('C',0,.7));
  expect(numericWindows(a,[a,b])[2]?.status).toBe('VALID');
  for(const selection of [[a],[a,null],[a,a],[a,policy('CANCELLED',7,1,'lane-2')],[a,policy('TILT_LIMIT',0,1,'lane-2')],[a,policy('HORIZON_REACHED',8,1,'lane-2','b'.repeat(64))]])expect(commonWindow(selection)).toBeNull();
 });
 it('incomplete comparison keeps C unavailable without auto-subset',()=>{
  const a=policy('HORIZON_REACHED',8),b=policy('TILT_LIMIT',1,1,'lane-2');
  expect(numericWindows(a,[a,b,null])[2]).toMatchObject({windowId:'C',status:'UNAVAILABLE',window:null});
 });
});
const s:Segment={t0S:1,t1S:1.0005,trialDtS:.001,qEnd:.5,x0:[0,0],x1Trial:[1,1],f0:[0,0],f1:[0,0],commandIndex:0,dNm:0};
describe('Original-trial overlap and compensated GL4',()=>{
 it('partial terminal interval uses qEnd, not refitted duration',()=>{
  const a=get(acceptedOverlap(s,makeWindow('O',1,1.0005)))!;
  expect(a.qL).toBe(0);expect(a.qR).toBe(.5);expect(a.durationS).toBe(.0005);
  const b=get(acceptedOverlap(s,makeWindow('O',1.00025,1.001)))!;
  expect(b.qL).toBeCloseTo(.25,10);expect(b.qR).toBe(.5);
  expect(get(gauss4(b.trialDtS,b.qL,b.qR,q=>q))).toBeCloseTo(.001*(.25-.0625)/2,13);
 });
 it('disjoint and exact touching windows contribute no overlap',()=>{
  expect(get(acceptedOverlap(s,makeWindow('O',0,1)))).toBeNull();
  expect(get(acceptedOverlap(s,makeWindow('O',1.0005,2)))).toBeNull();
 });
 for(let degree=0;degree<=7;degree++)it('GL4 integrates monomial degree '+degree,()=>{
  expect(get(gauss4(.001,.125,.75,q=>q**degree))).toBeCloseTo(.001*(.75**(degree+1)-.125**(degree+1))/(degree+1),15);
 });
 it('positive one-ULP interval cannot silently become zero',()=>{expect(gauss4(.001,.5,nextUp(.5),()=>1).ok).toBe(false);expect(get(gauss4(.001,.5,.5,()=>{throw Error('must not evaluate');}))).toBe(0);});
 it('compensated sum retains cancellation residue',()=>{const n=new NeumaierSum();n.add(1e16);n.add(1);n.add(-1e16);expect(n.value()).toBe(1);});
 it('rejects nonfinite arithmetic, invalid fractions and uncovered windows',()=>{
  expect(gauss4(.001,0,1,()=>Infinity).ok).toBe(false);expect(get(nonnegative(-1e-13))).toBe(0);expect(nonnegative(-1e-11).ok).toBe(false);
  expect(coveredFraction(1,0,true).ok).toBe(false);expect(coveredFraction(1,1,false).ok).toBe(false);expect(coveredFraction(1.01,1,true).ok).toBe(false);
  expect(get(coveredFraction(1+1e-13,1,true))).toBe(1);
 });
});


import {METRIC_REGISTRY} from '../../src/core/contracts.js';
import type {State,CommandInterval,PidTransaction} from '../../src/core/contracts.js';
import {computeWindow} from '../../src/analysis/metrics.js';
import {analyzeTimingSegments,bandPartition} from '../../src/analysis/timing.js';
import {ANGLE_BAND_RAD,RATE_BAND_RAD_S} from '../../src/analysis/windows.js';
import {denseFromSegment,evaluateDense} from '../../src/runtime/dense.js';
import {realRoots,sameCertifiedRoot,compareRootToDwell,RootPartitionProof} from '../../src/runtime/roots.js';

function linear(t0S:number,t1S:number,a:State,b:State):Segment{
 const dt=t1S-t0S,rate:State=[(b[0]-a[0])/dt,(b[1]-a[1])/dt];
 return {t0S,t1S,trialDtS:dt,qEnd:1,x0:a,x1Trial:b,f0:rate,f1:rate,commandIndex:0,dNm:.5};
}
function command(end=1,raw=3,applied=2):CommandInterval{
 const transaction:PidTransaction={observation:{timeUs:0,thetaRad:0,omegaRadS:0,sensorProfileId:'BL.SENSOR.IDEAL_SAMPLE.1'},gains:{kp:0,ki:0,kd:0},errorRad:0,pNm:0,iNm:0,dNm:0,rawNm:raw,appliedNm:applied,capNm:2,xIBeforeNm:0,deltaProposedNm:0,xINextProposedNm:0,clipped:Math.abs(raw)>2,atLimit:Math.abs(applied)===2,branch:'INTEGRAL_DISABLED',antiWindup:'CONDITIONAL'};
 return {t0S:0,t1S:end,transaction,nextStateCommitted:false};
}
const plant=get(createPlant(get(makePreset('EXP-01')).plant));
describe('Dense mathematical metric oracle fixtures',()=>{
 it('all 21 metrics against independent linear polynomial integrals',async()=>{
  const A=1/128,B=1/32,s=linear(0,1,[A,B],[-A,-B]);
  const result=get(await computeWindow({plant,segments:[s],commands:[command()],stateAt:t=>[A*(1-2*t),B*(1-2*t)]},makeWindow('O',0,1)));
  const expected:Record<string,number>={peak_angle:A,final_angle:-A,final_rate:-B,iae:A/2,ise:A*A/3,itae:A/4,rms_angle:A/Math.sqrt(3),rms_rate:B/Math.sqrt(3),band_time_fraction:1,peak_raw_torque:3,peak_applied_torque:2,torque_squared_integral:4,torque_rms:2,clipped_duration:1,clipped_fraction:1,at_limit_duration:1,actuator_work_signed:0,actuator_work_absolute:B,disturbance_work_signed:0,damping_loss:plant.dampingNmSRad*B*B/3,energy_balance_residual:plant.dampingNmSRad*B*B/3};
  expect(result.size).toBe(21);
  for(const [id] of METRIC_REGISTRY){const r=result.get(id);expect(r?.status,id+' '+r?.diagnostic).toBe('VALID');expect(r?.value,id).toBeCloseTo(expected[id]!,10);}
 });
 it('singleton exact zero and null semantics',async()=>{
  const r=get(await computeWindow({plant,segments:[],commands:[],stateAt:()=>[.1,.2]},makeWindow('O',0,0)));
  expect(r.get('peak_angle')?.value).toBe(.1);expect(r.get('final_rate')?.value).toBe(.2);expect(r.get('iae')?.value).toBe(0);
  expect(r.get('energy_balance_residual')?.value).toBe(0);expect(r.get('rms_angle')).toMatchObject({status:'UNAVAILABLE',value:null});expect(r.get('peak_raw_torque')?.value).toBeNull();
 });
 it('stationary extrema and accepted partial trial, not trial endpoint',async()=>{
  const s:Segment={t0S:0,t1S:.75,trialDtS:1,qEnd:.75,x0:[0,0],x1Trial:[0,0],f0:[1,0],f1:[-1,0],commandIndex:0,dNm:0};
  const d=get(denseFromSegment(s));const r=get(await computeWindow({plant,segments:[s],commands:[command(.75,2,2)],stateAt:t=>get(evaluateDense(d,t))},makeWindow('O',0,.75)));
  expect(r.get('peak_angle')?.value).toBeCloseTo(.25,12);expect(r.get('final_angle')?.value).toBeCloseTo(.1875,12);
  expect(r.get('iae')?.value).toBeCloseTo(.75**2/2-.75**3/3,12);
  expect(r.get('clipped_duration')?.value).toBe(0);expect(r.get('at_limit_duration')?.value).toBe(.75);
 });
 it('cancellation and missing coverage fail without partial values',async()=>{
  const s=linear(0,1,[0,0],[0,0]),input={plant,segments:[s],commands:[command()],stateAt:()=>[0,0] as State};
  const r=await computeWindow(input,makeWindow('O',0,1),{cancelled:()=>true});expect(r.ok).toBe(false);if(!r.ok)expect(r.code).toBe('CANCELLED');
  expect((await computeWindow({...input,commands:[]},makeWindow('O',0,1))).ok).toBe(false);
 });
});
describe('Certified sustained closed-band entry',()=>{
 const alpha=ANGLE_BAND_RAD,beta=RATE_BAND_RAD_S;
 it('constant equality is in band for entire intended window',()=>{
  const s=linear(0,1,[alpha,beta],[alpha,beta]);const result=analyzeTimingSegments([s],makeWindow('INITIAL',0,1));
  expect(result).toMatchObject({status:'SETTLED',valueS:0});
 });
 it('exact root dwell equality passes, shortened observation fails',()=>{
  const s=linear(0,1,[alpha+1/128,0],[alpha-1/128,0]);
  expect(get(denseFromSegment(s)).theta).toEqual([alpha+1/128,-1/64,0,0]);
  expect(analyzeTimingSegments([s],makeWindow('INITIAL',0,1))).toMatchObject({status:'SETTLED',valueS:.5});
  expect(analyzeTimingSegments([s],makeWindow('INITIAL',0,.999999))).toMatchObject({status:'NOT_SETTLED',valueS:null});
 });
 it('post time relative to pulse end',()=>{
  const s=linear(2.75,3.75,[alpha+1/128,0],[alpha-1/128,0]);
  expect(analyzeTimingSegments([s],makeWindow('POST',2.75,3.75))).toMatchObject({status:'RECOVERED',valueS:.5});
 });
 it('earlier dwell cannot survive a later exit',()=>{
  const a=linear(0,.75,[0,0],[0,0]),b=linear(.75,1,[0,0],[2*alpha,0]);
  expect(analyzeTimingSegments([a,b],makeWindow('INITIAL',0,1))).toMatchObject({status:'NOT_SETTLED',valueS:null});
 });
 it('simultaneous angle/rate crossing requires proven common root',()=>{
  const s=linear(0,1,[alpha+1/128,beta+1/32],[alpha-1/128,beta-1/32]),d=get(denseFromSegment(s)),o=get(acceptedOverlap(s,makeWindow('O',0,1)))!;
  expect(d.theta).toEqual([alpha+1/128,-1/64,0,0]);expect(d.omega).toEqual([beta+1/32,-1/16,0,0]);
  const p=get(bandPartition(d,o));expect(p.cuts).toHaveLength(3);expect(p.insideDurationS).toBe(.5);
 });
 it('exact common irrational root and distinct nearby root are distinguished',()=>{
  const a=get(realRoots([-.5,0,1])).roots[0]!,b=get(realRoots([-1,0,2])).roots[0]!,c=get(realRoots([-.500000000001,0,1])).roots[0]!;
  expect(sameCertifiedRoot(a,b)).toBe(true);expect(sameCertifiedRoot(a,c)).toBe(false);
  const q=get(realRoots([-.5,1])).roots[0]!;expect(compareRootToDwell(q,0,1,1,.5)).toBe(0);
 });
});

describe('Retained certificate partition budgets',()=>{
 it('separates two distinct initially overlapping cubic-root enclosures',()=>{
  const a=get(realRoots([-.5,0,1],{timeToleranceS:1e-5,residualTolerance:1e-4})).roots[0]!;
  const b=get(realRoots([-.500000001,0,1],{timeToleranceS:1e-5,residualTolerance:1e-4})).roots[0]!;
  expect(a.hiQ).toBeGreaterThanOrEqual(b.loQ);
  const p=new RootPartitionProof().order([{root:b,owners:[1]},{root:a,owners:[0]}],0,1);
  expect(p.map(x=>x.owners)).toEqual([[0],[1]]);expect(p[0]!.root.hiQ).toBeLessThan(p[1]!.root.loQ);
 });
 it('rejects distinct rational roots with touching outward enclosures',()=>{
  const a=get(realRoots([-1,3])).roots[0]!,b=get(realRoots([-1,nextUp(3)])).roots[0]!;
  expect(()=>new RootPartitionProof().order([{root:a,owners:[0]},{root:b,owners:[1]}],0,1)).toThrow();
 });
 it('compares cutoff inside an approximate enclosure using exact root count',()=>{
  const a=get(realRoots([-.5,0,1],{timeToleranceS:1e-5,residualTolerance:1e-4})).roots[0]!;
  expect(compareRootToDwell(a,0,1,.7071068+.5,.5)).toBe(-1);
  expect(compareRootToDwell(a,0,1,.7071067+.5,.5)).toBe(1);
 });
});


import {analyzeTrace} from '../../src/analysis/metrics.js';
import {commitDraft} from '../../src/experiments/config.js';
import {runLane} from '../../src/runtime/runLane.js';
import {analyzeStability} from '../../src/control/stability.js';
import type {ResolvedGain} from '../../src/core/contracts.js';
function runtimeHeader(angle:number,d:number):RunHeader{
 const h=policy('HORIZON_REACHED',8,d).header;
 const gains={kp:0,ki:0,kd:0};
 const config=get(commitDraft({...h.resolvedExperiment.config,theta0Rad:angle,tsUs:50000,lanes:[{laneId:'lane-1',gainSpec:{sourceId:'BL.GAIN.MANUAL.1',gains},antiWindup:'CONDITIONAL'}]}));
 const p=get(createPlant(config.plant));
 const gain:ResolvedGain={sourceId:'BL.GAIN.MANUAL.1',gains,targetId:null,targetVersion:null,designMpKg:null,designHM:null,designScale:null,designArtifactSha256:null,modelArtifactSha256:null,admissibility:'ACCEPTED'};
 return {...h,resolvedExperiment:{...h.resolvedExperiment,config,plantDefinition:p,resolvedLanes:[{laneId:'lane-1',gain,antiWindup:'CONDITIONAL',stability:get(analyzeStability(p,gains,50000))}]}};
}
describe('Analysis over admitted closed-loop traces',()=>{
 it('full exact equilibrium preserves local instability and completes all eligible metrics',async()=>{
  const run=await runLane(runtimeHeader(0,0));expect(run.terminalReason).toBe('HORIZON_REACHED');
  const trace=run.trace;if(!trace)throw Error(run.executionDiagnostic??'No equilibrium trace');
  const a=await analyzeTrace(trace,[trace]);expect(a.analysisStatus,a.analysisDiagnostic??'').toBe('COMPLETE');
  expect(a.metrics).toHaveLength(63);
  expect(a.initialSettling).toMatchObject({status:'SETTLED',valueS:0});expect(a.recovery?.status).toBe('NOT_APPLICABLE');
  for(const m of a.metrics.filter(m=>m.windowId==='O'||m.windowId==='F')){
   expect(m.status,m.id+' '+m.diagnostic).toBe('VALID');expect(m.value).toBe(m.id==='band_time_fraction'?1:0);
  }
 },120000);
 it('physical tilt retains observed metrics but censors F and recovery',async()=>{
  const run=await runLane(runtimeHeader(25*Math.PI/180,1));expect(run.terminalReason).toBe('TILT_LIMIT');
  const trace=run.trace;if(!trace)throw Error(run.executionDiagnostic??'No tilt trace');
  const a=await analyzeTrace(trace,[trace]);expect(a.initialSettling?.status).toBe('CENSORED');expect(a.recovery?.status).toBe('CENSORED');
  expect(a.metrics.filter(m=>m.windowId==='F'||m.windowId==='POST').every(m=>m.status==='CENSORED'&&m.value===null)).toBe(true);
  expect(a.metrics.find(m=>m.windowId==='O'&&m.id==='final_angle')?.value).toBeCloseTo(Math.PI/2,8);
  const stopped=await analyzeTrace(trace,[trace],{cancelled:()=>true});
  expect(stopped.analysisStatus).toBe('INCOMPLETE');expect(stopped.metrics).toEqual([]);
 },60000);
});


// Wave 5E: actual Python-generated symbolic oracle; generated file is evidence,
// not a tracked golden snapshot. Mandatory in the dedicated CI parity step.
import metricFixture from '../fixtures/reference.json';
type OracleRow={status:string;value:number|null};
type OracleCase={name:string;segments:Segment[];commands:{t0:number;t1:number;raw:number;applied:number;clipped:boolean;at_limit:boolean}[];start:number;end:number;kind:'INITIAL'|'POST';state:State|null;mp:number;height:number;metrics:Record<string,OracleRow>;timing:{status:string;valueS:number|null}|null};
const metricOracle=metricFixture as unknown as {schema:string;sourceSha256:string;cases:OracleCase[]};
describe.skipIf(metricOracle.schema!=='BL.METRIC.ORACLE.CANDIDATE.1')('Independent symbolic Python metric parity',()=>{
 it('generated fixture has exact case count and identity',()=>{
  expect(metricOracle.schema).toBe('BL.METRIC.ORACLE.CANDIDATE.1');expect(metricOracle.sourceSha256).toMatch(/^[0-9a-f]{64}$/);expect(metricOracle.cases).toHaveLength(15);
  expect(new Set(metricOracle.cases.map(c=>c.name)).size).toBe(15);
 });
 for(const c of (metricOracle.schema==='BL.METRIC.ORACLE.CANDIDATE.1'?metricOracle.cases:[]))it(c.name,async()=>{
   const cmds=c.commands.map(x=>{const v=command(x.t1,x.raw,x.applied);return {...v,t0S:x.t0,transaction:{...v.transaction,clipped:x.clipped,atLimit:x.at_limit}};});
   const p=get(createPlant({modelId:'BL.PENDULUM.FIXED_PIVOT.1',modelVersion:'1.0.0',mpKg:c.mp,hM:c.height}));
   const stateAt=(t:number):State=>{
    if(c.state)return c.state;
    const s=c.segments.find(x=>x.t0S<=t&&t<=x.t1S);if(!s)throw Error('Missing oracle segment');
    return get(evaluateDense(get(denseFromSegment(s)),t===s.t0S?0:t===s.t1S?s.qEnd:(t-s.t0S)/s.trialDtS));
   };
   const result=get(await computeWindow({plant:p,segments:c.segments,commands:cmds,stateAt},makeWindow('O',c.start,c.end),{yieldTask:async()=>{}}));
   for(const [id] of METRIC_REGISTRY){
    const expected=c.metrics[id]!,actual=result.get(id);expect(actual?.status,c.name+' '+id+' '+actual?.diagnostic).toBe(expected.status);
    if(expected.value===null)expect(actual?.value,c.name+' '+id).toBeNull();
    else expect(Math.abs(actual!.value!-expected.value),c.name+' '+id).toBeLessThanOrEqual(Math.max(1e-9,1e-8*Math.abs(expected.value)));
   }
   if(c.timing){const t=analyzeTimingSegments(c.segments,makeWindow(c.kind,c.start,c.end));expect(t.status,c.name+' timing '+t.diagnostic).toBe(c.timing.status);
    if(c.timing.valueS===null)expect(t.valueS).toBeNull();else expect(Math.abs(t.valueS!-c.timing.valueS),c.name+' timing').toBeLessThanOrEqual(1e-8);
   }
   console.info('BL_METRIC_ORACLE_CASE '+JSON.stringify({name:c.name,metrics:21,timing:c.timing?.status??null}));
 },120000);
});
