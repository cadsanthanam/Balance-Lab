/** BL01-R012; pointwise right-sided scheduled profile, independent of actuator. */
import type { Result } from '../core/contracts.js';
import { finiteRange, validate } from '../core/validation.js';
import { isScheduledTick } from '../core/units.js';
export const DISTURBANCE_PROFILE_ID='BL.DIST.TORQUE_PULSE.1' as const;
export const PULSE_START_US=2_500_000;
export const PULSE_END_US=2_750_000;
const amplitudeSchema=finiteRange(-5,5);
export function validateDisturbance(amplitudeNm:unknown):Result<number>{return validate(amplitudeSchema,amplitudeNm);}
export function disturbanceAtTick(timeUs:number,amplitudeNm:number):Result<number>{
  if(!isScheduledTick(timeUs))return {ok:false,code:'INVALID_CONFIGURATION',detail:'Invalid scheduled disturbance tick',field:'/timeUs'};
  const a=validateDisturbance(amplitudeNm);
  if(!a.ok)return {...a,field:'/amplitudeNm'};
  return {ok:true,value:timeUs>=PULSE_START_US&&timeUs<PULSE_END_US?a.value:0};
}
