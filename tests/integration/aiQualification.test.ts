import {describe,it,expect} from 'vitest';
import fixedArtifact from '../../models/fixed-minimax.json';
import type {MetricValue,TimingOutcome,Result} from '../../src/core/contracts.js';
import {canonicalSha256,sha256} from '../../src/core/sha256.js';
import {MODEL_JSON_LIMITS} from '../../src/core/strictJson.js';
import {validateFixedDesign} from '../../src/control/fixedDesign.js';
import {parseModelParameters,parseRegressionProjection} from '../../src/ai/artifact.js';
import {AI_SOURCES,constructedPlan,commonConfigHash,predicates,constructedReport,requireRegisteredClosedLoop,runConstructedEquilibrium,runConstructedCase} from '../../src/qualification/ai.js';
import type {LaneRecord,Binding,Attempt} from '../../src/qualification/ai.js';
const get=<T>(r:Result<T>):T=>{if(!r.ok)throw Error(r.detail);return r.value;};
const sha=(v:unknown)=>get(canonicalSha256(v,MODEL_JSON_LIMITS));
const bytes=(v:unknown)=>new TextEncoder().encode(JSON.stringify(v));
const h='a'.repeat(64);
const time=(status:TimingOutcome['status'],valueS:number|null,id:'INITIAL'|'POST'='INITIAL'):TimingOutcome=>({status,valueS,windowId:id,window:{id,startS:id==='INITIAL'?0:2.75,endS:id==='INITIAL'?2.5:8,durationS:id==='INITIAL'?2.5:5.25},diagnostic:null});
const rms=(value:number):MetricValue=>({id:'rms_angle',unit:'rad',windowId:'F',window:{id:'F',startS:0,endS:8,durationS:8},status:'VALID',value,diagnostic:null});
const lanes=():LaneRecord[]=>AI_SOURCES.map(sourceId=>({sourceId,runId:sourceId,reproductionHash:h,artifactSha256:null,executionStatus:'TERMINATED',terminalReason:'HORIZON_REACHED',analysisStatus:'COMPLETE',initialSettling:time('SETTLED',.5),recovery:time('RECOVERED',.5,'POST'),rmsAngleF:rms(.04),traceEvidenceSha256:h}));
const result=(l:readonly LaneRecord[],id:string,valid=true)=>predicates(l,valid).find(x=>x.id===id)!;
const fall=(l:LaneRecord):LaneRecord=>({...l,terminalReason:'TILT_LIMIT',rmsAngleF:null,initialSettling:time('CENSORED',null),recovery:time('CENSORED',null,'POST')});
function fixture(){
 const b=(m:number,n:number)=>Array.from({length:m},()=>Array(n).fill(0) as number[]);
 return {schemaId:'BL.ML.PARAMS.1',schemaVersion:'1.0.0',sourceId:'BL.GAIN.ML.1',physicalModelId:'BL.PENDULUM.FIXED_PIVOT.1',physicalModelVersion:'1.0.0',targetId:'BL.GAIN.ZOH_PP.1',targetVersion:'1.0.0',featureId:'BL.FEATURE.MASS_HEIGHT.1',featureVersion:'1.0.0',tsUs:5000,scale:1,featureNames:['mp_kg','h_m'],featureUnits:['kg','m'],gainNames:['Kp','Ki','Kd'],gainUnits:['N·m/rad','N·m/(rad·s)','N·m·s/rad'],domain:{mpMinKg:0,mpMaxKg:.8,hMinM:.3,hMaxM:.6},zeroPayloadCanonicalHM:.45,xMean:[.4,.45],xScale:[1,1],yMean:[12,6,2],yScale:[1,1,1],layers:[{weights:b(2,16),bias:b(1,16)[0],activation:'tanh'},{weights:b(16,16),bias:b(1,16)[0],activation:'tanh'},{weights:b(16,3),bias:[0,0,0],activation:'identity'}],training:{partitionSha256:{train:h,validation:h,testDefinition:h,coverageDefinition:h},codeSha256:h,configSha256:h,environmentSha256:h,seed:73,optimizer:{algorithm:'lbfgs',nIter:1,loss:0,converged:true,warnings:[]}}};
}
function binding(parameterSha256=h,regressionSha256=h,fixedSha256=h):Binding{
 const ids={parameterSha256,trainingConfigSha256:h,candidateSourceDigest:h};
 return {identity:{...ids,candidateIdentity:sha(ids),protocolSha256:h,environmentSha256:h},engineBuildId:h,artifactManifestSha256:h,fixedSha256,regressionSha256};
}
describe('AI-T15 constructed closed-loop qualification',()=>{
 it('exact grid cardinality and source/tuple order, no locked data access',()=>{
  const p=constructedPlan();expect(p.length).toBe(751);expect(new Set(p.map(x=>x.id)).size).toBe(751);
  expect(p.filter(x=>x.dataset==='PRIMARY').length).toBe(360);expect(p.filter(x=>x.dataset==='COVERAGE').length).toBe(135);
  expect(p.slice(495,499).map(x=>[x.id,x.thetaDeg,x.dNm,x.capNm])).toEqual([
   ['AI-RANDOM-T05000-0001-1',8,1.5,12],['AI-RANDOM-T05000-0001-2',-8,-1.5,12],['AI-RANDOM-T05000-0001-3',25,5,2],['AI-RANDOM-T05000-0001-4',0,0,12]]);
  expect(p[750]?.id).toBe('AI-RANDOM-T05000-0064-4');expect(p.every(x=>x.tsUs===5000&&x.hmaxUs===1000)).toBe(true);
  expect(commonConfigHash(p[0]!)).not.toBe(commonConfigHash(p[1]!));expect(()=>requireRegisteredClosedLoop()).toThrow();
 });
 it('all seven checks, positive timing and physical outcomes',()=>{
  const p=predicates(lanes(),true);expect(p.length).toBe(7);expect(p.every(x=>x.status==='PASS')).toBe(true);
 });
 it('reference fall permits improvement; opposite direction fails',()=>{
  const l=lanes();l[1]=fall(l[1]!);expect(result(l,'FULL_COMPLETION').status).toBe('NOT_APPLICABLE');expect(result(l,'RMS_FIDELITY').actualDifference).toBeNull();
  l[1]=lanes()[1]!;l[0]=fall(l[0]!);expect(result(l,'FULL_COMPLETION').status).toBe('FAIL');expect(result(l,'SETTLING_STATUS').status).toBe('FAIL');expect(result(l,'RECOVERY_STATUS').status).toBe('FAIL');
 });
 it('better RMS still violates symmetric fidelity',()=>{
  const l=lanes();l[0]={...l[0]!,rmsAngleF:rms(.03)};expect(result(l,'RMS_FIDELITY').status).toBe('FAIL');
  l[1]={...l[1]!,rmsAngleF:rms(0)};l[0]={...l[0]!,rmsAngleF:rms(.002)};expect(result(l,'RMS_FIDELITY').status).toBe('PASS');
  l[0]={...l[0]!,rmsAngleF:rms(.002000000000000001)};expect(result(l,'RMS_FIDELITY').status).toBe('FAIL');
 });
 it('elapsed time symmetric fidelity even on later threshold and censored null',()=>{
  const l=lanes();l[0]={...fall(l[0]!),initialSettling:time('SETTLED',.25)};l[1]={...fall(l[1]!),initialSettling:time('SETTLED',.5)};
  expect(result(l,'SETTLING_TIME')).toMatchObject({status:'FAIL',actualDifference:.25,tolerance:.1});expect(result(l,'RECOVERY_TIME')).toMatchObject({status:'NOT_APPLICABLE',actualDifference:null,tolerance:null});
  l[0]={...l[0]!,initialSettling:time('SETTLED',0)};l[1]={...l[1]!,initialSettling:time('SETTLED',.1)};expect(result(l,'SETTLING_TIME').status).toBe('PASS');
 });
 it('no missing or invalid required source can pass',()=>{
  expect(result(lanes(),'ADMISSION_AND_VALIDITY',false).status).toBe('FAIL');
  expect(()=>predicates(lanes().slice(0,4),true)).toThrow();
  const l=lanes();l[0]=l[1]!;expect(()=>predicates(l,true)).toThrow();
  const r=constructedReport(constructedPlan(),[],binding());expect(r.plannedCount).toBe(751);expect(r.outcome).toBe('FAIL');expect(r.diagnostics.length).toBe(751);
 });
 it('actual five-source equilibrium using constructed weights and production common kernel',async()=>{
  const raw=bytes(fixture()),m=parseModelParameters(raw,sha256(raw));if(!m.ok)throw Error(m.detail);
  const r=bytes({weights:[[0,0,0],[0,0,0]],intercept:[12,6,2]}),reg=parseRegressionProjection(r,sha256(r));if(!reg.ok)throw Error(reg.detail);
  const fixed=get(validateFixedDesign(bytes(fixedArtifact))),b=binding(m.value.parameterSha256,reg.value.projectionSha256,fixed.rawSha256),seen:Attempt[]=[];
  const row=await runConstructedEquilibrium(b,m.value,reg.value,fixed,async(a,t)=>{seen.push(a);expect(t?.terminal.tS).toBe(8);},{yieldTask:async()=>{}});
  expect(seen.map(a=>a.sourceId)).toEqual(AI_SOURCES);expect(row.lanes.every(a=>a.terminalReason==='HORIZON_REACHED'&&a.rmsAngleF?.value===0)).toBe(true);
  expect(row.checks.every(c=>c.status!=='FAIL')).toBe(true);
  expect(seen.slice(0,4).every(a=>a.config.lanes.length===4&&a.metrics.length===84)).toBe(true);expect(seen[4]?.metrics.length).toBe(63);
  expect(constructedReport(constructedPlan(),[row],b).outcome).toBe('FAIL');
  expect(()=>constructedReport(constructedPlan(),[row],{...b,engineBuildId:'b'.repeat(64)})).toThrow();
  const other=await runConstructedCase('PRIMARY-T05000-0001',b,m.value,reg.value,fixed,async()=>{}, {yieldTask:async()=>{}});
  expect(other.caseId).toBe('PRIMARY-T05000-0001');expect(other.lanes.length).toBe(5);expect(constructedReport(constructedPlan(),[other],b).outcome).toBe('FAIL');
 },180000);
});
