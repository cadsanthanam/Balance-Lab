import {describe,it,expect} from 'vitest';
import type {Result,State} from '../../src/core/contracts.js';
import {realRoots,nextUp,nextDown,exactPolynomialSign} from '../../src/runtime/roots.js';
import {createDense} from '../../src/runtime/dense.js';
import {locateTrialEvent,resolveTrialEvent,TILT_LIMIT_RAD} from '../../src/runtime/events.js';
import {rk4Step} from '../../src/runtime/rk4.js';
import {nextStep} from '../../src/runtime/schedule.js';
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
function positions(c:number[]){return get(realRoots(c)).roots.map(r=>r.representativeQ);}
describe('certified real roots',()=>{
 it('two interior roots with equal endpoint sign',()=>{const p=positions([-.125,1,-1]);expect(p.length).toBe(2);expect(p[0]).toBeCloseTo((1-Math.sqrt(.5))/2,9);expect(p[1]).toBeCloseTo((1+Math.sqrt(.5))/2,9);});
 it('exact tangent and triple root preserve multiplicity-independent identity',()=>{for(const c of [[-.25,1,-1],[-.125,.75,-1.5,1]])expect(get(realRoots(c)).roots).toEqual([{loQ:.5,hiQ:.5,representativeQ:.5,exact:true}]);});
 it('near miss and clear miss are not snapped',()=>{expect(get(realRoots([-.25-1e-10,1,-1])).kind).toBe('NONE');expect(get(realRoots([-.25-1e-6,1,-1])).kind).toBe('NONE');});
 it('endpoint and singleton domain',()=>{expect(get(realRoots([-.25,.25])).roots[0]).toEqual({loQ:1,hiQ:1,representativeQ:1,exact:true});expect(get(realRoots([-.5,1],{lo:.5,hi:.5})).kind).toBe('FINITE');expect(get(realRoots([-.5,1],{lo:.25,hi:.25})).kind).toBe('NONE');});
 it('zero and constant polynomial',()=>{expect(get(realRoots([0,0,0])).kind).toBe('ALL');expect(get(realRoots([1,0,0])).kind).toBe('NONE');});
 it('partial query includes only roots in accepted domain',()=>expect(positions([.1875,-1,1])).toHaveLength(2));
 it('partial query clips second root',()=>expect(get(realRoots([.1875,-1,1],{hi:.5})).roots.map(r=>r.representativeQ)).toEqual([.25]));
 it('nonrepresentable rational enclosure is outward',()=>{const r=get(realRoots([-1,3])).roots[0]!;expect(r.exact).toBe(false);expect(r.loQ).toBe(1/3);expect(r.hiQ).toBe(nextUp(1/3));});
 it('invalid input and observed cancellation',()=>{expect(realRoots([NaN,1]).ok).toBe(false);const r=realRoots([-.25,1,-1],{cancelled:()=>true});expect(r.ok).toBe(false);if(!r.ok)expect(r.code).toBe('CANCELLED');});
});
describe('physical first contact',()=>{
 const P=TILT_LIMIT_RAD;
 const make=(x0:State,x1Trial:State,f0:State,f1:State,dt=1)=>get(createDense(x0,{x1Trial,f0,f1},dt));
 it('positive contact despite both endpoints inside',()=>{
  const d=make([P-.125,1],[P-.125,-1],[1,-2],[-1,-2]);
  const v=get(locateTrialEvent(d));expect(v.contact?.sign).toBe(1);expect(v.contact?.root.representativeQ).toBeCloseTo((1-Math.sqrt(.5))/2,8);
 });
 it('negative boundary first contact',()=>{
  const d=make([-P+.25,-.5],[-P-.25,-.5],[-.5,0],[-.5,0]);
  const v=get(locateTrialEvent(d));expect(v.contact?.sign).toBe(-1);expect(v.contact?.root.representativeQ).toBeCloseTo(.5,9);
 });
 it('tangency is mandatory diagnostic case',()=>{
  const d=make([P-.25,1],[P-.25,-1],[1,-2],[-1,-2]);
  const v=get(locateTrialEvent(d));expect(v.contact?.root.representativeQ).toBe(.5);expect(v.nearGrazing).toBe(true);
 });
 it('near miss and clear miss remain distinct',()=>{
  for(const [gap,near] of [[1e-10,true],[1e-6,false]] as const){
   const d=make([P-.25-gap,1],[P-.25-gap,-1],[1,-2],[-1,-2]);const v=get(locateTrialEvent(d));expect(v.contact).toBeNull();expect(v.nearGrazing).toBe(near);
  }
 });
 it('exact right endpoint',()=>{const v=get(locateTrialEvent(make([P-.25,.25],[P,.25],[.25,0],[.25,0])));expect(v.contact?.root.exact).toBe(true);expect(v.contact?.qualityFlags).toContain('ENDPOINT_ROOT');});
 it('constant zero is certified interior',()=>{const v=get(locateTrialEvent(make([0,0],[0,0],[0,0],[0,0])));expect(v.contact).toBeNull();expect(v.nearGrazing).toBe(false);expect(v.certifiedDistanceLowerRad).toBeGreaterThan(1);});
 it('two and four diagnostic paths confirm an original slow transversal contact',()=>{
  const s=get(nextStep(0,5000,1000)),x:State=[P-1e-5,.02];
  const f=(a:State):Result<State>=>({ok:true,value:[a[1],0]});
  const trial=get(rk4Step(f,x,s.dtS,0,0)),d=get(createDense(x,trial,s.dtS));
  const v=resolveTrialEvent(d,s,f,0,0,0);expect(v.fault).toBeNull();expect(v.contact?.qualityFlags).toContain('REFINEMENT_CONFIRMED');expect(v.investigation?.diagnosticAttempts).toBeLessThanOrEqual(6);
  expect(resolveTrialEvent(d,s,f,0,0,128).fault?.code).toBe('RESOURCE_LIMIT');
 });
});

it('certified endpoint sign uses strict enclosure or exact fallback, including cancellation-prone coefficients',()=>{
 for(const [c,level,q,sign] of [
  [[1,2,3,4],0,1,1],[[0,0,0,0],0,1,0],[[1,-1],0,1,0],
  [[1,Number.MIN_VALUE,-1],0,1,1],[[1,-Number.MIN_VALUE,-1],0,1,-1],
  [[nextUp(1)],1,0,1],[[nextDown(1)],1,0,-1]
 ] as const)expect(exactPolynomialSign(c,level,q)).toBe(sign);
 expect(exactPolynomialSign([0,0,1],0,0,true)).toBe(0);
 expect(exactPolynomialSign([0,-1,1],0,.5,true)).toBe(0);
});

describe('Wave 9B-D2A binary64 adjacent-value parity',()=>{
 it('matches original BigUint64 arithmetic across boundaries and 16384 deterministic bit patterns',()=>{
  const v=new DataView(new ArrayBuffer(8));
  function reference(x:number){if(x===Infinity||Number.isNaN(x))return x;if(x===0)return Number.MIN_VALUE;v.setFloat64(0,x);v.setBigUint64(0,v.getBigUint64(0)+(x>0?1n:-1n));return v.getFloat64(0);}
  const check=(x:number)=>{expect(Object.is(nextUp(x),reference(x))).toBe(true);expect(Object.is(nextDown(x),-reference(-x))).toBe(true);};
  for(const x of [0,-0,NaN,Infinity,-Infinity,Number.MIN_VALUE,-Number.MIN_VALUE,2**-1022,-(2**-1022),1,-1,Number.MAX_VALUE,-Number.MAX_VALUE,2**32,2**-32])check(x);
  for(const bits of [0x000fffffffffffffn,0x0010000000000000n,0x3ff00000ffffffffn,0x3ff0000100000000n,0xbff00000ffffffffn,0xbff0000100000000n,0x7fefffffffffffffn,0xffefffffffffffffn]){
   v.setBigUint64(0,bits);check(v.getFloat64(0));
  }
  let seed=0x91e10da5;
  const word=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed>>>0;};
  for(let i=0;i<16384;i++){v.setUint32(0,word());v.setUint32(4,word());check(v.getFloat64(0));}
 });
});
