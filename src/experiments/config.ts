/** BL04 §8 / BL07-R006: strict public configuration admission and canonical override provenance. */
import type {ExperimentConfig,GainSpec,LaneConfig,Result} from '../core/contracts.js';
import {ANTI_WINDUP_MODES} from '../core/contracts.js';
import {exactObject,arrayOf,enumeration,literal,finiteRange,stringValue,validate,oneOf} from '../core/validation.js';
import type {Schema} from '../core/validation.js';
import {canonicalBytes} from '../core/canonical.js';
import {THETA_INIT_MAX_RAD} from '../physics/plant.js';
import {EXPERIMENT_IDS,makePreset} from './presets.js';
const ok=<T>(value:T):Result<T>=>({ok:true,value});
const bad=(field:string,detail:string):Result<never>=>({ok:false,code:'INVALID_CONFIGURATION',field,detail});
const manual=exactObject({sourceId:literal('BL.GAIN.MANUAL.1'),gains:exactObject({kp:finiteRange(0,80),ki:finiteRange(0,120),kd:finiteRange(0,20)})});
const continuous=exactObject({sourceId:literal('BL.GAIN.CONTINUOUS.1'),designMpKg:finiteRange(0,.8),designHM:finiteRange(.3,.6)});
const automatic=exactObject({sourceId:enumeration(['BL.GAIN.NOMINAL.1','BL.GAIN.FIXED_MINIMAX.1','BL.GAIN.SCHEDULED.1','BL.GAIN.ML.1'] as const)});
const gainSchema:Schema<GainSpec>=oneOf(manual,continuous,automatic);
const laneSchema:Schema<LaneConfig>=exactObject({laneId:enumeration(['lane-1','lane-2','lane-3','lane-4'] as const),gainSpec:gainSchema,antiWindup:enumeration(ANTI_WINDUP_MODES)});
const schema:Schema<ExperimentConfig>=exactObject({
 schemaId:literal('BL.RUN_CONFIG.1'),schemaVersion:literal('1.0.0'),experimentId:enumeration(EXPERIMENT_IDS),experimentVersion:literal('1.0.0'),
 overrides:arrayOf(stringValue(64,1),0,16),comparisonFactor:enumeration(['GAIN_SOURCE','MANUAL_GAINS','ANTI_WINDUP'] as const),
 plant:exactObject({modelId:literal('BL.PENDULUM.FIXED_PIVOT.1'),modelVersion:literal('1.0.0'),mpKg:finiteRange(0,.8),hM:finiteRange(.3,.6)}),
 theta0Rad:finiteRange(-THETA_INIT_MAX_RAD,THETA_INIT_MAX_RAD),disturbanceNm:finiteRange(-5,5),capNm:finiteRange(2,20),
 tsUs:enumeration([5000,10000,25000,50000] as const),hmaxUs:enumeration([250,500,1000] as const),horizonUs:literal(8000000),seed:literal(null),
 lanes:arrayOf(laneSchema,1,4),runtimeId:literal('BL.RUNTIME.SAMPLE_HOLD_RK4.1'),runtimeVersion:literal('1.0.0'),metricsId:literal('BL.METRICS.DENSE.1'),metricsVersion:literal('1.0.0')
});
const limits=Object.freeze({maxBytes:16384,maxDepth:16,maxTokens:2048,maxTokenChars:256,maxContainerEntries:64});
function canonical(v:unknown):string{
 const r=canonicalBytes(v,limits);if(!r.ok)throw Error(r.detail);return new TextDecoder().decode(r.value);
}
function factor(c:ExperimentConfig):Result<ExperimentConfig>{
 const lanes=c.lanes;
 for(let i=0;i<lanes.length;i++){
  const l=lanes[i]!;
  if(l.laneId!=='lane-'+(i+1))return bad('/lanes/'+i+'/laneId','Lane identity must match declared position');
  if(l.gainSpec.sourceId==='BL.GAIN.ML.1'&&c.tsUs!==5000)return bad('/lanes/'+i+'/gainSpec/sourceId','ML requires the 5000 us period');
 }
 const distinct=<T>(a:readonly T[])=>new Set(a).size===a.length;
 const modes=lanes.map(l=>l.antiWindup),specs=lanes.map(l=>canonical(l.gainSpec));
 if(c.comparisonFactor==='GAIN_SOURCE'){
  if(!distinct(lanes.map(l=>l.gainSpec.sourceId))||new Set(modes).size!==1)return bad('/lanes','Gain-source comparison requires distinct source IDs and one anti-windup mode');
 }else if(c.comparisonFactor==='MANUAL_GAINS'){
  if(lanes.length<2||lanes.some(l=>l.gainSpec.sourceId!=='BL.GAIN.MANUAL.1')||!distinct(specs)||new Set(modes).size!==1)return bad('/lanes','Manual comparison requires two to four distinct manual gain triples and one mode');
 }else if(lanes.length<2||lanes.length>3||new Set(specs).size!==1||!distinct(modes))return bad('/lanes','Anti-windup comparison requires identical gain specs and distinct modes');
 return ok(c);
}
function differences(c:ExperimentConfig,base:ExperimentConfig):readonly string[]{
 const paths:string[]=[];
 for(const k of ['comparisonFactor','theta0Rad','disturbanceNm','capNm','tsUs','hmaxUs'] as const)if(c[k]!==base[k])paths.push('/'+k);
 for(const k of ['mpKg','hM'] as const)if(c.plant[k]!==base.plant[k])paths.push('/plant/'+k);
 if(canonical(c.lanes)!==canonical(base.lanes))paths.push('/lanes');
 return Object.freeze(paths.sort());
}
function admit(input:unknown,recompute:boolean):Result<ExperimentConfig>{
 const r=validate(schema,input);if(!r.ok)return r;
 try{
  const c=r.value,f=factor(c);if(!f.ok)return f;
  const p=makePreset(c.experimentId);if(!p.ok)return p;
  const overrides=differences(c,p.value);
  if(!recompute&&(overrides.length!==c.overrides.length||overrides.some((v,i)=>v!==c.overrides[i])))return bad('/overrides','Override list differs from exact canonical preset changes');
  return ok(Object.freeze({...c,overrides}));
 }catch(e){return bad('/lanes',e instanceof Error?e.message:'Configuration canonicalization failed');}
}
/** Untrusted persisted/imported config: never silently repair override claims. */
export function validateExperimentConfig(input:unknown):Result<ExperimentConfig>{return admit(input,false);}
/** Draft construction only: compute override claims rather than trust editable metadata. */
export function commitDraft(input:unknown):Result<ExperimentConfig>{return admit(input,true);}
