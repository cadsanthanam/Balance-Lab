/** BL01-R001–R009,R013; SSOT-01 §16 and SSOT-07 §9.2. */
import type { PlantConfig, PlantDefinition, State, Linearization, Result } from '../core/contracts.js';
import { exactObject, literal, finiteRange, finiteNumber, tuple2, validate } from '../core/validation.js';
import { degreesToRadians } from '../core/units.js';
export const MODEL_ID='BL.PENDULUM.FIXED_PIVOT.1' as const;
export const MODEL_VERSION='1.0.0' as const;
export const ROD_MASS_KG=1;
export const ROD_LENGTH_M=0.6;
export const GRAVITY_M_S2=9.81;
export const DAMPING_NM_S_RAD=0.08;
export const THETA_INIT_MAX_RAD=degreesToRadians(25);
export const THETA_INIT_DEFAULT_RAD=degreesToRadians(8);
export const TILT_LIMIT_RAD=Math.PI/2;
const cfgSchema=exactObject({modelId:literal(MODEL_ID),modelVersion:literal(MODEL_VERSION),mpKg:finiteRange(0,0.8),hM:finiteRange(0.3,0.6)});
const pairSchema=tuple2(finiteNumber,finiteNumber);
const initialSchema=finiteRange(-THETA_INIT_MAX_RAD,THETA_INIT_MAX_RAD);
const finite=(...values:number[])=>values.every(Number.isFinite);
const success=<T>(value:T):Result<T>=>({ok:true,value});
const fault=(detail:string):Result<never>=>({ok:false,code:'NUMERICAL_FAULT',detail,field:null});
const engineFault=(detail:string):Result<never>=>({ok:false,code:'ENGINE_FAULT',detail,field:null});
const statePair=(a:number,b:number):State=>Object.freeze([a,b] as const);

export function validatePlantConfig(config:unknown):Result<PlantConfig>{
  return validate(cfgSchema,config);
}
export function createPlant(config:unknown):Result<PlantDefinition>{
  const checked=validatePlantConfig(config);
  if(!checked.ok)return checked;
  const cfg=checked.value, mp=cfg.mpKg,h=cfg.hM;
  const M=ROD_MASS_KG,L=ROD_LENGTH_M,g=GRAVITY_M_S2,b=DAMPING_NM_S_RAD;
  const Irod=(M*L*L)/3,Ipayload=(mp*h)*h,I=Irod+Ipayload;
  const q=(M*L)/2+mp*h,G=g*q,Mtot=M+mp,rc=q/Mtot;
  if(!finite(Irod,Ipayload,I,q,G,Mtot,rc,b,g)||I<=0||G<=0||Mtot<=0||rc<=0||rc>L)
    return engineFault('Invalid derived plant invariant');
  return success(Object.freeze({config:cfg,rodMassKg:M,rodLengthM:L,gravityMS2:g,dampingNmSRad:b,inertiaKgM2:I,gravityCoefficientNm:G,centerOfMassM:rc}));
}
/** Imported derived metadata may never replace authoritative configuration.
 * Same-build identity uses exact reconstruction; cross-engine evidence policy is owned by Wave 5. */
const derivedSchema=exactObject({config:cfgSchema,rodMassKg:finiteNumber,rodLengthM:finiteNumber,gravityMS2:finiteNumber,dampingNmSRad:finiteNumber,inertiaKgM2:finiteNumber,gravityCoefficientNm:finiteNumber,centerOfMassM:finiteNumber});
export function validatePlantDefinition(value:unknown):Result<PlantDefinition>{
  const given=validate(derivedSchema,value);
  if(!given.ok)return given;
  const rebuilt=createPlant(given.value.config);
  if(!rebuilt.ok)return rebuilt;
  const fields=['rodMassKg','rodLengthM','gravityMS2','dampingNmSRad','inertiaKgM2','gravityCoefficientNm','centerOfMassM'] as const;
  for(const key of fields){
    if(given.value[key]!==rebuilt.value[key])return {ok:false,code:'INCOMPATIBLE_ARTIFACT',detail:'Derived plant does not match configuration',field:'/'+key};
  }
  return rebuilt;
}
export function initialState(theta0Rad:number):Result<State>{
  const theta=validate(initialSchema,theta0Rad);
  return theta.ok?success(statePair(theta.value,0)):theta;
}
/** Local invariants of a factory-validated plant. External objects require validatePlantDefinition. */
function plantInvariant(p:PlantDefinition):boolean{
  return p!==null&&typeof p==='object'&&p.config?.modelId===MODEL_ID&&p.config?.modelVersion===MODEL_VERSION
    &&p.rodMassKg===ROD_MASS_KG&&p.rodLengthM===ROD_LENGTH_M&&p.gravityMS2===GRAVITY_M_S2&&p.dampingNmSRad===DAMPING_NM_S_RAD
    &&finite(p.inertiaKgM2,p.gravityCoefficientNm,p.centerOfMassM)
    &&p.inertiaKgM2>0&&p.gravityCoefficientNm>0&&p.centerOfMassM>0&&p.centerOfMassM<=ROD_LENGTH_M;
}
export function linearize(plant:PlantDefinition):Linearization{
  if(!plantInvariant(plant))throw new RangeError('Invalid validated plant invariant');
  const I=plant.inertiaKgM2,G=plant.gravityCoefficientNm,b=plant.dampingNmSRad;
  const gi=G/I,bi=-b/I,invI=1/I;
  if(!finite(gi,bi,invI))throw new RangeError('Nonfinite plant linearization');
  return Object.freeze({A:Object.freeze([statePair(0,1),statePair(gi,bi)] as const),B:statePair(0,invI)});
}
/** Trial states may lie beyond the physical termination threshold; runtime owns event acceptance. */
export function derivative(plant:PlantDefinition,state:State,appliedNm:number,dNm:number):Result<State>{
  if(!plantInvariant(plant))return engineFault('Invalid validated plant invariant');
  const v=validate(pairSchema,state);
  if(!v.ok||!finite(appliedNm,dNm))return fault('Invalid physical state or held torque');
  const [theta,omega]=v.value;
  const gravityMoment=plant.gravityCoefficientNm*Math.sin(theta),dampingMoment=-plant.dampingNmSRad*omega;
  const netMoment=((gravityMoment+dampingMoment)+appliedNm)+dNm,alpha=netMoment/plant.inertiaKgM2;
  if(!finite(gravityMoment,dampingMoment,netMoment,alpha))return fault('Nonfinite physical derivative');
  return success(statePair(omega,alpha));
}
export type Energy=Readonly<{kineticJ:number;potentialJ:number;totalJ:number}>;
export type Power=Readonly<{actuatorW:number;disturbanceW:number;viscousLossW:number;netW:number}>;
/** State-only energy evaluation, including terminal states without an active command. */
export function energy(plant:PlantDefinition,state:State):Result<Energy>{
  if(!plantInvariant(plant))return engineFault('Invalid validated plant invariant');
  const v=validate(pairSchema,state);
  if(!v.ok)return fault('Invalid physical state');
  const [theta,omega]=v.value;
  const kineticJ=(0.5*plant.inertiaKgM2*omega)*omega,potentialJ=plant.gravityCoefficientNm*Math.cos(theta),totalJ=kineticJ+potentialJ;
  if(!finite(kineticJ,potentialJ,totalJ))return fault('Nonfinite mechanical energy');
  return success(Object.freeze({kineticJ,potentialJ,totalJ}));
}
/** Actual held inputs only. No clipping, scheduling, integration, or electrical-energy model. */
export function power(plant:PlantDefinition,state:State,appliedNm:number,dNm:number):Result<Power>{
  if(!plantInvariant(plant))return engineFault('Invalid validated plant invariant');
  const v=validate(pairSchema,state);
  if(!v.ok||!finite(appliedNm,dNm))return fault('Invalid physical state or held torque');
  const omega=v.value[1],actuatorW=appliedNm*omega,disturbanceW=dNm*omega;
  const viscousLossW=(plant.dampingNmSRad*omega)*omega,netW=(actuatorW+disturbanceW)-viscousLossW;
  if(!finite(actuatorW,disturbanceW,viscousLossW,netW)||viscousLossW<0)return fault('Nonfinite mechanical power');
  return success(Object.freeze({actuatorW,disturbanceW,viscousLossW,netW}));
}
