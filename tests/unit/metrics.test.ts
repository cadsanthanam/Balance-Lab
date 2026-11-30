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
