/** BL02-R001–R005; SSOT-02 §11. Pure sample transaction. */
import type { Gains, PidBranch, PidTransaction, Result } from '../core/contracts.js';
import { ANTI_WINDUP_MODES } from '../core/contracts.js';
import { exactObject, finiteNumber, finiteRange, safeInteger, literal, enumeration, validate } from '../core/validation.js';
import { actuator } from '../physics/actuator.js';

const gainSchema=exactObject({kp:finiteRange(0,80),ki:finiteRange(0,120),kd:finiteRange(0,20)});
const observationSchema=exactObject({timeUs:safeInteger(0,7_999_999),thetaRad:finiteNumber,omegaRadS:finiteNumber,sensorProfileId:literal('BL.SENSOR.IDEAL_SAMPLE.1')});
const stateSchema=exactObject({xINm:finiteNumber});
const periodSchema=enumeration([5000,10000,25000,50000] as const);
const modeSchema=enumeration(ANTI_WINDUP_MODES);
const finite=(...v:number[])=>v.every(Number.isFinite);
const fault=(detail:string):Result<never>=>({ok:false,code:'NUMERICAL_FAULT',detail,field:null});
export function validateGains(value:unknown):Result<Gains>{return validate(gainSchema,value);}
export function stepPid(obs:unknown,state:unknown,gains:unknown,tsUs:unknown,capNm:unknown,mode:unknown):Result<PidTransaction>{
  const g=validateGains(gains);if(!g.ok)return g;
  const t=validate(periodSchema,tsUs);if(!t.ok)return t;
  const m=validate(modeSchema,mode);if(!m.ok)return m;
  const c=validate(finiteRange(2,20),capNm);if(!c.ok)return c;
  const o=validate(observationSchema,obs);if(!o.ok)return o;
  if(o.value.timeUs%t.value!==0)return {ok:false,code:'INVALID_CONFIGURATION',detail:'Observation is not on the selected sample schedule',field:'/timeUs'};
  const s=validate(stateSchema,state);if(!s.ok)return fault('Invalid committed integral state');
  const {kp,ki,kd}=g.value,{thetaRad,omegaRadS}=o.value,x=s.value.xINm;
  if(ki===0&&x!==0)return fault('Disabled integral has nonzero state');
  const Ts=t.value/1_000_000,e=-thetaRad,p=kp*e,i=ki>0?x:0,d=-(kd*omegaRadS);
  const partial=p+i,raw=partial+d;
  if(!finite(e,p,i,d,partial,raw))return fault('Nonfinite PID torque computation');
  const a=actuator(raw,c.value);if(!a.ok)return a;
  let branch:PidBranch,delta=0,next=0;
  if(ki===0){branch='INTEGRAL_DISABLED';}
  else{
    const q=ki*e;if(!finite(q))return fault('Nonfinite integral demand');
    if(m.value==='CONDITIONAL'){
      const allow=!a.value.clipped||(raw>c.value&&q<0)||(raw< -c.value&&q>0);
      branch=allow?'CONDITIONAL_INTEGRATE':'CONDITIONAL_HOLD';delta=allow?Ts*q:0;
    }else if(m.value==='BACK_CALCULATION'){
      branch='BACK_CALCULATION';
      const correction=(a.value.appliedNm-raw)/0.10,sum=q+correction;
      if(!finite(correction,sum))return fault('Nonfinite back-calculation correction');
      delta=Ts*sum;
    }else{branch='NONE_INTEGRATE';delta=Ts*q;}
    next=x+delta;
  }
  if(!finite(delta,next))return fault('Nonfinite integral proposal');
  return {ok:true,value:Object.freeze({observation:o.value,gains:g.value,errorRad:e,pNm:p,iNm:i,dNm:d,...a.value,xIBeforeNm:x,deltaProposedNm:delta,xINextProposedNm:next,antiWindup:m.value,branch})};
}
