import {describe,it,expect} from 'vitest';
import type {Result,State} from '../../src/core/contracts.js';
import {rk4Step} from '../../src/runtime/rk4.js';
import {createDense,evaluateDense,denseTimeDerivative} from '../../src/runtime/dense.js';
import {advanceSample,nextStep,eventTime,HORIZON_US,SAMPLE_PERIODS_US,MAX_STEPS_US} from '../../src/runtime/schedule.js';
function get<T>(r:Result<T>):T{if(!r.ok)throw Error(r.detail);return r.value;}
const result=(x:State):Result<State>=>({ok:true,value:x});
describe('RK4 and dense runtime primitives',()=>{
 it('constant acceleration is reproduced by RK4 and Hermite',()=>{
 const t=get(rk4Step(([x,v],u,d)=>result([v,u+d]),[0,1],.125,2,2));
 expect(t.x1Trial).toEqual([.15625,1.5]);expect(t.f0).toEqual([1,4]);expect(t.f1).toEqual([1.5,4]);
 const p=get(createDense([0,1],t,.125));
 expect(get(evaluateDense(p,0))).toEqual([0,1]);expect(get(evaluateDense(p,1))).toEqual(t.x1Trial);
 expect(get(evaluateDense(p,.5))).toEqual([.0703125,1.25]);expect(denseTimeDerivative(p.theta,.5,.125)).toBe(1.25);
 });
 it('fourth-order convergence on harmonic oscillator',()=>{
 const f=([x,v]:State)=>result([v,-x]);
 const err=(n:number)=>{let s:State=[1,0];for(let i=0;i<n;i++)s=get(rk4Step(f,s,1/n,0,0)).x1Trial;return Math.hypot(s[0]-Math.cos(1),s[1]+Math.sin(1));};
 expect(err(10)/err(20)).toBeGreaterThan(15);
 });
 it('checks final derivative separately from k4',()=>{
 let calls=0;const r=rk4Step(()=>{calls++;return calls===5?{ok:false,code:'NUMERICAL_FAULT',detail:'injected endpoint failure',field:null}:result([1,0]);},[0,0],.001,0,0);
 expect(calls).toBe(5);expect(r.ok).toBe(false);
 });
 it('rejects overflow and invalid duration',()=>{expect(rk4Step(()=>result([Number.MAX_VALUE,0]),[0,0],2,0,0).ok).toBe(false);expect(rk4Step(()=>result([0,0]),[0,0],0,0,0).ok).toBe(false);});
 it('exact zero equilibrium',()=>expect(get(rk4Step(()=>result([0,0]),[0,0],.001,0,0)).x1Trial).toEqual([0,0]));
 for(const ts of SAMPLE_PERIODS_US)for(const h of MAX_STEPS_US)it('exact schedule '+ts+'/'+h,()=>{
 let tick=0,next=0,steps=0,samples=0,starts=0,ends=0;
 while(tick<HORIZON_US){if(tick===next){samples++;next=get(advanceSample(tick,ts));}const s=get(nextStep(tick,next,h));if(s.reachesPulseStart)starts++;if(s.reachesPulseEnd)ends++;expect(s.endUs).toBeGreaterThan(tick);tick=s.endUs;steps++;}
 expect(steps).toBe(HORIZON_US/h);expect(samples).toBe(HORIZON_US/ts);expect(starts).toBe(1);expect(ends).toBe(1);
 });
 it('event endpoints preserve exact ticks',()=>{const s=get(nextStep(2499750,2500000,250));expect(get(eventTime(s,0))).toBe(s.startS);expect(get(eventTime(s,1))).toBe(2.5);expect(get(eventTime(s,.5))).toBeGreaterThan(s.startS);expect(eventTime(s,Number.MIN_VALUE).ok).toBe(false);});
});
