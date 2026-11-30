/** BL05 §12.2: diagnostic arithmetic is not public admission. */
import type {Gains,PlantDefinition,PreflightReport,MLRejectReason,StabilityReport} from '../core/contracts.js';
import {featuresFromPlant,validatedFeaturePlant} from './features.js';
import type {FeatureIdentity} from './features.js';
import {admitApprovedModel} from './artifact.js';
import type {ArtifactResult,ValidatedModel,ValidatedParameters,ValidatedRegressionCoefficients} from './artifact.js';
import {inferModel,inferRegression} from './inference.js';
import {analyzeStability} from '../control/stability.js';
type Diagnostic=Readonly<{reason:MLRejectReason|null;detail:string|null;stability:StabilityReport|null}>;
/** No resolved gain or execution authority is returned by this diagnostic. */
export function checkPredictedGains(plant:PlantDefinition,gains:Gains):Diagnostic{
 const reject=(reason:MLRejectReason,detail:string,stability:StabilityReport|null=null)=>Object.freeze({reason,detail,stability});
 if(![gains.kp,gains.ki,gains.kd].every(Number.isFinite))return reject('INFERENCE_NONFINITE','Nonfinite gain');
 if(gains.kp<0||gains.kp>80||gains.ki<0||gains.ki>120||gains.kd<0||gains.kd>20)return reject('GAIN_OUT_OF_BOUNDS','Predicted gain outside declared bounds');
 const s=analyzeStability(plant,gains,5000);
 if(!s.ok)return reject('ANALYSIS_UNAVAILABLE',s.detail);
 const a=s.value;
 if(a.continuous.status==='ANALYSIS_UNAVAILABLE'||a.discrete.status==='ANALYSIS_UNAVAILABLE')return reject('ANALYSIS_UNAVAILABLE',a.diagnostic??'Required local analysis unavailable',a);
 if(a.discrete.status==='BOUNDARY')return reject('SAMPLED_BOUNDARY','Sampled spectrum on boundary',a);
 if(a.discrete.status==='UNSTABLE')return reject('SAMPLED_UNSTABLE','Sampled spectrum unstable',a);
 return Object.freeze({reason:null,detail:null,stability:a});
}
/** Shared numerical evaluation for unit fixtures and the future private
 * qualification adapter. Returns diagnostics only, never an applied gain.
 */
export function evaluateLearnedPrediction(model:ValidatedParameters,plant:PlantDefinition,f:FeatureIdentity):Readonly<Diagnostic & {predictedGains:Gains|null}>{
 const v=inferModel(model,f.pair[0],f.pair[1]);
 if(!v.ok)return Object.freeze({reason:'INFERENCE_NONFINITE',detail:v.detail,stability:null,predictedGains:null});
 return Object.freeze({...checkPredictedGains(plant,v.value),predictedGains:v.value});
}
/** The non-neural comparator shares local admissibility but no public resolver. */
export function evaluateRegressionPrediction(model:ValidatedRegressionCoefficients,plant:PlantDefinition,f:FeatureIdentity):Readonly<Diagnostic & {predictedGains:Gains|null}>{
 const v=inferRegression(model,f.pair[0],f.pair[1]);
 if(!v.ok)return Object.freeze({reason:'INFERENCE_NONFINITE',detail:v.detail,stability:null,predictedGains:null});
 return Object.freeze({...checkPredictedGains(plant,v.value),predictedGains:v.value});
}
const featureFields=(f:FeatureIdentity|null)=>({rawFeatures:f?.rawFeatures??null,canonicalFeatures:f?.canonicalFeatures??null,featureKey:f?.featureKey??null});
function rejected(reason:MLRejectReason,detail:string,f:FeatureIdentity|null=null,predictedGains:Gains|null=null,stability:StabilityReport|null=null):PreflightReport{
 return Object.freeze({status:'REJECTED',code:'ML_REJECTED',detail,mlReason:reason,predictedGains,stability,resolvedGain:null,...featureFields(f)});
}
/** Public path: only the trusted build capability may grant approval.
 * The artifact result preserves the primary parser error. No fallback.
 */
export function resolveLearnedGain(sourceId:unknown,plant:unknown,tsUs:unknown,artifact:ArtifactResult<ValidatedModel>|null):PreflightReport{
 if(sourceId!=='BL.GAIN.ML.1')return rejected('ARTIFACT_INCOMPATIBLE','Unsupported public learned source');
 if(tsUs!==5000)return rejected('UNSUPPORTED_PERIOD','Learned source requires 5000 us');
 const p=validatedFeaturePlant(plant);if(!p.ok)return rejected('FEATURE_INVALID',p.detail);
 const c=featuresFromPlant(p.value.config,tsUs);if(!c.ok)return rejected('FEATURE_INVALID',c.detail);
 const f=c.value;
 if(!artifact)return rejected('ARTIFACT_INVALID','Missing model artifact',f);
 if(!artifact.ok)return rejected(artifact.reason,artifact.detail,f);
 const a=admitApprovedModel(artifact.value);if(!a.ok)return rejected(a.reason,a.detail,f);
 const s=evaluateLearnedPrediction(a.value.parameters,p.value,f),g=s.predictedGains;
 if(s.reason!==null)return rejected(s.reason,s.detail??s.reason,f,g,s.stability);
 if(!g||!s.stability)return rejected('ANALYSIS_UNAVAILABLE','Missing admitted prediction or spectrum',f);
 return Object.freeze({status:'ACCEPTED',code:null,detail:null,mlReason:null,predictedGains:g,stability:s.stability,...featureFields(f),
  resolvedGain:Object.freeze({sourceId:'BL.GAIN.ML.1',gains:g,targetId:'BL.GAIN.ZOH_PP.1',targetVersion:'1.0.0',designMpKg:null,designHM:null,designScale:1,designArtifactSha256:null,modelArtifactSha256:a.value.parameters.parameterSha256,admissibility:'ACCEPTED'})});
}
