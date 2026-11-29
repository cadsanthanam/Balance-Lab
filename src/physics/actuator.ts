/** BL01-R011; ideal stateless limit, not a motor model. */
import type { ActuatorOutput, Result } from '../core/contracts.js';
import { finiteNumber, finiteRange, validate } from '../core/validation.js';
export const ACTUATOR_PROFILE_ID='BL.ACTUATOR.IDEAL_TORQUE_LIMIT.1' as const;
const capSchema=finiteRange(2,20);
export function validateCap(capNm:unknown):Result<number>{return validate(capSchema,capNm);}
export function actuator(rawNm:number,capNm:number):Result<ActuatorOutput>{
  const cap=validateCap(capNm);
  if(!cap.ok)return {...cap,field:'/capNm'};
  const raw=validate(finiteNumber,rawNm);
  if(!raw.ok)return {...raw,field:'/rawNm'};
  const appliedNm=Math.max(-cap.value,Math.min(cap.value,raw.value));
  const clipped=Math.abs(raw.value)>cap.value,atLimit=Math.abs(appliedNm)===cap.value;
  return {ok:true,value:Object.freeze({rawNm:raw.value,capNm:cap.value,appliedNm,clipped,atLimit})};
}
