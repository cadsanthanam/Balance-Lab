/** BL04 R013/11.4, BL05 R013: CI-only paired study. No public imports. */
import type {ExperimentConfig,GainSpec,ResolvedGain,ResolvedLane,ResolvedExperiment,RunHeader,TraceStore,MetricValue,TimingOutcome,AnalysisStatus,TerminalReason,Result,LaneId} from '../core/contracts.js';
import {METRIC_REGISTRY} from '../core/contracts.js';
import {canonicalSha256,isSha256} from '../core/sha256.js';
import {MODEL_JSON_LIMITS,EVIDENCE_JSON_LIMITS} from '../core/strictJson.js';
import {cases} from './scenarios.js';
import {createPlant} from '../physics/plant.js';
import {resolveClassicalGain} from '../control/classicalGainResolver.js';
import {analyzeStability} from '../control/stability.js';
import {isValidatedFixedDesign} from '../control/fixedDesign.js';
import type {ValidatedFixedDesign} from '../control/fixedDesign.js';
import {canonicalizeFeatures,featuresFromPlant} from '../ai/features.js';
import {isValidatedParameters,isValidatedRegressionCoefficients} from '../ai/artifact.js';
import type {ValidatedParameters,ValidatedRegressionCoefficients} from '../ai/artifact.js';
import {evaluateLearnedPrediction,evaluateRegressionPrediction} from '../ai/gainResolver.js';
import {runLane} from '../runtime/runLane.js';
import {analyzeTrace} from '../analysis/metrics.js';
import type {AnalysisHooks} from '../analysis/metrics.js';
export const AI_SOURCES=['BL.GAIN.ML.1','BL.GAIN.SCHEDULED.1','BL.GAIN.NOMINAL.1','BL.GAIN.FIXED_MINIMAX.1','BL.GAIN.SIMPLE_REGRESSION.1'] as const;
export type AISource=typeof AI_SOURCES[number];
export const CHECK_IDS=['FULL_COMPLETION','SETTLING_STATUS','RECOVERY_STATUS','RMS_FIDELITY','SETTLING_TIME','RECOVERY_TIME','ADMISSION_AND_VALIDITY'] as const;
export type Check=Readonly<{id:typeof CHECK_IDS[number];status:'PASS'|'FAIL'|'NOT_APPLICABLE';actualDifference:number|null;tolerance:number|null}>;
export type AICase=Readonly<{id:string;dataset:'PRIMARY'|'COVERAGE'|'RANDOM';tsUs:5000;mpKg:number;hM:number;thetaDeg:number;dNm:number;capNm:number;hmaxUs:1000;antiWindup:'CONDITIONAL'}>;
export type InputRow=Readonly<{rowId:string;mpKg:number;hM:number}>;
export type LaneRecord=Readonly<{sourceId:AISource;runId:string|null;reproductionHash:string|null;artifactSha256:string|null;executionStatus:'NOT_EXECUTED'|'TERMINATED'|'INCOMPLETE';terminalReason:TerminalReason|null;analysisStatus:AnalysisStatus;initialSettling:TimingOutcome|null;recovery:TimingOutcome|null;rmsAngleF:MetricValue|null;traceEvidenceSha256:string|null}>;
export type CaseRow=Readonly<{caseId:string;commonConfigHash:string;lanes:readonly LaneRecord[];checks:readonly Check[];diagnostic:string|null}>;
export type Identity=Readonly<{candidateIdentity:string;parameterSha256:string;trainingConfigSha256:string;candidateSourceDigest:string;protocolSha256:string;environmentSha256:string}>;
export type Binding=Readonly<{identity:Identity;engineBuildId:string;artifactManifestSha256:string;fixedSha256:string;regressionSha256:string}>;
function must<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
const hash=(v:unknown)=>must(canonicalSha256(v,MODEL_JSON_LIMITS));
function require(v:unknown,detail:string):asserts v{if(!v)throw Error(detail);}
function checkIdentity(b:Binding){
 require(Object.values(b.identity).every(isSha256)&&[b.engineBuildId,b.artifactManifestSha256,b.fixedSha256,b.regressionSha256].every(isSha256),'Invalid binding digest');
 const {parameterSha256,trainingConfigSha256,candidateSourceDigest,candidateIdentity}=b.identity;
 require(hash({parameterSha256,trainingConfigSha256,candidateSourceDigest})===candidateIdentity,'Candidate identity mismatch');
}
/** Pure case expansion, private; never instantiates an RNG or reads a partition. */
function expand(first64:readonly InputRow[]):readonly AICase[]{
 require(first64.length===64,'Expected first 64 ordered rows');
 const out:AICase[]=cases().filter(c=>c.tsUs===5000).map(c=>Object.freeze({...c,tsUs:5000 as const}));
 const keys=new Set<string>();
 for(const [i,r] of first64.entries()){
  const ordinal=String(i+1).padStart(4,'0');
  require(r.rowId==='TEST-'+ordinal,'Original row ordering required');
  const f=must(canonicalizeFeatures(r.mpKg,r.hM));
  require(!keys.has(f.featureKey),'Canonical held-out collision');keys.add(f.featureKey);
  for(const [j,[thetaDeg,dNm,capNm]] of ([[8,1.5,12],[-8,-1.5,12],[25,5,2],[0,0,12]] as const).entries())
   out.push(Object.freeze({id:'AI-RANDOM-T05000-'+ordinal+'-'+(j+1),dataset:'RANDOM',tsUs:5000,mpKg:r.mpKg,hM:r.hM,thetaDeg,dNm,capNm,hmaxUs:1000,antiWindup:'CONDITIONAL'}));
 }
 require(out.length===751&&new Set(out.map(c=>c.id)).size===751,'Case accounting');
 return Object.freeze(out);
}
/** Only constructed input rows in this build. No real locked-row input port. */
export function constructedPlan():readonly AICase[]{
 return expand(Array.from({length:64},(_,i)=>({rowId:'TEST-'+String(i+1).padStart(4,'0'),mpKg:.201+i*.001,hM:.451})));
}
export function requireRegisteredClosedLoop():never{throw Error('Closed-loop qualification blocked: trusted registration, locked gain evaluation and owner stage authorization absent');}
function common(c:AICase){
 return {plant:{modelId:'BL.PENDULUM.FIXED_PIVOT.1' as const,modelVersion:'1.0.0' as const,mpKg:c.mpKg,hM:c.hM},theta0Rad:(c.thetaDeg*Math.PI)/180,disturbanceNm:c.dNm,capNm:c.capNm,tsUs:5000 as const,hmaxUs:1000 as const,horizonUs:8000000 as const,seed:null,runtimeId:'BL.RUNTIME.SAMPLE_HOLD_RK4.1' as const,runtimeVersion:'1.0.0' as const,metricsId:'BL.METRICS.DENSE.1' as const,metricsVersion:'1.0.0' as const,antiWindup:'CONDITIONAL' as const};
}
export function commonConfigHash(c:AICase):string{return hash(common(c));}
const full=(l:LaneRecord)=>l.executionStatus==='TERMINATED'&&l.terminalReason==='HORIZON_REACHED';
const positive=(t:TimingOutcome|null,status:string)=>t?.status===status&&typeof t.valueS==='number'&&Number.isFinite(t.valueS)&&t.valueS>=0;
const physical=(l:LaneRecord)=>l.executionStatus==='TERMINATED'&&(l.terminalReason==='TILT_LIMIT'||l.terminalReason==='HORIZON_REACHED');
const numeric=(m:MetricValue|null)=>m?.status==='VALID'&&m.id==='rms_angle'&&m.unit==='rad'&&m.windowId==='F'&&typeof m.value==='number'&&Number.isFinite(m.value)&&m.value>=0;
export function predicates(lanes:readonly LaneRecord[],validity:boolean):readonly Check[]{
 require(lanes.length===5&&lanes.every((l,i)=>l.sourceId===AI_SOURCES[i]),'Source order/count mismatch');
 const m=lanes[0]!,s=lanes[1]!,out:Check[]=[];
 const add=(id:Check['id'],pass:boolean|null,actualDifference:number|null=null,tolerance:number|null=null)=>out.push(Object.freeze({id,status:pass===null?'NOT_APPLICABLE':pass?'PASS':'FAIL',actualDifference,tolerance}));
 add('FULL_COMPLETION',full(s)?full(m):null);
 add('SETTLING_STATUS',s.initialSettling?.status==='SETTLED'?positive(m.initialSettling,'SETTLED'):null);
 add('RECOVERY_STATUS',s.recovery?.status==='RECOVERED'?positive(m.recovery,'RECOVERED'):null);
 if(full(m)&&full(s)){
  if(numeric(m.rmsAngleF)&&numeric(s.rmsAngleF)){const d=Math.abs(m.rmsAngleF!.value!-s.rmsAngleF!.value!),t=Math.max(.002,.05*s.rmsAngleF!.value!);add('RMS_FIDELITY',d<=t,d,t);}
  else add('RMS_FIDELITY',false);
 }else add('RMS_FIDELITY',null);
 for(const [id,a,b,status] of [['SETTLING_TIME',m.initialSettling,s.initialSettling,'SETTLED'],['RECOVERY_TIME',m.recovery,s.recovery,'RECOVERED']] as const){
  if(positive(a,status)&&positive(b,status)){const d=Math.abs(a!.valueS!-b!.valueS!);add(id,d<=.1,d,.1);}
  else add(id,null);
 }
 add('ADMISSION_AND_VALIDITY',validity&&physical(m)&&physical(s));
 return Object.freeze(out);
}
export type Attempt=Readonly<{caseId:string;commonConfigHash:string;sourceId:AISource;attempt:1;binding:Binding;config:ExperimentConfig;gain:ResolvedGain|null;gainSha256:string|null;preflight:'ACCEPTED'|'REJECTED'|'NOT_EXECUTED';executionStatus:LaneRecord['executionStatus'];terminalReason:TerminalReason|null;analysisStatus:AnalysisStatus;tEndS:number|null;metrics:readonly MetricValue[];initialSettling:TimingOutcome|null;recovery:TimingOutcome|null;diagnostic:string|null;runId:string|null;reproductionHash:string|null;traceEvidenceSha256:string|null}>;
export type EvidenceSink=(attempt:Attempt,trace:TraceStore|null)=>Promise<void>;
/** Hash complete wire representation; never trust a caller-provided trace hash. */
export function traceHash(t:TraceStore):string{
 const wire={...t,states:Array.from(t.states),segments:Array.from(t.segments),commandNumbers:Array.from(t.commandNumbers),commandFlags:Array.from(t.commandFlags)};
 return must(canonicalSha256(wire,EVIDENCE_JSON_LIMITS));
}
function lane(a:Attempt):LaneRecord{
 const art=a.sourceId===AI_SOURCES[0]?a.binding.identity.parameterSha256:a.sourceId===AI_SOURCES[3]?a.binding.fixedSha256:a.sourceId===AI_SOURCES[4]?a.binding.regressionSha256:null;
 return Object.freeze({sourceId:a.sourceId,runId:a.runId,reproductionHash:a.reproductionHash,artifactSha256:art,executionStatus:a.executionStatus,terminalReason:a.terminalReason,analysisStatus:a.analysisStatus,initialSettling:a.initialSettling,recovery:a.recovery,rmsAngleF:a.metrics.find(m=>m.windowId==='F'&&m.id==='rms_angle')??null,traceEvidenceSha256:a.traceEvidenceSha256});
}
function determinate(a:Attempt,c:AICase):boolean{
 if(a.sourceId===AI_SOURCES[4]&&a.preflight==='REJECTED')return a.executionStatus==='NOT_EXECUTED'&&a.traceEvidenceSha256===null&&a.gain===null&&a.metrics.length===0&&a.initialSettling===null&&a.recovery===null&&!!a.diagnostic;
 if(a.preflight!=='ACCEPTED'||!physical(lane(a))||a.analysisStatus!=='COMPLETE'||!a.gain||!a.gainSha256||a.gainSha256!==hash(a.gain)||!a.traceEvidenceSha256||!a.runId||!a.reproductionHash||a.tEndS===null||!a.initialSettling||!a.recovery)return false;
 if(a.gain.sourceId!==a.sourceId||a.tEndS<=0||a.tEndS>8||full(lane(a))&&a.tEndS!==8)return false;
 const windows=a.config.lanes.length>1?['O','F','C','POST']:['O','F','POST'];
 if(a.metrics.length!==windows.length*21)return false;
 for(const w of windows){
  const rows=a.metrics.filter(m=>m.windowId===w);
  if(rows.length!==21||!METRIC_REGISTRY.every(([id,unit])=>rows.filter(m=>m.id===id&&m.unit===unit).length===1))return false;
  const expected=w==='POST'&&c.dNm===0?'NOT_APPLICABLE':(w==='F'||w==='POST')&&!full(lane(a))?'CENSORED':'VALID';
  if(rows.some(m=>m.status!==expected||(expected==='VALID'?(typeof m.value!=='number'||!Number.isFinite(m.value)):m.value!==null)))return false;
 }
 const i=a.initialSettling,j=a.recovery;
 const eligible=a.tEndS>=(c.dNm===0?8:2.5);
 const validTime=(t:TimingOutcome,yes:string,no:string)=>t.status===yes?positive(t,yes)&&!!t.window&&t.valueS!<=t.window.durationS-.5:t.status===no&&t.valueS===null;
 return (eligible?validTime(i,'SETTLED','NOT_SETTLED'):i.status==='CENSORED'&&i.valueS===null)&&
 (c.dNm===0?j.status==='NOT_APPLICABLE'&&j.valueS===null:full(lane(a))?validTime(j,'RECOVERED','NOT_RECOVERED'):j.status==='CENSORED'&&j.valueS===null);
}
const assessed=new WeakMap<CaseRow,string>();
function freeze<T>(v:T):T{if(v!==null&&typeof v==='object'){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}
export function assessCase(c:AICase,b:Binding,attempts:readonly Attempt[]):CaseRow{
 checkIdentity(b);require(attempts.length===5&&attempts.every((a,i)=>a.sourceId===AI_SOURCES[i]),'Missing, duplicate or reordered attempts');
 const ch=commonConfigHash(c);
 for(const a of attempts){
  require(a.caseId===c.id&&a.commonConfigHash===ch&&a.attempt===1&&hash(a.binding)===hash(b),'Attempt identity mismatch');
  const p=a.config;
  require(p.plant.mpKg===c.mpKg&&p.plant.hM===c.hM&&p.theta0Rad===(c.thetaDeg*Math.PI)/180&&p.disturbanceNm===c.dNm&&p.capNm===c.capNm&&p.tsUs===5000&&p.hmaxUs===1000&&p.horizonUs===8000000&&p.seed===null&&p.runtimeId==='BL.RUNTIME.SAMPLE_HOLD_RK4.1'&&p.runtimeVersion==='1.0.0'&&p.metricsId==='BL.METRICS.DENSE.1'&&p.metricsVersion==='1.0.0'&&p.lanes.length>=1&&p.lanes.length<=4&&p.lanes.every(l=>l.antiWindup==='CONDITIONAL')&&p.lanes.some(l=>l.gainSpec.sourceId===a.sourceId),'Common configuration mismatch');
  if(a.gain){
   const expected=a.sourceId===AI_SOURCES[0]?b.identity.parameterSha256:a.sourceId===AI_SOURCES[4]?b.regressionSha256:null;
   require(a.gain.modelArtifactSha256===expected&&a.gain.designArtifactSha256===(a.sourceId===AI_SOURCES[3]?b.fixedSha256:null),'Gain artifact mismatch');
  }
 }
 const lanes=Object.freeze(attempts.map(lane)),checks=predicates(lanes,attempts.every(a=>determinate(a,c)));
 const row=freeze(structuredClone({caseId:c.id,commonConfigHash:ch,lanes,checks,diagnostic:checks.some(x=>x.status==='FAIL')?'Required case predicate failed':null}));assessed.set(row,hash(b));return row;
}
export function constructedReport(plan:readonly AICase[],rows:readonly CaseRow[],b:Binding){
 checkIdentity(b);const expected=constructedPlan();
 require(plan.length===751&&plan.every((c,i)=>hash(c)===hash(expected[i])),'Unregistered constructed plan');
 const issues:string[]=[],seen=new Set<string>();let last=-1;
 for(const r of rows){require(assessed.get(r)===hash(b),'Unassessed or mismatched case projection');const i=plan.findIndex(c=>c.id===r.caseId);require(i>last&&!seen.has(r.caseId)&&r.commonConfigHash===commonConfigHash(plan[i]!),'Case order/identity mismatch');last=i;seen.add(r.caseId);}
 for(const c of plan)if(!seen.has(c.id))issues.push('Missing '+c.id);
 for(const r of rows)if(r.checks.some(x=>x.status==='FAIL'))issues.push('Case failed '+r.caseId);
 const checkCounts=CHECK_IDS.map(id=>({id,pass:rows.filter(r=>r.checks.some(c=>c.id===id&&c.status==='PASS')).length,fail:rows.filter(r=>r.checks.some(c=>c.id===id&&c.status==='FAIL')).length,notApplicable:rows.filter(r=>r.checks.some(c=>c.id===id&&c.status==='NOT_APPLICABLE')).length}));
 const perSource=AI_SOURCES.map((sourceId,i)=>{const l=rows.map(r=>r.lanes[i]!),timing=l.flatMap(x=>[x.initialSettling?.status,x.recovery?.status]);return {sourceId,full:l.filter(full).length,tilt:l.filter(x=>x.terminalReason==='TILT_LIMIT').length,rejected:l.filter(x=>x.executionStatus==='NOT_EXECUTED').length,incomplete:l.filter(x=>x.executionStatus==='INCOMPLETE').length,settled:timing.filter(x=>x==='SETTLED').length,notSettled:timing.filter(x=>x==='NOT_SETTLED').length,recovered:timing.filter(x=>x==='RECOVERED').length,notRecovered:timing.filter(x=>x==='NOT_RECOVERED').length,censored:timing.filter(x=>x==='CENSORED').length,notApplicable:timing.filter(x=>x==='NOT_APPLICABLE').length};});
 return {schemaId:'BL.ML.REPORT.1',schemaVersion:'1.0.0',kind:'CLOSED_LOOP',...b.identity,stage:'GAIN_EVALUATED',plannedCount:751,actualCount:rows.length,outcome:issues.length?'FAIL':'PASS',rows,summary:{caseCount:rows.length,checkCounts,perSource,improvedCompletion:rows.filter(r=>full(r.lanes[0]!)&&!full(r.lanes[1]!)).length,improvedSettling:rows.filter(r=>r.lanes[0]!.initialSettling?.status==='SETTLED'&&r.lanes[1]!.initialSettling?.status!=='SETTLED').length,improvedRecovery:rows.filter(r=>r.lanes[0]!.recovery?.status==='RECOVERED'&&r.lanes[1]!.recovery?.status!=='RECOVERED').length},diagnostics:issues};
}
/** Fixture-only actual kernel path. No participant approval or locked inputs. */
export async function runConstructedEquilibrium(b:Binding,model:ValidatedParameters,reg:ValidatedRegressionCoefficients,fixed:ValidatedFixedDesign,sink:EvidenceSink,h:AnalysisHooks={}):Promise<CaseRow>{
 return runConstructedCase(constructedPlan().find(x=>x.dataset==='PRIMARY'&&x.thetaDeg===0&&x.dNm===0&&x.capNm===12)!.id,b,model,reg,fixed,sink,h);
}
/** Execute any registered constructed case, never caller-supplied physical rows. */
export async function runConstructedCase(caseId:string,b:Binding,model:ValidatedParameters,reg:ValidatedRegressionCoefficients,fixed:ValidatedFixedDesign,sink:EvidenceSink,h:AnalysisHooks={}):Promise<CaseRow>{
 b=freeze(structuredClone(b));checkIdentity(b);require(isValidatedParameters(model)&&isValidatedRegressionCoefficients(reg)&&isValidatedFixedDesign(fixed)&&model.parameterSha256===b.identity.parameterSha256&&model.params.training.configSha256===b.identity.trainingConfigSha256&&reg.projectionSha256===b.regressionSha256&&fixed.rawSha256===b.fixedSha256,'Fixture artifact binding mismatch');
 const c=constructedPlan().find(x=>x.id===caseId);require(c,'Unknown constructed case');
 const p=must(createPlant(common(c).plant)),f=must(featuresFromPlant(p.config,5000)),all:Attempt[]=[];
 for(const sources of [AI_SOURCES.slice(0,4),AI_SOURCES.slice(4)]){
  const {antiWindup,...settings}=common(c);
  const ids:LaneId[]=['lane-1','lane-2','lane-3','lane-4'];
  const config:ExperimentConfig=Object.freeze({...settings,schemaId:'BL.RUN_CONFIG.1',schemaVersion:'1.0.0',experimentId:'EXP-02',experimentVersion:'1.0.0',overrides:Object.freeze([]),comparisonFactor:'GAIN_SOURCE',lanes:Object.freeze(sources.map((sourceId,i)=>Object.freeze({laneId:ids[i]!,gainSpec:{sourceId} as GainSpec,antiWindup})))});
  const resolved:ResolvedLane[]=[],errors:(string|null)[]=[];
  for(const [i,sourceId] of sources.entries()){
   try{
    let gain:ResolvedGain;
    if(sourceId===AI_SOURCES[0]||sourceId===AI_SOURCES[4]){
     const d=sourceId===AI_SOURCES[0]?evaluateLearnedPrediction(model,p,f):evaluateRegressionPrediction(reg,p,f);
     require(d.reason===null&&d.predictedGains&&d.stability,d.detail??'Prediction rejected');
     gain=Object.freeze({sourceId,gains:d.predictedGains,targetId:'BL.GAIN.ZOH_PP.1',targetVersion:'1.0.0',designMpKg:null,designHM:null,designScale:1,designArtifactSha256:null,modelArtifactSha256:sourceId===AI_SOURCES[0]?model.parameterSha256:reg.projectionSha256,admissibility:'ACCEPTED'});
    }else gain=must(resolveClassicalGain({sourceId},p,5000,fixed));
    const stability=must(analyzeStability(p,gain.gains,5000));resolved.push(Object.freeze({laneId:ids[i]!,gain,stability,antiWindup}));errors.push(null);
   }catch(e){errors.push(e instanceof Error?e.message:'Preflight failed');}
  }
  const re:ResolvedExperiment|null=errors.some(x=>x!==null)?null:Object.freeze({config,plantDefinition:p,resolvedLanes:Object.freeze(resolved),artifactManifestSha256:b.artifactManifestSha256,engineBuildId:b.engineBuildId});
  const reproductionHash=re?hash(re):null,requestHash=hash({config,artifactManifestSha256:b.artifactManifestSha256,engineBuildId:b.engineBuildId});
  const runs:Awaited<ReturnType<typeof runLane>>[]=[];
  if(re)for(const l of re.resolvedLanes){
   const requestId='CONSTRUCTED-'+c.id+'-'+sources.length,header:RunHeader={schemaId:'BL.TRACE.1',schemaVersion:'1.0.0',requestId,runId:requestId+':'+l.laneId,laneId:l.laneId,requestHash,reproductionHash:reproductionHash!,resolvedExperiment:re,units:{theta:'rad',omega:'rad/s',torque:'N m',time:'s'},profileIds:{runtime:config.runtimeId,metrics:config.metricsId}};
   const r=await runLane(header,h);runs.push(r);if(r.executionStatus==='INCOMPLETE')break;
  }
  const selected=sources.map((_,i)=>runs[i]?.trace??null);
  for(const [i,sourceId] of sources.entries()){
   const r=runs[i],t=r?.trace??null,a=await analyzeTrace(t,selected,h),gain=resolved.find(l=>l.laneId===ids[i])?.gain??null;
   const row:Attempt=Object.freeze({caseId:c.id,commonConfigHash:commonConfigHash(c),sourceId,attempt:1,binding:b,config,gain,gainSha256:gain?hash(gain):null,preflight:errors[i]?'REJECTED':re?'ACCEPTED':'NOT_EXECUTED',executionStatus:r?.executionStatus??'NOT_EXECUTED',terminalReason:r?.terminalReason??null,analysisStatus:a.analysisStatus,tEndS:t?.terminal.tS??null,metrics:a.metrics,initialSettling:a.initialSettling,recovery:a.recovery,diagnostic:errors[i]??r?.executionDiagnostic??a.analysisDiagnostic??(!re?'Atomic comparison rejected':null),runId:t?.header.runId??null,reproductionHash:t?.header.reproductionHash??null,traceEvidenceSha256:t?traceHash(t):null});
   await sink(row,t);all.push(row);
  }
 }
 return assessCase(c,b,all);
}
