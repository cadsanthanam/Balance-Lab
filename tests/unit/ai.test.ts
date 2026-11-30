import {describe,it,expect} from 'vitest';
import {canonicalizeFeatures,featuresFromPlant,momentFeatures,FEATURE_ID,FEATURE_VERSION,FEATURE_NAMES,FEATURE_UNITS,FEATURE_DOMAIN} from '../../src/ai/features.js';
import type {Result} from '../../src/core/contracts.js';
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
function adjacent(x:number,d:bigint):number{const b=new DataView(new ArrayBuffer(8));b.setFloat64(0,x,false);b.setBigUint64(0,b.getBigUint64(0,false)+d,false);return b.getFloat64(0,false);}
const plant=(mpKg:unknown,hM:unknown)=>({modelId:'BL.PENDULUM.FIXED_PIVOT.1',modelVersion:'1.0.0',mpKg,hM});
describe('AI-T10/T11 exact feature contract',()=>{
 it('fixed profile and exact zero key preserve raw physical height',()=>{
  expect(FEATURE_ID).toBe('BL.FEATURE.MASS_HEIGHT.1');expect(FEATURE_VERSION).toBe('1.0.0');expect(FEATURE_NAMES).toEqual(['mp_kg','h_m']);expect(FEATURE_UNITS).toEqual(['kg','m']);
  expect(FEATURE_DOMAIN).toEqual({mpMinKg:0,mpMaxKg:.8,hMinM:.3,hMaxM:.6});
  const rows=Array.from({length:7},(_,j)=>get(canonicalizeFeatures(-0,j===6?.6:.3+j*.05)));
  expect(new Set(rows.map(r=>r.featureKey))).toEqual(new Set(['00000000000000003fdccccccccccccd']));
  for(const [j,r] of rows.entries()){expect(r.rawFeatures.hM).toBe(j===6?.6:.3+j*.05);expect(Object.is(r.rawFeatures.mpKg,-0)).toBe(false);expect(r.pair).toEqual([0,.45]);expect(Object.isFrozen(r)).toBe(true);expect(Object.isFrozen(r.pair)).toBe(true);expect(Object.isFrozen(r.canonicalFeatures)).toBe(true);}
 });
 it('positive subnormal and near zero remain 21 distinct feature keys',()=>{
  const rows=[Number.MIN_VALUE,1e-12,1e-6].flatMap(m=>Array.from({length:7},(_,j)=>get(canonicalizeFeatures(m,j===6?.6:.3+j*.05))));
  expect(new Set(rows.map(r=>r.featureKey)).size).toBe(21);expect(rows[0]?.featureKey).toBe('00000000000000013fd3333333333333');
  expect(rows.every(r=>r.pair[0]>0&&r.pair[1]===r.rawFeatures.hM)).toBe(true);
 });
 it('one-ULP interior values retained, no clipping or rounding',()=>{
  for(const [m,h] of [[adjacent(.8,-1n),.45],[.4,adjacent(.3,1n)],[.4,adjacent(.6,-1n)],[.8,.6],[.8,.3]] as const){
   const r=get(canonicalizeFeatures(m,h));expect(r.pair).toEqual([m,h]);expect(r.featureKey).toMatch(/^[0-9a-f]{32}$/);
  }
  expect(get(canonicalizeFeatures(.4,.45)).featureKey).not.toBe(get(canonicalizeFeatures(adjacent(.4,1n),.45)).featureKey);
 });
 it.each([[false,.45],[0,true],['0',.45],[0,'0.45'],[null,.45],[0,undefined],[[],.45],[Object(0),.45],[NaN,.45],[Infinity,.45],[0,NaN],[0,Infinity],[-Number.MIN_VALUE,.45],[adjacent(.8,1n),.45],[0,adjacent(.3,-1n)],[0,adjacent(.6,1n)]])('rejects invalid pair %#',(m,h)=>{expect(canonicalizeFeatures(m,h)).toMatchObject({ok:false,code:'ML_REJECTED'});});
 it('strict actual plant identity and period precedence; no getters invoked',()=>{
  expect(get(featuresFromPlant(plant(0,.6),5000)).rawFeatures.hM).toBe(.6);
  for(const t of [10000,25000,50000,'5000',NaN,undefined])expect(featuresFromPlant(null,t)).toMatchObject({ok:false,field:'/tsUs'});
  expect(featuresFromPlant({...plant(.2,.3),modelVersion:'0.9'},5000).ok).toBe(false);
  expect(featuresFromPlant({...plant(.2,.3),theta:0},5000).ok).toBe(false);
  let called=false;const p=plant(.2,.3);Object.defineProperty(p,'mpKg',{enumerable:true,get(){called=true;return .2;}});
  expect(featuresFromPlant(p,5000).ok).toBe(false);expect(called).toBe(false);
 });
 it('diagnostic moments in prescribed operation order',()=>{
  const m=.713,h=.573;expect(get(momentFeatures(m,h))).toEqual([m*h,(m*h)*h]);expect(get(momentFeatures(-0,.6))).toEqual([0,0]);expect(momentFeatures(0,.61).ok).toBe(false);
 });
});


// AI-T09–T12/T19: constructed numeric fixtures, not registered candidates.
import {parseModelParameters,parseModelManifest,parseRegressionProjection,admitApprovedModel,isApprovedModel,isValidatedParameters} from '../../src/ai/artifact.js';
import type {ArtifactResult,ValidatedParameters} from '../../src/ai/artifact.js';
import {inferModel,inferRegression} from '../../src/ai/inference.js';
import {checkPredictedGains,evaluateLearnedPrediction,evaluateRegressionPrediction,resolveLearnedGain} from '../../src/ai/gainResolver.js';
import {sha256,canonicalSha256} from '../../src/core/sha256.js';
import {MODEL_JSON_LIMITS} from '../../src/core/strictJson.js';
import {createPlant} from '../../src/physics/plant.js';

const hex='a'.repeat(64);
const encode=(v:unknown)=>new TextEncoder().encode(JSON.stringify(v));
const unwrap=<T>(r:ArtifactResult<T>):T=>{if(!r.ok)throw Error(r.detail);return r.value;};
const matrix=(m:number,n:number,fn:(i:number,j:number)=>number=()=>0)=>Array.from({length:m},(_,i)=>Array.from({length:n},(_,j)=>fn(i,j)));
function fixture(g=[12,6,2]){
 return {schemaId:'BL.ML.PARAMS.1',schemaVersion:'1.0.0',sourceId:'BL.GAIN.ML.1',physicalModelId:'BL.PENDULUM.FIXED_PIVOT.1',physicalModelVersion:'1.0.0',
 targetId:'BL.GAIN.ZOH_PP.1',targetVersion:'1.0.0',featureId:FEATURE_ID,featureVersion:FEATURE_VERSION,tsUs:5000,scale:1,
 featureNames:[...FEATURE_NAMES],featureUnits:[...FEATURE_UNITS],gainNames:['Kp','Ki','Kd'],gainUnits:['N·m/rad','N·m/(rad·s)','N·m·s/rad'],
 domain:{...FEATURE_DOMAIN},zeroPayloadCanonicalHM:.45,xMean:[.375,.4375],xScale:[.25,.125],yMean:g.slice(),yScale:[2,1,.5],
 layers:[{weights:matrix(2,16),bias:Array(16).fill(0) as number[],activation:'tanh'},{weights:matrix(16,16),bias:Array(16).fill(0) as number[],activation:'tanh'},{weights:matrix(16,3),bias:[0,0,0],activation:'identity'}],
 training:{partitionSha256:{train:hex,validation:hex,testDefinition:hex,coverageDefinition:hex},codeSha256:hex,configSha256:hex,environmentSha256:hex,seed:73,optimizer:{algorithm:'lbfgs',nIter:12,loss:.001,converged:true,warnings:[] as string[]}}};
}
function parse(p:unknown){const b=encode(p);return parseModelParameters(b,sha256(b));}
function manifest(p:ValidatedParameters){
 const parameterSha256=p.parameterSha256,trainingConfigSha256=p.params.training.configSha256,candidateSourceDigest=hex;
 const candidateIdentity=get(canonicalSha256({parameterSha256,trainingConfigSha256,candidateSourceDigest},MODEL_JSON_LIMITS));
 return {schemaId:'BL.ML.MANIFEST.1',schemaVersion:'1.0.0',parameterSha256,trainingConfigSha256,trainingLogSha256:hex,
 validationReportSha256:null as string|null,testReportSha256:null as string|null,coverageReportSha256:null as string|null,closedLoopReportSha256:null as string|null,
 browserParityReportSha256:null as string|null,regressionArtifactSha256:hex,boundaryReportSha256:null as string|null,performanceReportSha256:null as string|null,
 approvalStatus:'CANDIDATE',approvalDecisionId:null as string|null,qualificationStage:'FITTED',candidateIdentity,candidateSourceDigest,
 approval:null as null|{decisionId:string;actor:string;approvedAtUtc:string;evidenceDigest:string;scope:string},failure:null as null|{stage:string;code:string;detail:string}};
}
function parseManifest(p:ValidatedParameters,m:unknown){const b=encode(m);return parseModelManifest(b,sha256(b),p);}
function denseFixture(){
 const f=fixture();
 f.layers=[
 {weights:matrix(2,16,(i,j)=>(i*7+j*3)%13/16-.375),bias:Array.from({length:16},(_,j)=>(j%5-2)/8),activation:'tanh'},
 {weights:matrix(16,16,(i,j)=>(i*5+j*7)%19/32-.28125),bias:Array.from({length:16},(_,j)=>(j%7-3)/16),activation:'tanh'},
 {weights:matrix(16,3,(i,j)=>(i*3+j*5)%11/16-.3125),bias:[.125,-.25,.375],activation:'identity'}];
 return f;
}
describe('AI artifact admission and deterministic numeric fixtures',()=>{
 it('bounded strict decoding and immutable private handle, byte snapshot',()=>{
  const f=fixture(),bytes=encode(f),p=unwrap(parseModelParameters(bytes,sha256(bytes)));
  bytes.fill(0);f.layers[0]!.weights[0]![0]=99;
  expect(p.params.layers[0].weights[0]![0]).toBe(0);
  expect(Object.isFrozen(p.params.layers[0].weights[0])).toBe(true);
  expect(Object.isFrozen(p.params.training.partitionSha256)).toBe(true);
  expect(isValidatedParameters({...p})).toBe(false);
  expect(inferModel({...p},.2,.4).ok).toBe(false);
  expect(get(inferModel(p,0,.3))).toEqual({kp:12,ki:6,kd:2});
 });
 it('raw hash rejects corruption, oversized bytes, BOM, duplicate and trailing JSON',()=>{
  const raw=encode(fixture());
  expect(parseModelParameters(raw,hex)).toMatchObject({ok:false,reason:'ARTIFACT_INVALID'});
  for(const bytes of [new Uint8Array(131073),new TextEncoder().encode('{"a":1,"\\u0061":2}'),new TextEncoder().encode('{"x":1e999}'),new TextEncoder().encode('{"x":1e-999}'),new TextEncoder().encode('{}{}'),new Uint8Array([239,187,191,123,125]),new Uint8Array([255]),new Uint8Array(new SharedArrayBuffer(8))]){
   expect(parseModelParameters(bytes,sha256(bytes))).toMatchObject({ok:false,reason:'ARTIFACT_INVALID'});
  }
 });
 it.each(['scale','shape','extra','merged keys','numeric string','loss','iteration','warning','digest','activation','target','units','period','source'])('rejects altered parameter fixture: %s',kind=>{
  const p=fixture();
  let reason='ARTIFACT_INVALID';
  switch(kind){
   case 'scale':p.xScale[0]=0;break;
   case 'shape':p.layers[0]!.weights=matrix(16,2);break;
   case 'extra':Object.assign(p,{unknown:0});break;
   case 'merged keys':Reflect.deleteProperty(p,'xMean');Reflect.deleteProperty(p,'xScale');Object.assign(p,{'xMean xScale':[0,1]});break;
   case 'numeric string':Object.assign(p,{yMean:['12',6,2]});break;
   case 'loss':p.training.optimizer.loss=-1;break;
   case 'iteration':p.training.optimizer.nIter=3000;break;
   case 'warning':p.training.optimizer.warnings=['ConvergenceWarning'];break;
   case 'digest':p.training.codeSha256='not-a-hash';break;
   case 'activation':p.layers[1]!.activation='relu';reason='ARTIFACT_INCOMPATIBLE';break;
   case 'target':p.targetId='BL.GAIN.CONT_PP.1';reason='ARTIFACT_INCOMPATIBLE';break;
   case 'units':p.gainUnits[0]='N';reason='ARTIFACT_INCOMPATIBLE';break;
   case 'period':p.tsUs=10000;reason='ARTIFACT_INCOMPATIBLE';break;
   case 'source':p.sourceId='BL.GAIN.SIMPLE_REGRESSION.1';reason='ARTIFACT_INCOMPATIBLE';break;
  }
  expect(parse(p)).toMatchObject({ok:false,reason});
 });
 it('detached lifecycle binds parameter, config and candidate identities, no candidate approval',()=>{
  const p=unwrap(parse(fixture())),m=manifest(p),v=unwrap(parseManifest(p,m));
  expect(isApprovedModel(v)).toBe(false);
  expect(admitApprovedModel(v)).toMatchObject({ok:false,reason:'ARTIFACT_NOT_APPROVED'});
  expect(admitApprovedModel({...v})).toMatchObject({ok:false,reason:'ARTIFACT_INVALID'});
  for(const changed of [{...m,parameterSha256:'b'.repeat(64)},{...m,candidateIdentity:'b'.repeat(64)},{...m,trainingConfigSha256:'b'.repeat(64)},{...m,qualificationStage:'REGISTERED'},{...m,qualificationStage:'VALIDATED_LOCKED'},{...m,testReportSha256:hex},{...m,regressionArtifactSha256:null},{...m,approvalStatus:'APPROVED'}]){
   expect(parseManifest(p,changed).ok).toBe(false);
  }
  expect(parseManifest(p,{...m,qualificationStage:'FAILED',failure:{stage:'FITTED',code:'FIXTURE',detail:'Constructed diagnostic failure'}}).ok).toBe(true);
  expect(parseManifest(p,{...m,qualificationStage:'FAILED'}).ok).toBe(false);
 });
 it('even a structurally approved manifest cannot self-authorize; evidence digest checked',()=>{
  const p=unwrap(parse(fixture())),m=manifest(p);
  Object.assign(m,{qualificationStage:'APPROVED',approvalStatus:'APPROVED',approvalDecisionId:'FIXTURE_ONLY',
   validationReportSha256:hex,testReportSha256:hex,coverageReportSha256:hex,closedLoopReportSha256:hex,
   browserParityReportSha256:hex,boundaryReportSha256:hex,performanceReportSha256:hex});
  const evidenceDigest=get(canonicalSha256({candidateIdentity:m.candidateIdentity,parameterSha256:m.parameterSha256,
   trainingConfigSha256:m.trainingConfigSha256,trainingLogSha256:m.trainingLogSha256,validationReportSha256:hex,testReportSha256:hex,coverageReportSha256:hex,closedLoopReportSha256:hex,browserParityReportSha256:hex,regressionArtifactSha256:hex,boundaryReportSha256:hex,performanceReportSha256:hex},MODEL_JSON_LIMITS));
  m.approval={decisionId:'FIXTURE_ONLY',actor:'Constructed test fixture',approvedAtUtc:'2026-01-01T00:00:00Z',scope:'No authorization',evidenceDigest};
  const a=unwrap(parseManifest(p,m));expect(admitApprovedModel(a)).toMatchObject({ok:false,reason:'ARTIFACT_NOT_APPROVED'});
  expect(resolveLearnedGain('BL.GAIN.ML.1',get(createPlant(plant(0,.6))),5000,{ok:true,value:a})).toMatchObject({status:'REJECTED',mlReason:'ARTIFACT_NOT_APPROVED',predictedGains:null,resolvedGain:null,rawFeatures:{mpKg:0,hM:.6},canonicalFeatures:{mpKg:0,hM:.45}});
  expect(parseManifest(p,{...m,approval:{...m.approval,evidenceDigest:hex}}).ok).toBe(false);
 });
 it('independent NumPy nonsymmetric orientation and canonical feature parity',()=>{
  const p=unwrap(parse(denseFixture()));
  // Independently generated from NumPy vector/matrix products, not TS inference.
  const cases=[
   [0,.3,[11.957914630350496,6.045201207861678,2.058334899323639]],
   [0,.6,[11.957914630350496,6.045201207861678,2.058334899323639]],
   [.8,.3,[12.36064491264339,5.244371925848433,2.2689273104875394]],
   [.8,.6,[13.302446244841645,5.181754232547185,2.3245206226796222]],
   [.13,.47,[12.146592401489986,5.923810121007401,2.0965148444618027]],
   [.57,.31,[12.182773003511933,5.3836894514424385,2.212814161985362]],
   [.401,.599,[12.814414057568424,5.676537407358287,2.1973866386394865]],
   [1e-12,.6,[12.35007142421588,6.084802125287975,2.0788178213719557]]
  ] as const;
  for(const [m,h,v] of cases){const g=get(inferModel(p,m,h));for(const [j,x] of [g.kp,g.ki,g.kd].entries())expect(Math.abs(x-v[j]!)).toBeLessThanOrEqual(Math.max(1e-9,1e-10*Math.abs(v[j]!)));}
  const f=denseFixture(),w=f.layers[1]!.weights;f.layers[1]!.weights=matrix(16,16,(i,j)=>w[j]![i]!);
  expect(Math.abs(get(inferModel(unwrap(parse(f)),.57,.31)).ki-5.3836894514424385)).toBeGreaterThan(.1);
  const values=Array.from({length:7},(_,i)=>get(inferModel(p,0,i===6?.6:.3+i*.05)));
  expect(values.every(v=>JSON.stringify(v)===JSON.stringify(values[0]))).toBe(true);
 });
 it('basis path, bias-first sum, finite tanh saturation, signed zero',()=>{
  const f=fixture([0,0,0]);f.xMean=[0,0];f.xScale=[1,1];f.yScale=[1,1,1];
  f.layers[0]!.weights[0]![7]=1000;f.layers[1]!.weights[7]![9]=1;f.layers[2]!.weights[9]![2]=-2;
  const v=get(inferModel(unwrap(parse(f)),.8,.6));
  expect(v).toEqual({kp:0,ki:0,kd:-2*Math.tanh(1)});
  expect(Object.is(v.kp,-0)).toBe(false);
 });
 it.each(['normalize','product','accumulation','denormalize'])('finite overflow rejection: %s',kind=>{
  const f=fixture();const big=Number.MAX_VALUE;
  if(kind==='normalize')f.xScale[0]=Number.MIN_VALUE;
  if(kind==='product'){f.xMean[0]=-1;f.xScale[0]=.1;f.layers[0]!.weights[0]![0]=big;}
  if(kind==='accumulation'){f.xMean[0]=0;f.xScale[0]=.8;f.layers[0]!.weights[0]![0]=big;f.layers[0]!.bias[0]=big;}
  if(kind==='denormalize'){f.layers[2]!.bias[0]=big;f.yScale[0]=2;}
  expect(inferModel(unwrap(parse(f)),.8,.6).ok).toBe(false);
 });
 it('regression projection exact orientation and independent moment ordering, no public admission',()=>{
  const f={weights:[[2,-1,.5],[-.5,3,2]],intercept:[10,4,2]},b=encode(f);
  const p=unwrap(parseRegressionProjection(b,sha256(b)));const m=.713,h=.573,u=m*h,v=u*h;
  expect(get(inferRegression(p,m,h))).toEqual({kp:10+2*u-.5*v,ki:4-u+3*v,kd:2+.5*u+2*v});
  expect(get(inferRegression(p,0,.6))).toEqual({kp:10,ki:4,kd:2});
  const actualPlant=get(createPlant(plant(0,.6))),features=get(featuresFromPlant(actualPlant.config,5000));
  expect(evaluateRegressionPrediction(p,actualPlant,features)).toMatchObject({reason:null,predictedGains:{kp:10,ki:4,kd:2}});
  expect(Object.isFrozen(p.weights[0])).toBe(true);expect(inferRegression({...p},m,h).ok).toBe(false);
  const bad=encode({...f,extra:0});expect(parseRegressionProjection(bad,sha256(bad)).ok).toBe(false);
  expect(resolveLearnedGain('BL.GAIN.SIMPLE_REGRESSION.1',get(createPlant(plant(m,h))),5000,null).mlReason).toBe('ARTIFACT_INCOMPATIBLE');
 });
 it('ordered public preflight, finite rejected diagnostics and real sampled stability',()=>{
  const p=get(createPlant(plant(0,.6))),f=get(featuresFromPlant(p.config,5000));
  expect(resolveLearnedGain('BL.GAIN.ML.1',null,10000,null).mlReason).toBe('UNSUPPORTED_PERIOD');
  expect(resolveLearnedGain('BL.GAIN.ML.1',null,5000,null).mlReason).toBe('FEATURE_INVALID');
  expect(resolveLearnedGain('BL.GAIN.ML.1',{...p,inertiaKgM2:1},5000,null).mlReason).toBe('FEATURE_INVALID');
  expect(resolveLearnedGain('BL.GAIN.ML.1',p,5000,null).mlReason).toBe('ARTIFACT_INVALID');
  expect(resolveLearnedGain('BL.GAIN.ML.1',p,5000,{ok:false,reason:'ARTIFACT_INCOMPATIBLE',detail:'Fixture mismatch'}).mlReason).toBe('ARTIFACT_INCOMPATIBLE');
  expect(evaluateLearnedPrediction(unwrap(parse(fixture([81,0,0]))),p,f)).toMatchObject({reason:'GAIN_OUT_OF_BOUNDS',predictedGains:{kp:81,ki:0,kd:0},stability:null});
  expect(checkPredictedGains(p,{kp:0,ki:0,kd:0}).reason).toBe('SAMPLED_UNSTABLE');
  expect(checkPredictedGains(p,{kp:p.gravityCoefficientNm,ki:0,kd:1}).reason).toBe('SAMPLED_BOUNDARY');
  expect(evaluateLearnedPrediction(unwrap(parse(fixture([8.6,5,1.27]))),p,f)).toMatchObject({reason:null,stability:{discrete:{status:'STABLE'}}});
  expect(checkPredictedGains({...p,inertiaKgM2:1},{kp:12,ki:6,kd:2}).reason).toBe('ANALYSIS_UNAVAILABLE');
 });
});
