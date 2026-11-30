import {describe,it,expect} from 'vitest';
import type {Result,ExperimentConfig,LaneConfig,GainSpec} from '../../src/core/contracts.js';
import {makePreset,EXPERIMENT_IDS,LESSONS} from '../../src/experiments/presets.js';
import {commitDraft,validateExperimentConfig} from '../../src/experiments/config.js';
import {createPlant} from '../../src/physics/plant.js';
import {discreteDesign} from '../../src/control/gainDesign.js';
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
const preset=(id:ExperimentConfig['experimentId']='EXP-02')=>get(makePreset(id));
const manual=(kp:number,ki:number,kd:number):GainSpec=>({sourceId:'BL.GAIN.MANUAL.1',gains:{kp,ki,kd}});
function lane(i:number,gainSpec:GainSpec,antiWindup:LaneConfig['antiWindup']='CONDITIONAL'):LaneConfig{return {laneId:('lane-'+i) as LaneConfig['laneId'],gainSpec,antiWindup};}
describe('Frozen guided experiment registry',()=>{
 const tuples=[[0,.6,8,0,12],[.55,.6,8,1.5,12],[.55,.6,0,1.5,12],[.8,.6,25,5,2],[.55,.6,25,5,4],[.55,.6,8,1.5,12],[.8,.6,8,0,12]];
 for(const [i,id] of EXPERIMENT_IDS.entries())it(id+' physical defaults and immutable admission',()=>{
  const c=preset(id),[m,h,a,d,cap]=tuples[i]!;
  expect([c.plant.mpKg,c.plant.hM,c.theta0Rad,c.disturbanceNm,c.capNm]).toEqual([m,h,a!*(Math.PI/180),d,cap]);
  expect(c.tsUs).toBe(5000);expect(c.hmaxUs).toBe(1000);expect(c.horizonUs).toBe(8000000);
  expect(c.seed).toBeNull();expect(c.overrides).toEqual([]);expect(validateExperimentConfig(c).ok).toBe(true);
  expect(Object.isFrozen(c)).toBe(true);expect(Object.isFrozen(c.lanes)).toBe(true);expect(Object.isFrozen(c.lanes[0]?.gainSpec)).toBe(true);
  expect(preset(id)).not.toBe(c);expect(LESSONS[id].question.length).toBeGreaterThan(10);
 });
 it('unrounded P PI PD PID nominal gain decomposition',()=>{
  const c=preset('EXP-01'),g=get(discreteDesign(get(createPlant(c.plant)),5000)).gains;
  expect(c.comparisonFactor).toBe('MANUAL_GAINS');
  expect(c.lanes.map(l=>l.gainSpec)).toEqual([manual(g.kp,0,0),manual(g.kp,g.ki,0),manual(g.kp,0,g.kd),manual(g.kp,g.ki,g.kd)]);
  const changed=get(commitDraft({...c,tsUs:50000}));expect(changed.lanes).toEqual(c.lanes);expect(changed.overrides).toEqual(['/tsUs']);
 });
 it('ordered four principal gain sources, three modes and three digital comparators',()=>{
  const p=preset();expect(p.lanes.map(l=>l.gainSpec.sourceId)).toEqual(['BL.GAIN.NOMINAL.1','BL.GAIN.FIXED_MINIMAX.1','BL.GAIN.SCHEDULED.1','BL.GAIN.ML.1']);
  expect(preset('EXP-05').lanes.map(l=>l.antiWindup)).toEqual(['NONE','CONDITIONAL','BACK_CALCULATION']);
  expect(preset('EXP-07').lanes.map(l=>l.gainSpec.sourceId)).toEqual(p.lanes.slice(0,3).map(l=>l.gainSpec.sourceId));
  expect({...preset('EXP-06'),experimentId:'EXP-02'}).toEqual(p);
 });
});
describe('Strict public configuration and override admission',()=>{
 it('sorted canonical leaf pointers and restored fields',()=>{
  const p=preset(),c=get(commitDraft({...p,plant:{...p.plant,mpKg:.8,hM:.3},capNm:2,lanes:p.lanes.slice(0,3),tsUs:10000}));
  expect(c.overrides).toEqual(['/capNm','/lanes','/plant/hM','/plant/mpKg','/tsUs']);
  expect(validateExperimentConfig(c).ok).toBe(true);
  expect(validateExperimentConfig({...c,overrides:[]}).ok).toBe(false);
  expect(validateExperimentConfig({...c,overrides:[...c.overrides].reverse()}).ok).toBe(false);
  expect(get(commitDraft({...c,capNm:p.capNm})).overrides).not.toContain('/capNm');
 });
 it('zero normalization and no string coercion',()=>{
  const p=preset('EXP-03'),c=get(commitDraft({...p,theta0Rad:-0}));
  expect(Object.is(c.theta0Rad,-0)).toBe(false);expect(c.overrides).toEqual([]);
  expect(commitDraft({...p,capNm:'12'}).ok).toBe(false);
 });
 it('ML sampling incompatibility does not remove lane',()=>{
  const p=preset();expect(commitDraft({...p,tsUs:10000}).ok).toBe(false);expect(p.lanes).toHaveLength(4);
 });
 it('distinct gain sources allowed even when resolved gains could coincide',()=>{
  const p=preset(),c=get(commitDraft({...p,plant:{...p.plant,mpKg:0},lanes:[lane(1,{sourceId:'BL.GAIN.NOMINAL.1'}),lane(2,{sourceId:'BL.GAIN.SCHEDULED.1'})]}));
  expect(c.lanes).toHaveLength(2);
 });
 it('single manual lane requires GAIN_SOURCE; duplicate source rejected',()=>{
  const p=preset(),l=lane(1,manual(10,0,1));
  expect(commitDraft({...p,lanes:[l]}).ok).toBe(true);
  expect(commitDraft({...p,comparisonFactor:'MANUAL_GAINS',lanes:[l]}).ok).toBe(false);
  expect(commitDraft({...p,lanes:[l,lane(2,manual(10,0,2))]}).ok).toBe(false);
 });
 it('manual gain comparisons require exact distinct triples and identical mode',()=>{
  const p=preset(),base={...p,comparisonFactor:'MANUAL_GAINS',lanes:[lane(1,manual(10,0,1)),lane(2,manual(10,0,2))]};
  expect(commitDraft(base).ok).toBe(true);
  expect(commitDraft({...base,lanes:[base.lanes[0],lane(2,manual(10,0,1))]}).ok).toBe(false);
  expect(commitDraft({...base,lanes:[base.lanes[0],lane(2,manual(10,0,2),'NONE')]}).ok).toBe(false);
 });
 it('anti-windup comparison rejects gain-bit change or duplicate modes',()=>{
  const p=preset(),g=manual(10,5,1),base={...p,comparisonFactor:'ANTI_WINDUP',lanes:[lane(1,g,'NONE'),lane(2,g,'CONDITIONAL')]};
  expect(commitDraft(base).ok).toBe(true);
  expect(commitDraft({...base,lanes:[lane(1,g,'NONE'),lane(2,manual(10+2e-15,5,1),'CONDITIONAL')]}).ok).toBe(false);
  expect(commitDraft({...base,lanes:[lane(1,g,'NONE'),lane(2,g,'NONE')]}).ok).toBe(false);
 });
 it('rejects CI-only sources, extra fields, aliases, wrong IDs and invalid ranges',()=>{
  const p=preset(),l=p.lanes[0]!;
  const invalid=[{...p,lanes:[{...l,gainSpec:{sourceId:'BL.GAIN.MIDPOINT_FIXED.1'}}]},{...p,lanes:[{...l,gainSpec:{sourceId:'BL.GAIN.SIMPLE_REGRESSION.1'}}]},{...p,lanes:[{...l,gainSpec:{...l.gainSpec,gains:{kp:0,ki:0,kd:0}}}]},{...p,lanes:[{...l,laneId:'lane-2'}]},{...p,seed:1},{...p,horizonUs:1},{...p,theta0Rad:1},{...p,disturbanceNm:NaN},{...p,plant:{...p.plant,mpKg:.81}},{...p,extra:true}];
  for(const c of invalid)expect(commitDraft(c).ok).toBe(false);
 });
 it('rejects accessor, sparse array and nonplain input without invoking getter',()=>{
  const p=preset();let called=false;
  const x={...p};Object.defineProperty(x,'capNm',{enumerable:true,get(){called=true;return 12;}});
  expect(commitDraft(x).ok).toBe(false);expect(called).toBe(false);
  const sparse=Array(2);sparse[0]=p.lanes[0];expect(commitDraft({...p,lanes:sparse}).ok).toBe(false);
  expect(commitDraft(Object.assign(Object.create({}),p)).ok).toBe(false);
 });
});
