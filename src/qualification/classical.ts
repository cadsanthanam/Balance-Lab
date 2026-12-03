/** CI-only classical benchmark adapter. Public config admission never admits midpoint. */
import type {ExperimentConfig,GainSpec,QualificationGainSpec,ResolvedGain,ResolvedExperiment,ResolvedLane,RunHeader,TraceStore,MetricValue,TimingOutcome,AnalysisStatus,TerminalReason,Result,LaneId,AntiWindup} from '../core/contracts.js';
import {canonicalSha256,isSha256} from '../core/sha256.js';
import {MODEL_JSON_LIMITS} from '../core/strictJson.js';
import {createPlant} from '../physics/plant.js';
import {discreteDesign} from '../control/gainDesign.js';
import {analyzeStability} from '../control/stability.js';
import {resolveClassicalGain} from '../control/classicalGainResolver.js';
import {isValidatedFixedDesign} from '../control/fixedDesign.js';
import type {ValidatedFixedDesign} from '../control/fixedDesign.js';
import {runLane} from '../runtime/runLane.js';
import {analyzeTrace} from '../analysis/metrics.js';
import type {AnalysisHooks} from '../analysis/metrics.js';
import {SOURCES,caseListHash} from './scenarios.js';
import type {Case,Diagnostic} from './scenarios.js';
export type BenchmarkIdentity=Readonly<{engineBuildId:string;artifactManifestSha256:string;designSha256:string;caseListSha256:string}>;
export type BenchmarkRow=Readonly<{
 caseId:string;dataset:Case['dataset']|Diagnostic['dataset'];sourceId:ResolvedGain['sourceId'];attempt:1;identity:BenchmarkIdentity;
 config:ExperimentConfig;gain:ResolvedGain|null;gainSha256:string|null;preflight:'ACCEPTED'|'REJECTED'|'NOT_EXECUTED';execution:'TERMINATED'|'INCOMPLETE'|'NOT_EXECUTED';
 terminalReason:TerminalReason|null;tEndS:number|null;metrics:readonly MetricValue[];initialSettling:TimingOutcome|null;recovery:TimingOutcome|null;
 analysisStatus:AnalysisStatus;diagnostic:string|null;traceRef:string|null;requestHash:string|null;reproductionHash:string|null;
}>;
export type EvidenceSink=(row:BenchmarkRow,trace:TraceStore|null)=>Promise<void>;
const ids=['lane-1','lane-2','lane-3','lane-4'] as const;
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
const hash=(v:unknown)=>get(canonicalSha256(v,MODEL_JSON_LIMITS));
export function makeIdentity(engineBuildId:string,artifactManifestSha256:string,fixed:ValidatedFixedDesign):BenchmarkIdentity{
 if(!isSha256(engineBuildId)||!isSha256(artifactManifestSha256)||!isValidatedFixedDesign(fixed))throw Error('Unadmitted benchmark identities');
 return Object.freeze({engineBuildId,artifactManifestSha256,designSha256:fixed.rawSha256,caseListSha256:get(caseListHash())});
}
type Spec=GainSpec|QualificationGainSpec;
type InternalLane=Readonly<{laneId:LaneId;gainSpec:Spec;antiWindup:AntiWindup}>;
type InternalConfig=Omit<ExperimentConfig,'lanes'> & Readonly<{lanes:readonly InternalLane[]}>;
/** Explicit internal bridge. Runtime uses the same lane kernel; never validate/export as a public config. */
function runtimeConfig(c:InternalConfig):ExperimentConfig{return c as unknown as ExperimentConfig;}
export function mainConfig(c:Case):InternalConfig{
 return Object.freeze({schemaId:'BL.RUN_CONFIG.1',schemaVersion:'1.0.0',experimentId:'EXP-02',experimentVersion:'1.0.0',overrides:Object.freeze([]),comparisonFactor:'GAIN_SOURCE',
 plant:{modelId:'BL.PENDULUM.FIXED_PIVOT.1' as const,modelVersion:'1.0.0' as const,mpKg:c.mpKg,hM:c.hM},theta0Rad:(c.thetaDeg*Math.PI)/180,disturbanceNm:c.dNm,capNm:c.capNm,tsUs:c.tsUs,hmaxUs:c.hmaxUs,horizonUs:8000000,seed:null,
 lanes:Object.freeze(SOURCES.map((sourceId,i)=>Object.freeze({laneId:ids[i]!,gainSpec:Object.freeze({sourceId}),antiWindup:c.antiWindup}))),runtimeId:'BL.RUNTIME.SAMPLE_HOLD_RK4.1',runtimeVersion:'1.0.0',metricsId:'BL.METRICS.DENSE.1',metricsVersion:'1.0.0'});
}
function resolve(spec:Spec,p:ResolvedExperiment['plantDefinition'],tsUs:number,fixed:ValidatedFixedDesign):ResolvedGain{
 if(spec.sourceId==='BL.GAIN.MIDPOINT_FIXED.1'){
  const design=get(createPlant({...p.config,mpKg:.4,hM:.6})),d=get(discreteDesign(design,tsUs));
  if(!d.inBounds)throw Error('Midpoint design out of bounds');
  return Object.freeze({sourceId:spec.sourceId,gains:d.gains,targetId:'BL.GAIN.ZOH_PP.1',targetVersion:'1.0.0',designMpKg:.4,designHM:.6,designScale:1,designArtifactSha256:null,modelArtifactSha256:null,admissibility:'ACCEPTED'});
 }
 if(spec.sourceId==='BL.GAIN.SIMPLE_REGRESSION.1'||spec.sourceId==='BL.GAIN.ML.1')throw Error('Learned source excluded from classical campaign');
 return get(resolveClassicalGain(spec as GainSpec,p,tsUs,fixed));
}
async function execute(caseId:string,dataset:BenchmarkRow['dataset'],config:InternalConfig,identity:BenchmarkIdentity,fixed:ValidatedFixedDesign,sink:EvidenceSink,h:AnalysisHooks):Promise<readonly BenchmarkRow[]>{
 if(!isValidatedFixedDesign(fixed)||fixed.rawSha256!==identity.designSha256)throw Error('Fixed artifact binding mismatch');
 const c=runtimeConfig(config),p=get(createPlant(c.plant)),base={config:c,engineBuildId:identity.engineBuildId,artifactManifestSha256:identity.artifactManifestSha256};
 const requestHash=hash(base),resolved:ResolvedLane[]=[],errors:(string|null)[]=[];
 for(const l of config.lanes){try{
  const gain=resolve(l.gainSpec,p,c.tsUs,fixed),stability=get(analyzeStability(p,gain.gains,c.tsUs));
  if(gain.sourceId!=='BL.GAIN.MANUAL.1'&&(stability.continuous.status==='ANALYSIS_UNAVAILABLE'||stability.discrete.status==='ANALYSIS_UNAVAILABLE'))throw Error('Required local analysis unavailable');
  resolved.push({laneId:l.laneId,gain,stability,antiWindup:l.antiWindup});errors.push(null);
 }catch(e){errors.push(e instanceof Error?e.message:'Preflight failed');}}
 const rejected=errors.some(e=>e!==null);
 const re:ResolvedExperiment|null=rejected?null:Object.freeze({...base,plantDefinition:p,resolvedLanes:Object.freeze(resolved)});
 const reproductionHash=re?hash(re):null;
 const runs:Awaited<ReturnType<typeof runLane>>[]=[];
 if(re)for(const l of re.resolvedLanes){
  if(h.cancelled?.())break;
  const header:RunHeader={schemaId:'BL.TRACE.1',schemaVersion:'1.0.0',requestId:caseId,runId:caseId+':'+l.laneId,laneId:l.laneId,requestHash,reproductionHash:reproductionHash!,resolvedExperiment:re,units:{theta:'rad',omega:'rad/s',torque:'N m',time:'s'},profileIds:{runtime:c.runtimeId,metrics:c.metricsId}};
  const run=await runLane(header,h);runs.push(run);if(run.executionStatus==='INCOMPLETE')break;
 }
 const selected=config.lanes.map((_,i)=>runs[i]?.trace??null),out:BenchmarkRow[]=[];
 for(const [i,l] of config.lanes.entries()){
  const g=resolved.find(r=>r.laneId===l.laneId)?.gain??null,run=runs[i],trace=run?.trace??null;
  const a=trace?await analyzeTrace(trace,selected,h):null;
  const row:BenchmarkRow=Object.freeze({caseId,dataset,sourceId:l.gainSpec.sourceId,attempt:1,identity,config:c,gain:g,gainSha256:g?hash(g):null,preflight:errors[i]?'REJECTED':g?'ACCEPTED':'NOT_EXECUTED',execution:run?.executionStatus??'NOT_EXECUTED',terminalReason:run?.terminalReason??null,tEndS:trace?.terminal.tS??null,metrics:a?.metrics??[],initialSettling:a?.initialSettling??null,recovery:a?.recovery??null,analysisStatus:a?.analysisStatus??'NOT_APPLICABLE',diagnostic:errors[i]??run?.executionDiagnostic??a?.analysisDiagnostic??(rejected?'Atomic comparison rejected':null),traceRef:trace?'traces/'+caseId+'-'+l.laneId+'.json.gz':null,requestHash,reproductionHash});
  await sink(row,trace);out.push(row);
 }
 return Object.freeze(out);
}
export function runClassicalCase(c:Case,identity:BenchmarkIdentity,fixed:ValidatedFixedDesign,sink:EvidenceSink,h:AnalysisHooks={}):Promise<readonly BenchmarkRow[]>{
 return execute(c.id,c.dataset,mainConfig(c),identity,fixed,sink,h);
}
export function diagnosticConfig(d:Diagnostic):InternalConfig{
 return Object.freeze({...d.config,comparisonFactor:'GAIN_SOURCE',lanes:Object.freeze([{laneId:'lane-1' as const,gainSpec:d.gainSpec,antiWindup:d.mode}])});
}
export function runDiagnostic(d:Diagnostic,identity:BenchmarkIdentity,fixed:ValidatedFixedDesign,sink:EvidenceSink,h:AnalysisHooks={}):Promise<readonly BenchmarkRow[]>{
 return execute(d.id,d.dataset,diagnosticConfig(d),identity,fixed,sink,h);
}
