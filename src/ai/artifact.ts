/** BL05 §12–13; BL07 R009/§12/§19.2. Parsing never grants approval. */
import type {ModelParameters,ModelManifest,MLRejectReason,QualificationStage} from '../core/contracts.js';
import {parseStrictJson,MODEL_JSON_LIMITS} from '../core/strictJson.js';
import {sha256,isSha256,canonicalSha256} from '../core/sha256.js';

type ArtifactReason=Extract<MLRejectReason,'ARTIFACT_INVALID'|'ARTIFACT_INCOMPATIBLE'|'ARTIFACT_NOT_APPROVED'>;
export type ArtifactResult<T>={readonly ok:true;readonly value:T}|{readonly ok:false;readonly reason:ArtifactReason;readonly detail:string};
type Approval=Readonly<{decisionId:string;actor:string;approvedAtUtc:string;evidenceDigest:string;scope:string}>;
type Failure=Readonly<{stage:QualificationStage;code:string;detail:string}>;
export type CompleteManifest=ModelManifest & Readonly<{approval:Approval|null;failure:Failure|null}>;
export type ValidatedParameters=Readonly<{params:ModelParameters;parameterSha256:string}>;
export type ValidatedModel=Readonly<{parameters:ValidatedParameters;manifest:CompleteManifest;manifestSha256:string}>;
const parameterHandles=new WeakSet<ValidatedParameters>(),modelHandles=new WeakSet<ValidatedModel>();
const approvedHandles=new WeakSet<ValidatedModel>();
class Invalid extends Error{constructor(message:string,readonly reason:ArtifactReason='ARTIFACT_INVALID'){super(message);}}
function check(v:unknown,message:string,reason:ArtifactReason='ARTIFACT_INVALID'):asserts v{if(!v)throw new Invalid(message,reason);}
function fields(v:unknown,names:string):asserts v is Record<string,unknown>{
 check(v!==null&&typeof v==='object'&&!Array.isArray(v),'Expected object');
 const keys=Object.keys(v),expected=names.split(' ');
 check(keys.length===expected.length&&keys.every(k=>expected.includes(k)),'Missing or unknown field');
}
function equal(v:unknown,w:unknown,path:string){check(v===w,'Incompatible '+path,'ARTIFACT_INCOMPATIBLE');}
function sequence(v:unknown,w:readonly unknown[],path:string){check(Array.isArray(v)&&v.length===w.length,'Invalid '+path+' dimensions');for(const [i,x] of w.entries())equal(v[i],x,path);}
function vector(v:unknown,n:number,positive=false):asserts v is readonly number[]{
 check(Array.isArray(v)&&v.length===n&&v.every(x=>typeof x==='number'&&Number.isFinite(x)&&(!positive||x>0)),'Invalid numeric vector');
}
function text(v:unknown):asserts v is string{check(typeof v==='string'&&v.trim().length>0&&v.length<=4096,'Invalid nonempty text');}
function hash(v:unknown):asserts v is string{check(isSha256(v),'Invalid SHA-256');}
function decode(bytes:unknown,expected:unknown){
 check(bytes instanceof Uint8Array&&bytes.byteLength<=MODEL_JSON_LIMITS.maxBytes,'Artifact byte limit/type');
 hash(expected);
 // Snapshot before hash and parse. Disallow shared backing stores and subclasses.
 check(Object.getPrototypeOf(bytes)===Uint8Array.prototype&&bytes.buffer instanceof ArrayBuffer,'Unsupported byte backing');
 const copy=new Uint8Array(bytes);
 check(sha256(copy)===expected,'Raw artifact digest mismatch');
 const p=parseStrictJson(copy,MODEL_JSON_LIMITS);if(!p.ok)throw new Invalid(p.detail);
 return p.value;
}
function result<T>(fn:()=>T):ArtifactResult<T>{try{return Object.freeze({ok:true,value:fn()});}catch(e){return Object.freeze({ok:false,reason:e instanceof Invalid?e.reason:'ARTIFACT_INVALID',detail:e instanceof Error?e.message:'Artifact validation failed'});}}
export function isValidatedParameters(v:unknown):v is ValidatedParameters{return typeof v==='object'&&v!==null&&parameterHandles.has(v as ValidatedParameters);}
export function isValidatedModel(v:unknown):v is ValidatedModel{return typeof v==='object'&&v!==null&&modelHandles.has(v as ValidatedModel);}
export function isApprovedModel(v:unknown):v is ValidatedModel{return isValidatedModel(v)&&approvedHandles.has(v);}
export function parseModelParameters(bytes:unknown,expectedSha256:string):ArtifactResult<ValidatedParameters>{return result(()=>{
 const p=decode(bytes,expectedSha256);
 fields(p,'schemaId schemaVersion sourceId physicalModelId physicalModelVersion targetId targetVersion featureId featureVersion tsUs scale featureNames featureUnits gainNames gainUnits domain zeroPayloadCanonicalHM xMean xScale yMean yScale layers training');
 for(const [k,v] of Object.entries({schemaId:'BL.ML.PARAMS.1',schemaVersion:'1.0.0',sourceId:'BL.GAIN.ML.1',physicalModelId:'BL.PENDULUM.FIXED_PIVOT.1',physicalModelVersion:'1.0.0',targetId:'BL.GAIN.ZOH_PP.1',targetVersion:'1.0.0',featureId:'BL.FEATURE.MASS_HEIGHT.1',featureVersion:'1.0.0',tsUs:5000,scale:1,zeroPayloadCanonicalHM:.45}))equal(p[k],v,k);
 sequence(p.featureNames,['mp_kg','h_m'],'featureNames');sequence(p.featureUnits,['kg','m'],'featureUnits');sequence(p.gainNames,['Kp','Ki','Kd'],'gainNames');sequence(p.gainUnits,['N·m/rad','N·m/(rad·s)','N·m·s/rad'],'gainUnits');
 fields(p.domain,'mpMinKg mpMaxKg hMinM hMaxM');for(const [k,v] of Object.entries({mpMinKg:0,mpMaxKg:.8,hMinM:.3,hMaxM:.6}))equal(p.domain[k],v,k);
 vector(p.xMean,2);vector(p.xScale,2,true);vector(p.yMean,3);vector(p.yScale,3,true);
 check(Array.isArray(p.layers)&&p.layers.length===3,'Layer count');
 for(const [i,[rows,cols]] of ([[2,16],[16,16],[16,3]] as const).entries()){
  const l:unknown=p.layers[i];fields(l,'weights bias activation');equal(l.activation,i===2?'identity':'tanh','activation');
  check(Array.isArray(l.weights)&&l.weights.length===rows,'Weight matrix dimensions');
  for(const row of l.weights)vector(row,cols);vector(l.bias,cols);
 }
 const t=p.training;fields(t,'partitionSha256 codeSha256 configSha256 environmentSha256 seed optimizer');
 fields(t.partitionSha256,'train validation testDefinition coverageDefinition');
 for(const v of Object.values(t.partitionSha256))hash(v);
 for(const k of ['codeSha256','configSha256','environmentSha256'])hash(t[k]);
 equal(t.seed,73,'training seed');const o=t.optimizer;fields(o,'algorithm nIter loss converged warnings');equal(o.algorithm,'lbfgs','optimizer');
 check(typeof o.nIter==='number'&&Number.isSafeInteger(o.nIter)&&o.nIter>0&&o.nIter<=3000,'Iteration count');
 check(typeof o.loss==='number'&&Number.isFinite(o.loss)&&o.loss>=0,'Loss');
 check(typeof o.converged==='boolean'&&Array.isArray(o.warnings)&&o.warnings.every(w=>typeof w==='string'),'Optimizer evidence');
 check(!o.converged||(o.nIter<3000&&o.warnings.length===0),'Contradictory convergence evidence');
 // Strict decoder returns deeply frozen data; all nested shapes verified above.
 const value=Object.freeze({params:p as unknown as ModelParameters,parameterSha256:expectedSha256});parameterHandles.add(value);return value;
});}
const reportKeys=['validationReportSha256','testReportSha256','coverageReportSha256','closedLoopReportSha256','browserParityReportSha256','regressionArtifactSha256','boundaryReportSha256','performanceReportSha256'] as const;
const stages=['FITTED','VALIDATED_LOCKED','GAIN_EVALUATED','CLOSED_LOOP_EVALUATED','VERIFIED','APPROVED'] as const;
export function parseModelManifest(bytes:unknown,expectedSha256:string,parameters:ValidatedParameters):ArtifactResult<ValidatedModel>{return result(()=>{
 check(isValidatedParameters(parameters),'Unvalidated parameter handle');
 const m=decode(bytes,expectedSha256);
 fields(m,'schemaId schemaVersion parameterSha256 trainingConfigSha256 trainingLogSha256 '+reportKeys.join(' ')+' approvalStatus approvalDecisionId qualificationStage candidateIdentity candidateSourceDigest approval failure');
 equal(m.schemaId,'BL.ML.MANIFEST.1','manifest schema');equal(m.schemaVersion,'1.0.0','manifest version');
 for(const k of ['parameterSha256','trainingConfigSha256','trainingLogSha256','candidateIdentity','candidateSourceDigest'])hash(m[k]);
 check(m.parameterSha256===parameters.parameterSha256&&m.trainingConfigSha256===parameters.params.training.configSha256,'Parameter/config binding mismatch');
 const id=canonicalSha256({parameterSha256:m.parameterSha256,trainingConfigSha256:m.trainingConfigSha256,candidateSourceDigest:m.candidateSourceDigest},MODEL_JSON_LIMITS);
 check(id.ok&&id.value===m.candidateIdentity,'Candidate identity mismatch');
 for(const k of reportKeys)if(m[k]!==null)hash(m[k]);
 const stage=stages.indexOf(m.qualificationStage as typeof stages[number]),failed=m.qualificationStage==='FAILED';
 check(stage>=0||failed,'Invalid manifest stage');
 check(m.approvalStatus===(stage===5?'APPROVED':'CANDIDATE'),'Stage/status contradiction');
 if(failed){
  fields(m.failure,'stage code detail');check(stages.slice(0,5).includes(m.failure.stage as typeof stages[number]),'Failure stage');text(m.failure.code);text(m.failure.detail);
 }else{
  check(m.failure===null,'Unexpected failure');
  check(parameters.params.training.optimizer.converged,'Unresolved training convergence');
  const required=stage>=4?reportKeys:stage>=3?reportKeys.slice(0,4):stage>=2?reportKeys.slice(0,3):stage>=1?reportKeys.slice(0,1):[];
  for(const k of required)check(m[k]!==null,'Missing stage report '+k);
  if(stage<2)for(const k of ['testReportSha256','coverageReportSha256','boundaryReportSha256','closedLoopReportSha256','browserParityReportSha256','performanceReportSha256'])check(m[k]===null,'Premature report '+k);
  check(m.regressionArtifactSha256!==null,'Missing fitted regression artifact binding');
  if(stage<3)check(m.closedLoopReportSha256===null,'Premature closed-loop report');
  if(stage<4)check(m.browserParityReportSha256===null&&m.performanceReportSha256===null,'Premature verification reports');
 }
 if(stage===5){
  const a=m.approval;fields(a,'decisionId actor approvedAtUtc evidenceDigest scope');
  text(a.decisionId);text(a.actor);text(a.scope);text(a.approvedAtUtc);hash(a.evidenceDigest);
  check(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(a.approvedAtUtc)&&Number.isFinite(Date.parse(a.approvedAtUtc)),'Approval UTC timestamp');
  check(m.approvalDecisionId===a.decisionId,'Approval decision mismatch');
  const evidence=canonicalSha256({candidateIdentity:m.candidateIdentity,parameterSha256:m.parameterSha256,trainingConfigSha256:m.trainingConfigSha256,trainingLogSha256:m.trainingLogSha256,...Object.fromEntries(reportKeys.map(k=>[k,m[k]]))},MODEL_JSON_LIMITS);
  check(evidence.ok&&evidence.value===a.evidenceDigest,'Approval evidence binding mismatch');
 }else check(m.approval===null&&m.approvalDecisionId===null,'Unexpected approval');
 const value=Object.freeze({parameters,manifest:m as unknown as CompleteManifest,manifestSha256:expectedSha256});modelHandles.add(value);return value;
});}
/** Release binding must be generated by the future verified build step, NOT by
 * request input or a participant toggle. No approved model exists in Wave 6C.
 * Until that integration is reviewed, this entry point cannot grant approval.
 */
type ReleaseBinding=Readonly<{parameterSha256:string;manifestSha256:string;candidateSourceDigest:string;candidateIdentity:string;decisionId:string;evidenceDigest:string}>;
/** Empty until the trusted build-generation stage verifies actual owner decision
 * and every referenced report. No public API to install or modify bindings. */
const RELEASE_BINDINGS:readonly ReleaseBinding[]=Object.freeze([]);
export function admitApprovedModel(model:unknown):ArtifactResult<ValidatedModel>{
 if(!isValidatedModel(model))return {ok:false,reason:'ARTIFACT_INVALID',detail:'Unvalidated model handle'};
 const m=model.manifest;
 const binding=RELEASE_BINDINGS.find(b=>b.parameterSha256===model.parameters.parameterSha256&&b.manifestSha256===model.manifestSha256&&
  b.candidateSourceDigest===m.candidateSourceDigest&&b.candidateIdentity===m.candidateIdentity&&b.decisionId===m.approvalDecisionId&&b.evidenceDigest===m.approval?.evidenceDigest);
 if(!binding||m.qualificationStage!=='APPROVED'||m.approvalStatus!=='APPROVED'||!m.approval||m.failure!==null)
  return {ok:false,reason:'ARTIFACT_NOT_APPROVED',detail:'No matching trusted approved build binding'};
 approvedHandles.add(model);return Object.freeze({ok:true,value:model});
}

/** Bounded diagnostic coefficient projection, NOT the unresolved F090 wire
 * schema. Only immutable numeric coefficients, not provenance or admission.
 * Future CI adapter must validate F090 and bind the projection to its digest.
 */
export type ValidatedRegressionCoefficients=Readonly<{weights:readonly (readonly number[])[];intercept:readonly number[];projectionSha256:string}>;
const regressionHandles=new WeakSet<ValidatedRegressionCoefficients>();
export function isValidatedRegressionCoefficients(v:unknown):v is ValidatedRegressionCoefficients{return typeof v==='object'&&v!==null&&regressionHandles.has(v as ValidatedRegressionCoefficients);}
export function parseRegressionProjection(bytes:unknown,expectedSha256:string):ArtifactResult<ValidatedRegressionCoefficients>{return result(()=>{
 const p=decode(bytes,expectedSha256);fields(p,'weights intercept');
 check(Array.isArray(p.weights)&&p.weights.length===2,'Regression weights dimensions');
 for(const r of p.weights)vector(r,3);vector(p.intercept,3);
 const value=Object.freeze({weights:p.weights as readonly (readonly number[])[],intercept:p.intercept,projectionSha256:expectedSha256});
 regressionHandles.add(value);return value;
});}
