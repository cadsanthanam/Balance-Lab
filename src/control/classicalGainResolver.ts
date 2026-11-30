/** BL02-R010/R014: classical source resolution; no network or implicit fallback. */
import type {GainSpec,Gains,PlantDefinition,ResolvedGain,Result} from '../core/contracts.js';
import {createPlant,validatePlantDefinition} from '../physics/plant.js';
import {continuousDesign,discreteDesign} from './gainDesign.js';
import {analyzeStability} from './stability.js';
import {validateGains} from './pid.js';
import {isValidatedFixedDesign} from './fixedDesign.js';
import type {ValidatedFixedDesign} from './fixedDesign.js';
const invalid=(detail:string):Result<never>=>({ok:false,code:'INVALID_CONFIGURATION',detail,field:null});
const fail=(detail:string):Result<never>=>({ok:false,code:'DESIGN_FAILURE',detail,field:null});
export function resolveClassicalGain(spec:GainSpec,plant:PlantDefinition,tsUs:number,fixedDesign:ValidatedFixedDesign|null):Result<ResolvedGain>{
 const p=validatePlantDefinition(plant);if(!p.ok)return p;
 if(![5000,10000,25000,50000].includes(tsUs)||!spec||typeof spec!=='object')return invalid('Invalid gain resolution input');
 const id=spec.sourceId;
 const expected=id==='BL.GAIN.MANUAL.1'?['gains','sourceId']:id==='BL.GAIN.CONTINUOUS.1'?['designHM','designMpKg','sourceId']:['sourceId'];
 if(Reflect.ownKeys(spec).length!==expected.length||expected.some(k=>!Object.prototype.hasOwnProperty.call(spec,k)))return invalid('Unexpected gain spec fields');
 let gains:Gains,designMpKg:number|null=null,designHM:number|null=null,designScale:number|null=null,designArtifactSha256:string|null=null,targetId:string|null=null;
 if(id==='BL.GAIN.MANUAL.1'){const g=validateGains(spec.gains);if(!g.ok)return g;gains=g.value;}
 else if(id==='BL.GAIN.FIXED_MINIMAX.1'){
  if(!isValidatedFixedDesign(fixedDesign)||fixedDesign.targetId!=='BL.GAIN.ZOH_PP.1'||fixedDesign.targetVersion!=='1.0.0'||!(/^[a-f0-9]{64}$/).test(fixedDesign.rawSha256)||fixedDesign.rows.length!==4)return fail('Missing validated fixed design');
  const row=fixedDesign.rows.find(r=>r.tsUs===tsUs);if(!row)return fail('Missing fixed period row');
  ({gains,designMpKg,designHM,designScale}=row);designArtifactSha256=fixedDesign.rawSha256;targetId='BL.GAIN.ZOH_PP.1';
 }else if(id==='BL.GAIN.NOMINAL.1'||id==='BL.GAIN.SCHEDULED.1'||id==='BL.GAIN.CONTINUOUS.1'){
  designMpKg=id==='BL.GAIN.NOMINAL.1'?0:id==='BL.GAIN.CONTINUOUS.1'?spec.designMpKg:p.value.config.mpKg;
  designHM=id==='BL.GAIN.NOMINAL.1'?.6:id==='BL.GAIN.CONTINUOUS.1'?spec.designHM:p.value.config.hM;designScale=1;
  const design=createPlant({modelId:'BL.PENDULUM.FIXED_PIVOT.1',modelVersion:'1.0.0',mpKg:designMpKg,hM:designHM});if(!design.ok)return design;
  if(id==='BL.GAIN.CONTINUOUS.1'){const d=continuousDesign(design.value);if(!d.ok)return d;gains=d.value;targetId='BL.GAIN.CONT_PP.1';}
  else{const d=discreteDesign(design.value,tsUs);if(!d.ok)return d;if(!d.value.inBounds)return fail('Automatic gain outside bounds');gains=d.value.gains;targetId='BL.GAIN.ZOH_PP.1';}
 }else return invalid('Source not supported by classical resolver');
 const valid=validateGains(gains);if(!valid.ok)return id==='BL.GAIN.MANUAL.1'?valid:fail('Resolved gains outside bounds');
 const analysis=analyzeStability(p.value,valid.value,tsUs);if(!analysis.ok)return analysis;
 if(id!=='BL.GAIN.MANUAL.1'&&(analysis.value.continuous.status==='ANALYSIS_UNAVAILABLE'||analysis.value.discrete.status==='ANALYSIS_UNAVAILABLE'))return {ok:false,code:'ANALYSIS_UNAVAILABLE',detail:analysis.value.diagnostic??'Unavailable local spectrum',field:null};
 return {ok:true,value:Object.freeze({sourceId:id,gains:valid.value,targetId,targetVersion:targetId?'1.0.0':null,designMpKg,designHM,designScale,designArtifactSha256,modelArtifactSha256:null,admissibility:'ACCEPTED'})};
}
