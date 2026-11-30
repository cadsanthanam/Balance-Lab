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


import {beforeAll} from 'vitest';
import type {ExperimentResult,ResolvedExperiment,ResolvedGain,RunHeader,LaneResult,LaneId,MetricValue,TimingOutcome} from '../../src/core/contracts.js';
import {METRIC_REGISTRY} from '../../src/core/contracts.js';
import {canonicalSha256} from '../../src/core/sha256.js';
import {analyzeStability} from '../../src/control/stability.js';
import {runLane} from '../../src/runtime/runLane.js';
import {analyzeTrace} from '../../src/analysis/metrics.js';
import {prepareSubset,deriveSubset,validateComparisonFairness,evidenceIdentity,relativeDifference,timingDifference} from '../../src/analysis/comparison.js';
const identityLimits={maxBytes:131072,maxDepth:32,maxTokens:32768,maxTokenChars:16384,maxContainerEntries:2048};
const hash=(v:unknown)=>get(canonicalSha256(v,identityLimits));
const build='a'.repeat(64),artifact='b'.repeat(64);
async function original(angle:number,count:2|4):Promise<ExperimentResult>{
 const config=get(commitDraft({...preset('EXP-01'),theta0Rad:angle,tsUs:50000,lanes:Array.from({length:count},(_,i)=>lane(i+1,manual(i,0,0)))}));
 const plantDefinition=get(createPlant(config.plant));
 const resolvedLanes=config.lanes.map(l=>{
  if(l.gainSpec.sourceId!=='BL.GAIN.MANUAL.1')throw Error('Fixture must use manual gains');
  const gain:ResolvedGain={sourceId:'BL.GAIN.MANUAL.1',gains:l.gainSpec.gains,targetId:null,targetVersion:null,designMpKg:null,designHM:null,designScale:null,designArtifactSha256:null,modelArtifactSha256:null,admissibility:'ACCEPTED'};
  return {laneId:l.laneId,gain,antiWindup:l.antiWindup,stability:get(analyzeStability(plantDefinition,gain.gains,config.tsUs))};
 });
 const resolvedExperiment:ResolvedExperiment={config,plantDefinition,resolvedLanes,artifactManifestSha256:artifact,engineBuildId:build};
 const requestId='comparison-'+count,requestHash=hash({config,engineBuildId:build,artifactManifestSha256:artifact}),reproductionHash=hash(resolvedExperiment);
 const lanes:LaneResult[]=[];
 for(const [i,r] of resolvedLanes.entries()){
  const header:RunHeader={schemaId:'BL.TRACE.1',schemaVersion:'1.0.0',requestId,runId:requestId+':'+r.laneId,laneId:r.laneId,requestHash,reproductionHash,resolvedExperiment,units:{},profileIds:{}};
  const run=i===3?null:await runLane(header,{cancelled:()=>i===2});
  if(i<2&&(!run?.trace||run.executionStatus!=='TERMINATED'))throw Error(run?.executionDiagnostic??'Fixture physical outcome missing');
  lanes.push({laneId:r.laneId,preflight:{status:'ACCEPTED',code:null,detail:null,mlReason:null,predictedGains:null,stability:r.stability,resolvedGain:r.gain,rawFeatures:null,canonicalFeatures:null,featureKey:null},executionStatus:run?.executionStatus??'NOT_EXECUTED',terminalReason:run?.terminalReason??null,executionDiagnostic:run?.executionDiagnostic??null,trace:run?.trace??null,stability:r.stability,metrics:[],initialSettling:null,recovery:null,analysisStatus:run?'NOT_RUN':'NOT_APPLICABLE',analysisDiagnostic:null});
 }
 const selected=lanes.map(l=>l.trace);
 for(let i=0;i<lanes.length;i++){
  const l=lanes[i]!;if(l.trace)lanes[i]={...l,...await analyzeTrace(l.trace,selected)};
 }
 return {requestId,requestHash,reproductionHash,config,resolvedExperiment,lanes,comparisonStatus:count===2?'COMPLETE':'INCOMPLETE',diagnostics:[],engineBuildId:build,analysisStatus:count===2?'COMPLETE':'INCOMPLETE',analysisDiagnostic:null};
}
describe('EXP-T13 explicit derived comparison',()=>{
 let mixed:ExperimentResult,complete:ExperimentResult;
 beforeAll(async()=>{mixed=await original(25*Math.PI/180,4);complete=await original(0,2);},180000);
 it('mixed outcomes keep original common rows unavailable; no implicit valid-lane subset',()=>{
  expect(mixed.lanes.map(l=>l.terminalReason)).toEqual(['TILT_LIMIT','TILT_LIMIT','CANCELLED',null]);
  for(const l of mixed.lanes.slice(0,3))expect(l.metrics.filter(m=>m.windowId==='C').every(m=>m.status==='UNAVAILABLE'&&m.value===null)).toBe(true);
  expect(prepareSubset(mixed,['lane-1','lane-3']).ok).toBe(false);
  expect(prepareSubset(mixed,['lane-1','lane-4']).ok).toBe(false);
 });
 it('explicit proper subset orders by original run and hashes canonical identity',()=>{
  const a=get(prepareSubset(mixed,['lane-2','lane-1'])),b=get(prepareSubset(mixed,['lane-1','lane-2']));
  expect(a.laneIds).toEqual(['lane-1','lane-2']);expect(a.subsetId).toBe(b.subsetId);
  expect(a.subsetId).toBe(hash({reproductionHash:mixed.reproductionHash,laneIds:['lane-1','lane-2']}));
  expect(a.commonWindow).toEqual({id:'C',startS:0,endS:Math.min(mixed.lanes[0]!.trace!.terminal.tS,mixed.lanes[1]!.trace!.terminal.tS),durationS:Math.min(mixed.lanes[0]!.trace!.terminal.tS,mixed.lanes[1]!.trace!.terminal.tS)});
 });
 it('C-only analysis preserves every original record and trace object',async()=>{
  const before=mixed.lanes.map(l=>({metrics:l.metrics,trace:l.trace,initial:l.initialSettling}));
  const v=get(await deriveSubset(mixed,['lane-2','lane-1']));
  expect(v.metricsByLane.map(l=>l.laneId)).toEqual(v.laneIds);
  for(const l of v.metricsByLane){expect(l.metrics.map(m=>[m.id,m.unit])).toEqual(METRIC_REGISTRY);expect(l.metrics.every(m=>m.windowId==='C'&&m.window===v.commonWindow)).toBe(true);}
  expect(v.metricsByLane.every(l=>l.metrics.find(m=>m.id==='ise')?.status==='VALID')).toBe(true);
  for(const [i,l] of mixed.lanes.entries()){expect(l.metrics).toBe(before[i]!.metrics);expect(l.trace).toBe(before[i]!.trace);expect(l.initialSettling).toBe(before[i]!.initial);}
  expect(Object.isFrozen(v)).toBe(true);expect(Object.isFrozen(v.metricsByLane)).toBe(true);
 },60000);
 it('rejects singleton, full, duplicate and unknown selections',()=>{
  for(const ids of [['lane-1'],['lane-1','lane-1'],['lane-1','unknown'],['lane-1','lane-2','lane-3','lane-4']])expect(prepareSubset(mixed,ids as LaneId[]).ok).toBe(false);
  expect(prepareSubset(complete,['lane-1','lane-2']).ok).toBe(false);
 });
 it('rejects stale or altered identity even if requested traces exist',()=>{
  for(const source of [{...mixed,reproductionHash:null},{...mixed,requestHash:'0'.repeat(64)},{...mixed,requestId:'other'},{...mixed,config:{...mixed.config,capNm:2}},{...mixed,lanes:[mixed.lanes[1]!,mixed.lanes[0]!,...mixed.lanes.slice(2)]}])expect(prepareSubset(source,['lane-1','lane-2']).ok).toBe(false);
  expect(get(evidenceIdentity(mixed))).toBe(hash({requestId:mixed.requestId,requestHash:mixed.requestHash,reproductionHash:mixed.reproductionHash,engineBuildId:mixed.engineBuildId}));
 });
 it('unadmitted copy and false terminal labels are rejected',()=>{
  const a=mixed.lanes[0]!;
  expect(prepareSubset({...mixed,lanes:[{...a,trace:structuredClone(a.trace)},...mixed.lanes.slice(1)]},['lane-1','lane-2']).ok).toBe(false);
  expect(prepareSubset({...mixed,lanes:[{...a,terminalReason:'HORIZON_REACHED'},...mixed.lanes.slice(1)]},['lane-1','lane-2']).ok).toBe(false);
 });
 it('cancellation returns no partial subset',async()=>{
  const r=await deriveSubset(mixed,['lane-1','lane-2'],{cancelled:()=>true});expect(r).toMatchObject({ok:false,code:'CANCELLED'});
  let stop=false;const second=await deriveSubset(mixed,['lane-1','lane-2'],{cancelled:()=>stop,yieldTask:async()=>{stop=true;}});expect(second).toMatchObject({ok:false,code:'CANCELLED'});
 });
 it('fairness rejects different modes, duplicate manual triples and resolved drift',()=>{
  const config=mixed.config,l=config.lanes[0]!;
  expect(validateComparisonFairness(config,mixed.resolvedExperiment!).ok).toBe(true);
  expect(validateComparisonFairness({...config,lanes:[l,{...config.lanes[1]!,antiWindup:'NONE'}]}).ok).toBe(false);
  expect(validateComparisonFairness({...config,lanes:[l,{...config.lanes[1]!,gainSpec:l.gainSpec}]}).ok).toBe(false);
  const re=mixed.resolvedExperiment!,r=re.resolvedLanes[0]!;
  expect(validateComparisonFairness(config,{...re,resolvedLanes:[{...r,gain:{...r.gain,gains:{kp:1,ki:0,kd:0}}},...re.resolvedLanes.slice(1)]}).ok).toBe(false);
 });
 it('relative difference requires two genuine full-horizon valid metrics; zero reference is null',()=>{
  expect(get(relativeDifference(mixed,'lane-1','lane-2','rms_angle'))).toBeNull();
  expect(get(relativeDifference(complete,'lane-1','lane-2','rms_angle'))).toMatchObject({candidate:0,reference:0,percent:null});
  const alter=(l:LaneResult,value:number,status:MetricValue['status']='VALID'):LaneResult=>({...l,metrics:l.metrics.map(m=>m.id==='rms_angle'&&m.windowId==='F'?{...m,value:status==='VALID'?value:null,status}:m)});
  const a={...complete,lanes:[alter(complete.lanes[0]!,3),alter(complete.lanes[1]!,2)]};
  expect(get(relativeDifference(a,'lane-1','lane-2','rms_angle'))?.percent).toBe(50);
  expect(get(relativeDifference({...a,lanes:[alter(a.lanes[0]!,3,'ANALYSIS_UNAVAILABLE'),a.lanes[1]!]},'lane-1','lane-2','rms_angle'))).toBeNull();
 });
 it('timing compares only matching applicable positive statuses',()=>{
  expect(get(timingDifference(complete,'lane-1','lane-2','INITIAL'))?.differenceS).toBe(0);
  expect(get(timingDifference(complete,'lane-1','lane-2','POST'))).toBeNull();
  const a=complete.lanes[0]!,t:TimingOutcome={...a.initialSettling!,status:'NOT_SETTLED',valueS:null};
  expect(get(timingDifference({...complete,lanes:[{...a,initialSettling:t},complete.lanes[1]!]},'lane-1','lane-2','INITIAL'))).toBeNull();
 });
});
