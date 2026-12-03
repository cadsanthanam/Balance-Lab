/** Independent DOP853 trajectory parity (BL03-R017). Smoke or full generated reference input. */
import {describe,it,expect} from 'vitest';
import fixture from '../fixtures/reference.json';
import type {Result,RunHeader,ExperimentConfig,Gains,ResolvedGain,AntiWindup,TraceStore} from '../../src/core/contracts.js';
import {createPlant,derivative} from '../../src/physics/plant.js';
import {rk4Step} from '../../src/runtime/rk4.js';
import {stepPid} from '../../src/control/pid.js';
import {analyzeStability} from '../../src/control/stability.js';
import {discreteDesign} from '../../src/control/gainDesign.js';
import {searchFixedPeriod} from '../../src/control/fixedDesign.js';
import {runLane} from '../../src/runtime/runLane.js';
import {sampleAt,pageCommands} from '../../src/runtime/traceStore.js';

type ReferenceCommand={tUs:number;raw:number;applied:number;integral:number;next:number;branch:string;clipped:boolean;atLimit:boolean};
type ReferenceResult={reason:'HORIZON_REACHED'|'TILT_LIMIT';time:number;sign:number|null;state:number[];grid:number[][];commands:ReferenceCommand[]};
type HeldReplay={grid:number[][];commands:ReferenceCommand[]};
type ReferenceCase={heldReplay?:HeldReplay;config:{physical:number[];tick:number;source:string;mode:string;gains:number[]};result:ReferenceResult|null;diagnostic?:string;referenceConvergence?:{converged:boolean;referenceSteps:number[];issues:string[]}};
const oracle=fixture as {schema:string;scope:string;period?:number|null;cases:ReferenceCase[]};
const HASH='2'.repeat(64);
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
function header(row:ReferenceCase,hmaxUs:ExperimentConfig['hmaxUs'],index:number):RunHeader{
 const {physical,tick,mode,gains:g}=row.config;
 const [mpKg,hM,theta,d,cap]=physical;
 if(mpKg===undefined||hM===undefined||theta===undefined||d===undefined||cap===undefined||g.length!==3||!g.every(Number.isFinite))throw Error('Invalid oracle physical/gain tuple');
 if(tick!==5000&&tick!==10000&&tick!==25000&&tick!==50000)throw Error('Invalid oracle sample period');
 if(mode!=='CONDITIONAL'&&mode!=='NONE'&&mode!=='BACK_CALCULATION')throw Error('Invalid oracle mode');
 const antiWindup:AntiWindup=mode,gains:Gains={kp:g[0]!,ki:g[1]!,kd:g[2]!};
 const plant=get(createPlant({modelId:'BL.PENDULUM.FIXED_PIVOT.1',modelVersion:'1.0.0',mpKg,hM}));
 const config:ExperimentConfig={schemaId:'BL.RUN_CONFIG.1',schemaVersion:'1.0.0',experimentId:'EXP-01',experimentVersion:'1.0.0',overrides:[],comparisonFactor:'MANUAL_GAINS',plant:plant.config,theta0Rad:theta*Math.PI/180,disturbanceNm:d,capNm:cap,tsUs:tick,hmaxUs,horizonUs:8000000,seed:null,lanes:[{laneId:'lane-1',gainSpec:{sourceId:'BL.GAIN.MANUAL.1',gains},antiWindup}],runtimeId:'BL.RUNTIME.SAMPLE_HOLD_RK4.1',runtimeVersion:'1.0.0',metricsId:'BL.METRICS.DENSE.1',metricsVersion:'1.0.0'};
 // Use exactly the independent gains for trajectory parity; gain design compared separately.
 const gain:ResolvedGain={sourceId:'BL.GAIN.MANUAL.1',gains,targetId:null,targetVersion:null,designMpKg:null,designHM:null,designScale:null,designArtifactSha256:null,modelArtifactSha256:null,admissibility:'ACCEPTED'};
 return {schemaId:'BL.TRACE.1',schemaVersion:'1.0.0',requestId:'oracle-'+index,runId:'oracle-'+index+'-'+hmaxUs,laneId:'lane-1',requestHash:HASH,reproductionHash:HASH,resolvedExperiment:{config,plantDefinition:plant,resolvedLanes:[{laneId:'lane-1',gain,antiWindup,stability:get(analyzeStability(plant,gains,tick))}],artifactManifestSha256:HASH,engineBuildId:HASH},units:{},profileIds:{}};
}
function compareCommands(t:TraceStore,r:ReferenceResult):void{
 const found=new Map<number,ReturnType<typeof getCommands>[number]>();
 for(let offset=0;offset<t.counts.commandCount;offset+=100)for(const c of getCommands(t,offset))found.set(c.transaction.observation.timeUs,c);
 const end=Math.min(t.terminal.tS,r.time);
 for(const expected of r.commands){
  if(expected.tUs/1e6>=end)continue;
  const cmd=found.get(expected.tUs);
  expect(cmd,'missing common command at '+expected.tUs).toBeDefined();
  if(!cmd)throw Error('Missing common command');
  const a=cmd.transaction;
  expect(Math.abs(a.rawNm-expected.raw)).toBeLessThanOrEqual(.02);
  expect(Math.abs(a.appliedNm-expected.applied)).toBeLessThanOrEqual(.02);
  expect(Math.abs(a.xIBeforeNm-expected.integral)).toBeLessThanOrEqual(.002);
  if(Math.abs(Math.abs(expected.raw)-a.capNm)>.02){expect(a.branch).toBe(expected.branch);expect(a.clipped).toBe(expected.clipped);}
 }
}
function getCommands(t:TraceStore,offset:number){return get(pageCommands(t,offset,100)).records;}
// Separate diagnostic-only fixture: collect actual production evidence even when the
// original DOP853 qualification fails. Never report qualification acceptance here.
describe.skipIf(oracle.scope!=='precision-diagnostic')('High-precision production diagnostic',()=>{
 for(const [i,c] of oracle.cases.entries())for(const step of [1000,500,250] as const)it('diagnostic '+i+' h='+step,async()=>{
  if(!c.result||!c.heldReplay)throw Error('Missing diagnostic inputs');
  const r=c.result,h=header(c,step,i),p=h.resolvedExperiment.plantDefinition,g=h.resolvedExperiment.resolvedLanes[0]!.gain.gains,actual=await runLane(h);
  const t=actual.trace;if(!t)throw Error(actual.executionDiagnostic??'Missing trace');
  const grid=r.grid.filter(v=>v[0]!<=t.terminal.tS).map(v=>[v[0]!,...get(sampleAt(t,v[0]!)).state]);
  const commands=[];for(let offset=0;offset<t.counts.commandCount;offset+=100)for(const x of getCommands(t,offset)){
   const a=x.transaction;commands.push({tUs:a.observation.timeUs,theta:a.observation.thetaRad,omega:a.observation.omegaRadS,raw:a.rawNm,applied:a.appliedNm,integral:a.xIBeforeNm,next:a.xINextProposedNm,branch:a.branch,clipped:a.clipped,atLimit:a.atLimit});
  }
  const local=[],transactions=[],replayGrid=c.heldReplay.grid;let heldState:[number,number]=[replayGrid[0]![1]!,replayGrid[0]![2]!];const heldStates=[[0,...heldState]];
  const f=(x:readonly [number,number],u:number,d:number)=>derivative(p,x,u,d);
  for(const cmd of c.heldReplay.commands){
   const tick=cmd.tUs,dist=tick>=2500000&&tick<2750000?c.config.physical[3]!:0,initial=replayGrid[tick/1000]!,end=replayGrid[(tick+50000)/1000]!;
   let x:readonly [number,number]=[initial[1]!,initial[2]!];
   for(let offset=0;offset<50000;offset+=step){
    x=get(rk4Step(f,x,step/1e6,cmd.applied,dist)).x1Trial;
    heldState=[...get(rk4Step(f,heldState,step/1e6,cmd.applied,dist)).x1Trial];
    if((offset+step)%1000===0)heldStates.push([(tick+offset+step)/1e6,...heldState]);
   }
   local.push({tUs:tick,thetaError:Math.abs(x[0]-end[1]!),omegaError:Math.abs(x[1]-end[2]!)});
  }
  for(const cmd of r.commands){
   const s=r.grid[cmd.tUs/1000]!;
   const a=get(stepPid({timeUs:cmd.tUs,thetaRad:s[1]!,omegaRadS:s[2]!,sensorProfileId:'BL.SENSOR.IDEAL_SAMPLE.1'},{xINm:cmd.integral},g,50000,12,'CONDITIONAL'));
   transactions.push({tUs:cmd.tUs,theta:s[1],omega:s[2],integral:cmd.integral,raw:a.rawNm,applied:a.appliedNm,next:a.xINextProposedNm,branch:a.branch,clipped:a.clipped});
  }
  console.info('BL_PRECISION_RESULT '+JSON.stringify({case:i,hmaxUs:step,terminal:t.terminal,grid,commands,heldStates,local,transactions,diagnosticOnly:true,qualificationPass:false}));
  expect(local.length).toBe(160);expect(transactions.length).toBe(160);expect(heldStates.length).toBe(8001);
 },180000);
});
describe.skipIf(oracle.scope==='precision-diagnostic')('Independent scientific reference campaign',()=>{
 it('fixture scope and no missing oracle cases',()=>{
  expect(oracle.schema).toBe('BL.REFERENCE.CANDIDATE.1');
  expect(['smoke','dense-smoke','full','full-shard']).toContain(oracle.scope);
  expect(oracle.cases.length).toBe(oracle.scope==='full'?172:oracle.scope==='full-shard'?43:3);
  if(oracle.scope==='full-shard'){expect([5000,10000,25000,50000]).toContain(oracle.period);expect(oracle.cases.every(c=>c.config.tick===oracle.period)).toBe(true);}
  if(oracle.scope==='full'||oracle.scope==='full-shard'){
   const physical=[[0,.6,8,1.5,12],[.55,.6,8,1.5,12],[.8,.6,25,5,2],[.8,.6,-25,-5,2],[.8,.3,8,-1.5,20],[.55,.6,0,0,12],[0,.6,-8,-1.5,12],[.55,.6,-8,-1.5,12],[.8,.3,-8,1.5,20]];
   const loaded=[physical[1]!,physical[7]!],periods=oracle.scope==='full'?[5000,10000,25000,50000]:[oracle.period];
   const sources=['nominal','minimax','scheduled'];
   const key=(p:number[],tick:number|undefined|null,source:string,mode:string)=>JSON.stringify([p,tick,source,mode]);
   const expected=[...physical.flatMap(p=>periods.flatMap(t=>sources.map(s=>key(p,t,s,'CONDITIONAL')))),...loaded.flatMap(p=>periods.flatMap(t=>sources.flatMap(s=>['NONE','BACK_CALCULATION'].map(m=>key(p,t,s,m))))),...loaded.flatMap(p=>periods.flatMap(t=>['manual-zero','manual-high'].map(s=>key(p,t,s,'CONDITIONAL'))))];
   const observed=oracle.cases.map(c=>key(c.config.physical,c.config.tick,c.config.source,c.config.mode));
   expect(new Set(observed).size).toBe(observed.length);expect(observed).toEqual(expected);
  }
  for(const c of oracle.cases){
   if((oracle.scope==='full'||oracle.scope==='full-shard')&&(c.config.source==='manual-high'||c.result?.reason==='TILT_LIMIT')){
    expect(c.referenceConvergence,'missing independent convergence evidence').toBeDefined();
    expect(c.referenceConvergence?.referenceSteps).toEqual([.00025,.000125]);
    expect(c.referenceConvergence?.converged,c.diagnostic??'independent convergence').toBe(true);
    expect(c.referenceConvergence?.issues).toEqual([]);
   }
   expect(c.result,c.diagnostic??'missing oracle result').not.toBeNull();
  }
 });
 const fixedPeriods=new Set<number>();
 for(const [i,c] of oracle.cases.entries()){
  if(c.config.source==='minimax'&&!fixedPeriods.has(c.config.tick)){
   fixedPeriods.add(c.config.tick);
   it('independent minimax winner '+c.config.tick,()=>{
    const row=get(searchFixedPeriod(c.config.tick)),g=row.gains;
    for(const [j,v] of [g.kp,g.ki,g.kd].entries())expect(Math.abs(v-c.config.gains[j]!)).toBeLessThanOrEqual(Math.max(1e-7,1e-8*Math.abs(c.config.gains[j]!)));
   },180000);
  }
  if(c.config.source==='nominal'||c.config.source==='scheduled')it('gain parity '+i+' '+c.config.source,()=>{
   const h=header(c,1000,i),p=c.config.source==='nominal'?get(createPlant({modelId:'BL.PENDULUM.FIXED_PIVOT.1',modelVersion:'1.0.0',mpKg:0,hM:.6})):h.resolvedExperiment.plantDefinition;
   const g=get(discreteDesign(p,c.config.tick)).gains;
   for(const [j,v] of [g.kp,g.ki,g.kd].entries())expect(Math.abs(v-c.config.gains[j]!)).toBeLessThanOrEqual(Math.max(1e-7,1e-8*Math.abs(c.config.gains[j]!)));
  });
  for(const step of [1000,500,250] as const)it('trajectory '+i+' h='+step,async()=>{
   if(!c.result||c.referenceConvergence?.converged===false)throw Error(c.diagnostic??'Missing or unconverged independent oracle result');
   const r=c.result,actual=await runLane(header(c,step,i));
   expect(actual.terminalReason,actual.executionDiagnostic??'terminal outcome').toBe(r.reason);
   const t=actual.trace;if(!t)throw Error(actual.executionDiagnostic??'Missing trace');
   expect(t.terminal.event?.sign??null).toBe(r.sign);
   if(r.reason==='TILT_LIMIT'){expect(Math.abs(t.terminal.tS-r.time)).toBeLessThanOrEqual(1e-4);expect(t.terminal.event?.residualRad??Infinity).toBeLessThanOrEqual(1e-9);}
   else expect(t.terminal.tS).toBe(8);
   const common=Math.min(t.terminal.tS,r.time);
   if(oracle.scope!=='smoke'){
    const times=new Set(r.grid.map(row=>row[0]));
    for(let us=0;us/1e6<=r.time;us+=1000)expect(times.has(us/1e6),'missing 1 ms oracle tick '+us).toBe(true);
    expect(times.size).toBe(r.grid.length);
    const commands=new Set(r.commands.map(row=>row.tUs));
    expect(commands.size).toBe(r.commands.length);
    for(let us=0;us/1e6<r.time;us+=c.config.tick)expect(commands.has(us),'missing oracle command '+us).toBe(true);
   }
   let checked=0,maxTheta=0,maxOmega=0;
   for(const [time,theta,omega] of r.grid){
    if(time===undefined||theta===undefined||omega===undefined)throw Error('Malformed oracle grid row');
    if(time>common)continue;
    const x=get(sampleAt(t,time)).state;
    maxTheta=Math.max(maxTheta,Math.abs(x[0]-theta));maxOmega=Math.max(maxOmega,Math.abs(x[1]-omega));checked++;
   }
   console.info('BL_REFERENCE_RESULT '+JSON.stringify({case:i,period:c.config.tick,source:c.config.source,mode:c.config.mode,hmaxUs:step,scope:oracle.scope,checked,maxTheta,maxOmega,candidateTerminalS:t.terminal.tS,oracleTerminalS:r.time,reason:r.reason}));
   expect(checked).toBeGreaterThanOrEqual(2);
   expect(maxTheta).toBeLessThanOrEqual(1e-4);expect(maxOmega).toBeLessThanOrEqual(1e-3);
   if(r.reason==='TILT_LIMIT')expect(Math.abs(t.terminal.lastState[0]-r.state[0]!)).toBeLessThanOrEqual(1e-9);
   compareCommands(t,r);
  },180000);
 }
});
