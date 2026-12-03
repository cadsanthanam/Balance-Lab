/** BL05-R001/R002, §9.2 and BL07 §12.1: exact binary64 feature identity. */
import type {Features,Result} from '../core/contracts.js';
import {validatePlantConfig,validatePlantDefinition} from '../physics/plant.js';
import {finiteRange} from '../core/validation.js';

export const FEATURE_ID='BL.FEATURE.MASS_HEIGHT.1' as const;
export const FEATURE_VERSION='1.0.0' as const;
export const FEATURE_NAMES=Object.freeze(['mp_kg','h_m'] as const);
export const FEATURE_UNITS=Object.freeze(['kg','m'] as const);
export const FEATURE_DOMAIN=Object.freeze({mpMinKg:0,mpMaxKg:.8,hMinM:.3,hMaxM:.6});
export const ZERO_PAYLOAD_CANONICAL_H_M=.45;
export const ML_SAMPLE_US=5000;
export type FeaturePair=readonly [number,number];
export type FeatureIdentity=Readonly<{rawFeatures:Features;canonicalFeatures:Features;pair:FeaturePair;featureKey:string}>;
const fail=(detail:string,field:string):Result<never>=>({ok:false,code:'ML_REJECTED',detail,field});
/** Pair only: no experiment variables or target calculation accepted. */
export function canonicalizeFeatures(mp:unknown,h:unknown):Result<FeatureIdentity>{
 const mass=finiteRange(0,.8)(mp,'/mpKg');if(!mass.ok)return fail('Invalid payload mass','/mpKg');
 const height=finiteRange(.3,.6)(h,'/hM');if(!height.ok)return fail('Invalid payload height','/hM');
 const m=mass.value===0?0:mass.value,raw=Object.freeze({mpKg:m,hM:height.value});
 const c=Object.freeze({mpKg:m,hM:m===0?ZERO_PAYLOAD_CANONICAL_H_M:height.value});
 const pair=Object.freeze([c.mpKg,c.hM] as const);
 const bytes=new Uint8Array(16),view=new DataView(bytes.buffer);
 view.setFloat64(0,pair[0],false);view.setFloat64(8,pair[1],false);
 const key=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
 return {ok:true,value:Object.freeze({rawFeatures:raw,canonicalFeatures:c,pair,featureKey:key})};
}
/** Defensive boundary: complete immutable physical configuration, no coercion. */
export function featuresFromPlant(config:unknown,tsUs:unknown):Result<FeatureIdentity>{
 if(tsUs!==ML_SAMPLE_US)return fail('Unsupported learned-gain sampling period','/tsUs');
 const p=validatePlantConfig(config);if(!p.ok)return fail(p.detail,p.field??'/plant');
 return canonicalizeFeatures(p.value.mpKg,p.value.hM);
}
/** Diagnostic OLS features; same canonical validation, no learned or exact design call. */
export function momentFeatures(mp:unknown,h:unknown):Result<FeaturePair>{
 const c=canonicalizeFeatures(mp,h);if(!c.ok)return c;
 const [m,z]=c.value.pair,u=m*z,v=u*z;
 if(!Number.isFinite(u)||!Number.isFinite(v))return fail('Nonfinite moment feature','/plant');
 return {ok:true,value:Object.freeze([u===0?0:u,v===0?0:v] as const)};
}

/** Revalidate actual derived physical state before learned admission. */
export const validatedFeaturePlant=validatePlantDefinition;
