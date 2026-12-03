import {describe,it,expect} from 'vitest';
import {createPlant} from '../../src/physics/plant.js';
import {continuousDesign,discreteDesign,exactZoh} from '../../src/control/gainDesign.js';
import type {Result} from '../../src/core/contracts.js';
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
const plant=(mpKg:number,hM:number)=>get(createPlant({modelId:'BL.PENDULUM.FIXED_PIVOT.1',modelVersion:'1.0.0',mpKg,hM}));
describe('BL02 gain design',()=>{
 it('nominal continuous target',()=>{const g=get(continuousDesign(plant(0,.6)));expect(g.kp).toBeCloseTo(8.7318,10);expect(g.ki).toBeCloseTo(5.184,10);expect(g.kd).toBeCloseTo(1.288,10);});
 for(const ts of [5000,10000,25000,50000])for(let m=0;m<=16;m++)for(let h=0;h<=6;h++){
  it('grid '+ts+' '+m+' '+h,()=>{
   const p=plant(m/20,(30+5*h)/100),z=get(exactZoh(p,ts)),g=get(discreteDesign(p,ts));
   expect(z.Ad.length).toBe(2);expect(z.B.length).toBe(2);expect(g.targetError).toBeLessThanOrEqual(1e-8);
   expect(Object.values(g.gains).every(Number.isFinite)).toBe(true);
  });
 }
 it('nominal independent SSOT author reference',()=>{const {gains:g}=get(discreteDesign(plant(0,.6),5000));expect(g.kp).toBeCloseTo(8.603784883,7);expect(g.ki).toBeCloseTo(5.046661546,7);expect(g.kd).toBeCloseTo(1.273265248,7);});
 it('loaded independent SSOT author reference',()=>{const {gains:g}=get(discreteDesign(plant(.55,.6),5000));expect(g.kp).toBeCloseTo(21.165997270,7);expect(g.ki).toBeCloseTo(13.359928951,7);expect(g.kd).toBeCloseTo(3.498489651,7);});
 it('zero payload height invariance',()=>{for(const ts of [5000,10000,25000,50000])expect(get(discreteDesign(plant(0,.3),ts))).toEqual(get(discreteDesign(plant(0,.6),ts)));});
});
