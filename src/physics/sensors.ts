/** BL01-R010; the runtime supplies accepted nonterminal sample states. */
import type { Observation, Result, State } from '../core/contracts.js';
import { finiteNumber, tuple2, validate } from '../core/validation.js';
import { isScheduledTick } from '../core/units.js';
export const SENSOR_PROFILE_ID='BL.SENSOR.IDEAL_SAMPLE.1' as const;
const HORIZON_US=8_000_000;
const stateSchema=tuple2(finiteNumber,finiteNumber);
export function observe(timeUs:number,acceptedState:State):Result<Observation>{
  if(!isScheduledTick(timeUs)||timeUs>=HORIZON_US)
    return {ok:false,code:'INVALID_CONFIGURATION',detail:'Invalid nonterminal sample timestamp',field:'/timeUs'};
  const checked=validate(stateSchema,acceptedState);
  if(!checked.ok)return checked;
  // Schedule membership and accepted-state/event precedence remain the runtime's responsibility.
  return {ok:true,value:Object.freeze({timeUs,thetaRad:checked.value[0],omegaRadS:checked.value[1],sensorProfileId:SENSOR_PROFILE_ID})};
}
