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
