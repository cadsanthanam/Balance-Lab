import { describe, expect, test } from 'vitest';
import type { PlantConfig, Result, State } from '../../src/core/contracts.js';
import { degreesToRadians, radiansToDegrees } from '../../src/core/units.js';
import { parseStrictJson, MODEL_JSON_LIMITS } from '../../src/core/strictJson.js';
import { createPlant, derivative, energy, initialState, linearize, power, validatePlantDefinition, THETA_INIT_MAX_RAD, THETA_INIT_DEFAULT_RAD, TILT_LIMIT_RAD } from '../../src/physics/plant.js';
import { actuator, validateCap, ACTUATOR_PROFILE_ID } from '../../src/physics/actuator.js';
import { observe, SENSOR_PROFILE_ID } from '../../src/physics/sensors.js';
import { disturbanceAtTick, validateDisturbance, DISTURBANCE_PROFILE_ID, PULSE_START_US, PULSE_END_US } from '../../src/physics/disturbance.js';

function ok<T>(r:Result<T>):T{if(!r.ok)throw Error(r.code+': '+r.detail);return r.value;}
const cfg=(mpKg=0.55,hM=0.6):PlantConfig=>({modelId:'BL.PENDULUM.FIXED_PIVOT.1',modelVersion:'1.0.0',mpKg,hM});
const plant=(m=0.55,h=0.6)=>ok(createPlant(cfg(m,h)));
function close(actual:number,expected:number,context=''):void{
  expect(Number.isFinite(actual),context).toBe(true);
  expect(Math.abs(actual-expected),context).toBeLessThanOrEqual(Math.max(1e-12,1e-12*Math.abs(expected)));
}
function adjacent(x:number,direction:-1|1):number{
  if(x===0)return direction*Number.MIN_VALUE;
  const v=new DataView(new ArrayBuffer(8));v.setFloat64(0,x);
  const bits=v.getBigUint64(0);
  v.setBigUint64(0,bits+(x>0?BigInt(direction):-BigInt(direction)));return v.getFloat64(0);
}
function reference(m:number,h:number){
  // Simpson integration is exact for the rod's degree-1 and degree-2 moments.
  const integrate=(f:(r:number)=>number)=>0.6/6*(f(0)+4*f(0.3)+f(0.6));
  const I=integrate(r=>r*r/0.6)+m*h*h;
  const q=integrate(r=>r/0.6)+m*h;
  const G=9.81*q;
  return {I,q,G,rc:q/(1+m)};
}
const grid=Array.from({length:17},(_,i)=>Array.from({length:7},(_,j)=>[i/20,(6+j)/20] as const)).flat();
const angleGrid=[-Math.PI/3,-0.2,0,0.2,Math.PI/3];
const rateGrid=[-3,0,3],torqueGrid=[-2,0,2],pulseGrid=[-5,0,5];

describe('PHY-T01–T04/T18 independent physical constants and exact equilibrium',()=>{
  test.each([
    [0,0.3,0.12,2.943,0.3],
    [0,0.6,0.12,2.943,0.3],
    [0.55,0.6,0.318,6.1803,0.63/1.55],
    [0.8,0.6,0.408,7.6518,0.78/1.8],
    [0.8,0.3,0.192,5.2974,0.3],
    [0.8,0.4,0.248,6.0822,0.62/1.8]
  ])('named constants m=%s h=%s',(m,h,I,G,rc)=>{
    const p=plant(m,h);close(p.inertiaKgM2,I);close(p.gravityCoefficientNm,G);close(p.centerOfMassM,rc);
  });
  test.each(grid)('integrated rod moments, immutable config and equilibrium m=%s h=%s',(m,h)=>{
    const config=cfg(m,h),p=ok(createPlant(config)),ref=reference(m,h);
    expect(p.config).toEqual(config);expect(p.config).not.toBe(config);expect(Object.isFrozen(p)).toBe(true);expect(Object.isFrozen(p.config)).toBe(true);
    expect([p.rodMassKg,p.rodLengthM,p.gravityMS2,p.dampingNmSRad]).toEqual([1,0.6,9.81,0.08]);
    close(p.inertiaKgM2,ref.I);close(p.gravityCoefficientNm,ref.G);close(p.centerOfMassM,ref.rc);
    expect(p.inertiaKgM2).toBeGreaterThan(0);expect(p.gravityCoefficientNm).toBeGreaterThan(0);expect(p.centerOfMassM).toBeLessThanOrEqual(0.6);
    const zero=ok(derivative(p,[0,0],0,0));expect(zero[0]===0&&zero[1]===0).toBe(true);
    expect(ok(derivative(p,[0.001,0],0,0))[1]).toBeGreaterThan(0);
    expect(ok(derivative(p,[-0.001,0],0,0))[1]).toBeLessThan(0);
    expect(ok(validatePlantDefinition(p))).toEqual(p);
    if(m<0.8){const q=plant(m+0.01,h);expect(q.inertiaKgM2).toBeGreaterThan(p.inertiaKgM2);expect(q.gravityCoefficientNm).toBeGreaterThan(p.gravityCoefficientNm);}
    if(h<0.6){const q=plant(m,h+0.01);expect(q.inertiaKgM2).toBeGreaterThanOrEqual(p.inertiaKgM2);expect(q.gravityCoefficientNm).toBeGreaterThanOrEqual(p.gravityCoefficientNm);}
    if(h===0.4)close(linearize(p).A[1][0],24.525);
  });
  test('zero mass retains configured h while all derived dynamics agree at seven heights',()=>{
    const p0=plant(0,0.3);
    for(let j=0;j<7;j++){
      const h=(6+j)/20,p=plant(0,h);
      expect(p.config.hM).toBe(h);expect(p.inertiaKgM2).toBe(p0.inertiaKgM2);expect(p.gravityCoefficientNm).toBe(p0.gravityCoefficientNm);
      expect(linearize(p)).toEqual(linearize(p0));expect(ok(derivative(p,[0.2,-0.7],2,-1))).toEqual(ok(derivative(p0,[0.2,-0.7],2,-1)));
    }
    const draft={...cfg()};const frozen=ok(createPlant(draft));draft.mpKg=0;expect(frozen.config.mpKg).toBe(0.55);
  });
});
describe('PHY-T05–T10/T14 independent derivative and power fixtures',()=>{
  test.each([
    [0,0,1,0,8.333333333333333],
    [Math.PI/6,0,0,0,12.2625],
    [0,1,0,0,-2/3],
    [Math.PI/6,0,-1.4715,0,0]
  ])('closed form theta=%s omega=%s tau=%s d=%s',(theta,omega,tau,d,expected)=>{
    const p=plant(0,0.6);
    close(ok(derivative(p,[theta,omega],tau,d))[1],expected);
    close(ok(derivative(p,[-theta,-omega],-tau,-d))[1],-expected);
  });
  test.each(grid)('135 states, sign symmetry, distributed moment and energy chain rule m=%s h=%s',(m,h)=>{
    const p=plant(m,h),ref=reference(m,h);
    let count=0;
    for(const theta of angleGrid)for(const omega of rateGrid)for(const tau of torqueGrid)for(const d of pulseGrid){
      const label=JSON.stringify({m,h,theta,omega,tau,d});
      const state:State=[theta,omega],f=ok(derivative(p,state,tau,d)),mirror=ok(derivative(p,[-theta,-omega],-tau,-d));
      // Direct gravitational moment from independent distributed-mass quadrature.
      const moment=(r:number)=>9.81*Math.sin(theta)*r/0.6;
      const grav=0.6/6*(moment(0)+4*moment(0.3)+moment(0.6))+9.81*Math.sin(theta)*m*h;
      const alpha=(tau+d+grav-0.08*omega)/ref.I;
      close(f[0],omega,label);close(f[1],alpha,label);close(mirror[0],-f[0],label);close(mirror[1],-f[1],label);
      const e=ok(energy(p,state)),w=ok(power(p,state,tau,d));
      close(e.kineticJ,ref.I*omega**2/2,label);close(e.potentialJ,ref.G*Math.cos(theta),label);close(e.totalJ,ref.I*omega**2/2+ref.G*Math.cos(theta),label);
      close(w.actuatorW,tau*omega,label);close(w.disturbanceW,d*omega,label);close(w.viscousLossW,0.08*omega**2,label);
      close(w.netW,(-ref.G*Math.sin(theta))*f[0]+ref.I*omega*f[1],label);
      expect(w.viscousLossW,label).toBeGreaterThanOrEqual(0);
      if(omega===0)expect([w.actuatorW,w.disturbanceW,w.viscousLossW,w.netW].every(x=>x===0),label).toBe(true);
      count++;
    }
    expect(count).toBe(135);
  });
  test.each(grid)('central state and input Jacobians and open-loop root signs m=%s h=%s',(m,h)=>{
    const p=plant(m,h),ref=reference(m,h),lin=linearize(p),eps=1e-6;
    const expectedA=[[0,1],[ref.G/ref.I,-0.08/ref.I]],expectedB=[0,1/ref.I];
    for(let row=0;row<2;row++){
      for(let col=0;col<2;col++){
        const plus:State=col===0?[eps,0]:[0,eps],minus:State=col===0?[-eps,0]:[0,-eps];
        const numerical=(ok(derivative(p,plus,0,0))[row]!-ok(derivative(p,minus,0,0))[row]!)/(2*eps);
        close(lin.A[row]![col]!,expectedA[row]![col]!);expect(Math.abs(numerical-expectedA[row]![col]!)).toBeLessThanOrEqual(1e-7);
      }
      close(lin.B[row]!,expectedB[row]!);
      for(const input of ['u','d']){
        const up=ok(derivative(p,[0,0],input==='u'?eps:0,input==='d'?eps:0));
        const dn=ok(derivative(p,[0,0],input==='u'?-eps:0,input==='d'?-eps:0));
        expect(Math.abs((up[row]!-dn[row]!)/(2*eps)-expectedB[row]!)).toBeLessThanOrEqual(1e-7);
      }
    }
    const discriminant=Math.sqrt(0.08**2+4*ref.I*ref.G);
    const roots=[(discriminant-0.08)/(2*ref.I),(-discriminant-0.08)/(2*ref.I)];
    expect(roots[0]!).toBeGreaterThan(0);expect(roots[1]!).toBeLessThan(0);
    for(const s of roots)close(s*s-lin.A[1][1]*s-lin.A[1][0],0);
  });
  test('static holding, cap equality, insufficient cap, disturbance independence and both signs',()=>{
    for(const sign of [-1,1]){
      const p=plant(0.8,0.6);
      for(const [theta,d,cap] of [[0,sign*5,2],[0,sign*5,12],[0,sign*2,2],[sign*THETA_INIT_MAX_RAD,0,2],[sign*THETA_INIT_MAX_RAD,0,12]] as const){
        const ref=reference(0.8,0.6),required=-ref.G*Math.sin(theta)-d;
        const applied=ok(actuator(required,cap)).appliedNm;
        const alpha=ok(derivative(p,[theta,0],applied,d))[1];
        close(alpha,(ref.G*Math.sin(theta)+applied+d)/ref.I);
        if(Math.abs(required)<=cap)close(alpha,0);else expect(Math.abs(alpha)).toBeGreaterThan(0);
      }
      close(ok(derivative(p,[0,0],ok(actuator(sign*10,2)).appliedNm,sign*5))[1],sign*7/reference(0.8,0.6).I);
    }
  });
  test('original power fixture, state-only terminal energy, no fabricated input',()=>{
    const p=plant();const w=ok(power(p,[0.2,-0.7],2,-1));
    close(w.actuatorW,-1.4);close(w.disturbanceW,0.7);close(w.viscousLossW,0.0392);close(w.netW,-0.7392);
    close(ok(energy(p,[0,0])).totalJ,p.gravityCoefficientNm);
    close(ok(energy(p,[Math.PI/2,0])).potentialJ,0);
    expect(Object.keys(ok(energy(p,[Math.PI/2,1]))).sort()).toEqual(['kineticJ','potentialJ','totalJ']);
    expect(Object.isFrozen(linearize(p).A)).toBe(true);
  });
});
describe('PHY-T11 saturation and raw telemetry',()=>{
  test.each([2,12,20])('exact cap, nextafter, flags, odd symmetry and monotonicity cap=%s',cap=>{
    const raw=[-Number.MAX_VALUE,-cap-1,adjacent(-cap,-1),-cap,adjacent(-cap,1),-cap/2,-0,0,cap/2,adjacent(cap,-1),cap,adjacent(cap,1),cap+1,Number.MAX_VALUE].sort((a,b)=>a-b);
    let last=-Infinity;
    for(const u of raw){
      const r=ok(actuator(u,cap)),expected=u>cap?cap:u< -cap?-cap:u;
      expect(r.rawNm===u).toBe(true);expect(r.capNm).toBe(cap);expect(r.appliedNm===expected).toBe(true);expect(r.clipped).toBe(u>cap||u< -cap);expect(r.atLimit).toBe(u>=cap||u<=-cap);
      expect(r.appliedNm).toBeGreaterThanOrEqual(last);expect(Math.abs(r.appliedNm)).toBeLessThanOrEqual(cap);
      expect(ok(actuator(-u,cap)).appliedNm===-r.appliedNm).toBe(true);
      expect(Object.isFrozen(r)).toBe(true);last=r.appliedNm;
    }
  });
});
describe('PHY-T12 exact boundary validation and fault distinction',()=>{
  const invalid=[NaN,Infinity,-Infinity,'0.55',true,false,null,undefined,[],{}];
  const domains=[
    {name:'mp',lo:0,hi:0.8,check:(v:unknown)=>createPlant({...cfg(),mpKg:v}).ok},
    {name:'h',lo:0.3,hi:0.6,check:(v:unknown)=>createPlant({...cfg(),hM:v}).ok},
    {name:'angle',lo:-(25*Math.PI/180),hi:25*Math.PI/180,check:(v:unknown)=>initialState(v as number).ok},
    {name:'cap',lo:2,hi:20,check:(v:unknown)=>validateCap(v).ok},
    {name:'pulse',lo:-5,hi:5,check:(v:unknown)=>validateDisturbance(v).ok}
  ];
  test.each(domains)('$name exact closed bounds and adjacent binary64 values',({lo,hi,check})=>{
    for(const x of [lo,hi,adjacent(lo,1),adjacent(hi,-1)])expect(check(x),String(x)).toBe(true);
    for(const x of [adjacent(lo,-1),adjacent(hi,1),...invalid])expect(check(x),String(x)).toBe(false);
  });
  test('reject wrong keys, profiles, derived overrides, b=0 and zero payload out-of-range h',()=>{
    for(const v of [null,[],{}, {modelId:cfg().modelId,modelVersion:'1.0.0',mpKg:0.55}, {...cfg(),modelId:'other'}, {...cfg(),modelVersion:'2.0.0'}, {...cfg(),omega0:1}, {...cfg(),dampingNmSRad:0}, {...cfg(),inertiaKgM2:10},{...cfg(),pulseStartUs:0},{...cfg(0),hM:0.29},Object.create(cfg())])expect(createPlant(v).ok).toBe(false);
    const p=plant();
    for(const key of ['rodMassKg','rodLengthM','gravityMS2','dampingNmSRad','inertiaKgM2','gravityCoefficientNm','centerOfMassM'] as const)expect(validatePlantDefinition({...p,[key]:adjacent(p[key],1)}).ok,key).toBe(false);
    expect(parseStrictJson(new TextEncoder().encode('{"mpKg":0,"\\u006dpKg":1}'),MODEL_JSON_LIMITS).ok).toBe(false);
  });
  test('exact degree conversion and release initial state, no state clipping',()=>{
    expect(THETA_INIT_MAX_RAD).toBe((25*Math.PI)/180);expect(THETA_INIT_DEFAULT_RAD).toBe((8*Math.PI)/180);
    for(const deg of [-25,-8,0,8,25]){
      const theta=(deg*Math.PI)/180;
      expect(degreesToRadians(deg)).toBe(theta);expect(radiansToDegrees(theta)).toBe((theta*180)/Math.PI);expect(ok(initialState(theta))).toEqual([theta,0]);
    }
    expect(initialState(TILT_LIMIT_RAD).ok).toBe(false);
    expect(derivative(plant(),[Math.PI/2+1e-4,1],0,0).ok).toBe(true);
  });
  test('invalid state, torque, overflow and impossible plant are structured faults',()=>{
    const p=plant();
    for(const x of [[NaN,0],[0,Infinity],[0],[0,1,2],new Array(2),['0',0],null]){
      const s=x as unknown as State;expect(derivative(p,s,0,0)).toMatchObject({ok:false,code:'NUMERICAL_FAULT'});expect(energy(p,s).ok).toBe(false);expect(power(p,s,0,0).ok).toBe(false);
    }
    for(const u of [NaN,Infinity,-Infinity]){expect(actuator(u,12).ok).toBe(false);expect(derivative(p,[0,0],u,0)).toMatchObject({ok:false,code:'NUMERICAL_FAULT'});}
    expect(derivative(p,[0,0],Number.MAX_VALUE,Number.MAX_VALUE).ok).toBe(false);expect(energy(p,[0,Number.MAX_VALUE]).ok).toBe(false);expect(power(p,[0,Number.MAX_VALUE],20,5).ok).toBe(false);
    expect(derivative({...p,inertiaKgM2:0},[0,0],0,0)).toMatchObject({ok:false,code:'ENGINE_FAULT'});
    expect(()=>linearize({...p,inertiaKgM2:0})).toThrow();
  });
  test('ideal observation, exact time and value copy; no hidden measurement channels',()=>{
    for(const t of [0,5000,7_995_000]){
      const state:[number,number]=[0.1,-0.2],obs=ok(observe(t,state));state[0]=1;
      expect(obs).toEqual({timeUs:t,thetaRad:0.1,omegaRadS:-0.2,sensorProfileId:'BL.SENSOR.IDEAL_SAMPLE.1'});expect(Object.isFrozen(obs)).toBe(true);
    }
    for(const t of [-1,0.1,NaN,Infinity,Number.MAX_SAFE_INTEGER+1,8_000_000])expect(observe(t,[0,0]).ok).toBe(false);
    for(const s of [[0],[0,1,2],new Array(2),[NaN,0],['0',0]])expect(observe(0,s as unknown as State).ok).toBe(false);
    expect(SENSOR_PROFILE_ID).toBe('BL.SENSOR.IDEAL_SAMPLE.1');expect(ACTUATOR_PROFILE_ID).toBe('BL.ACTUATOR.IDEAL_TORQUE_LIMIT.1');
  });
});
describe('PHY-T13 pulse profile and analytic impulse reference',()=>{
  test.each([-5,0,1.5,5])('exact half-open schedule amplitude=%s',a=>{
    const ticks=[0,2499999,2500000,2500001,2749999,2750000,2750001,8000000];
    expect(ticks.map(t=>ok(disturbanceAtTick(t,a)))).toEqual([0,0,a,a,a,0,0,0]);
    // Exact integration of the piecewise constant scheduled profile up to each prefix;
    // no runtime trace or acceptance claim is made from this independent tick fixture.
    for(const t of [2.49,2.50,2.625,2.75,8]){
      const end=Math.round(t*1e6);const stops=[0,2500000,2750000,end].filter(x=>x<=end).sort((x,y)=>x-y);
      let impulse=0;
      for(let i=1;i<stops.length;i++){const l=stops[i-1]!,r=stops[i]!;impulse+=ok(disturbanceAtTick(l,a))*(r-l)/1e6;}
      close(impulse,a*Math.max(0,Math.min(t,2.75)-2.5));
    }
    expect([PULSE_START_US,PULSE_END_US]).toEqual([2500000,2750000]);expect(DISTURBANCE_PROFILE_ID).toBe('BL.DIST.TORQUE_PULSE.1');
  });
  test('invalid scheduled ticks and amplitudes never yield a default pulse',()=>{
    for(const t of [-1,0.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])expect(disturbanceAtTick(t,1.5).ok).toBe(false);
    for(const a of [NaN,Infinity,-Infinity,5.1,-5.1])expect(disturbanceAtTick(0,a).ok).toBe(false);
  });
});
// PHY-T15/T16: production RK4/terminal acceptance remains blocked until Wave 4.
// PHY-T17: geometry/rendering qualification remains blocked until Wave 8.
// PHY-T12/T13/T18 integrated evidence/feature/experiment and runtime subcases remain blocked.
