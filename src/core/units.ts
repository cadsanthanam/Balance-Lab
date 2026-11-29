/** SI conversions and scheduled tick representation. No rounding or angle wrapping. */
export const MICROSECONDS_PER_SECOND = 1_000_000;
export const PI_OVER_180 = Math.PI / 180;
export const DEGREES_PER_RADIAN = 180 / Math.PI;
export function normalizeZero(value:number):number { return Object.is(value,-0) ? 0 : value; }
function finite(value:number):number {
  if (!Number.isFinite(value)) throw new RangeError('Nonfinite engineering quantity');
  return normalizeZero(value);
}
export function degreesToRadians(value:number):number { return finite(finite(value)*PI_OVER_180); }
export function radiansToDegrees(value:number):number { return finite(finite(value)*DEGREES_PER_RADIAN); }
export function isScheduledTick(value:unknown):value is number {
  return typeof value==='number' && Number.isSafeInteger(value) && value>=0;
}
export function ticksToSeconds(value:number):number {
  if(!isScheduledTick(value)) throw new RangeError('Invalid scheduled microsecond tick');
  return normalizeZero(value/MICROSECONDS_PER_SECOND);
}
/** Convert an explicitly scheduled time, never infer a tick from a fractional terminal. */
export function exactScheduledSecondsToTicks(value:number):number {
  const v=finite(value);
  const ticks=Math.round(v*MICROSECONDS_PER_SECOND);
  if(!isScheduledTick(ticks)||ticksToSeconds(ticks)!==v) throw new RangeError('Not an exact scheduled time');
  return normalizeZero(ticks);
}
