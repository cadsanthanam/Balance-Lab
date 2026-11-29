import {describe,it,expect} from 'vitest';
import {stepPid,validateGains} from '../../src/control/pid.js';
import {ANTI_WINDUP_MODES} from '../../src/core/contracts.js';
const periods=[5000,10000,25000,50000] as const;
const obs=(thetaRad:number,omegaRadS=0,timeUs=0)=>({thetaRad,omegaRadS,timeUs,sensorProfileId:'BL.SENSOR.IDEAL_SAMPLE.1'});
const g={kp:10,ki:5,kd:2};
function run(theta:number,omega:number,x:number,ts:number,cap:number,mode:string,gains:unknown=g){
  const r=stepPid(obs(theta,omega),{xINm:x},gains,ts,cap,mode);
  if(!r.ok)throw Error(r.detail);return r.value;
}
describe('CTL-T01–T05 sample arithmetic',()=>{
  for(const ts of periods)for(const mode of ANTI_WINDUP_MODES){
    for(const gains of [{kp:0,ki:0,kd:0},g,{kp:80,ki:120,kd:20}])for(const cap of [2,20]){
      it('zero equilibrium '+JSON.stringify({ts,mode,gains,cap}),()=>{
        const v=run(0,0,0,ts,cap,mode,gains);
        expect(v.rawNm===0&&v.appliedNm===0&&v.deltaProposedNm===0&&v.xINextProposedNm===0).toBe(true);
        expect(v.clipped).toBe(false);expect(v.atLimit).toBe(false);
      });
    }
    for(const sign of [-1,1]){
      it('unsaturated signed fixture '+ts+mode+sign,()=>{
        const v=run(sign*.1,sign*.2,sign*.3,ts,12,mode);
        expect(v.pNm).toBeCloseTo(-sign,12);expect(v.dNm).toBeCloseTo(-sign*.4,12);
        expect(v.iNm).toBeCloseTo(sign*.3,12);expect(v.rawNm).toBeCloseTo(-sign*1.1,12);
        expect(v.deltaProposedNm).toBeCloseTo(-sign*.5*ts/1e6,12);
        expect(v.xINextProposedNm).toBeCloseTo(sign*(.3-.5*ts/1e6),12);
      });
      it('clipped signed fixture '+ts+mode+sign,()=>{
        const v=run(sign,0,0,ts,4,mode,{kp:10,ki:5,kd:0});
        expect(v.rawNm).toBe(-10*sign);expect(v.appliedNm).toBe(-4*sign);
        expect(v.clipped&&v.atLimit).toBe(true);
        const factor=mode==='CONDITIONAL'?0:mode==='NONE'?-5:55;
        expect(v.deltaProposedNm).toBeCloseTo(sign*factor*ts/1e6,12);
      });
      it('disabled integral '+ts+mode+sign,()=>{
        const v=run(sign,0,0,ts,2,mode,{kp:10,ki:0,kd:2});
        expect(v.branch).toBe('INTEGRAL_DISABLED');expect(v.deltaProposedNm).toBe(0);expect(v.xINextProposedNm).toBe(0);
      });
    }
  }
  for(const sign of [-1,1]){
    it('conditional unwinds '+sign,()=>{
      const v=run(-sign,0,-sign*20,5000,4,'CONDITIONAL',{kp:10,ki:5,kd:0});
      expect(v.branch).toBe('CONDITIONAL_INTEGRATE');expect(v.deltaProposedNm).toBeCloseTo(sign*.025,12);
    });
    it('exact equality '+sign,()=>{
      const v=run(-sign,0,0,5000,4,'CONDITIONAL',{kp:4,ki:5,kd:0});
      expect(v.rawNm).toBe(sign*4);expect(v.clipped).toBe(false);expect(v.atLimit).toBe(true);
      expect(v.branch).toBe('CONDITIONAL_INTEGRATE');
    });
    it('zero demand clipped '+sign,()=>{
      const v=run(0,0,sign*10,5000,4,'CONDITIONAL');
      expect(v.branch).toBe('CONDITIONAL_HOLD');expect(v.deltaProposedNm).toBe(0);
    });
  }
});
describe('CTL-T07 strict inputs and arithmetic faults',()=>{
  for(const [key,max] of [['kp',80],['ki',120],['kd',20]] as const){
    for(const value of [0,max,Number.MIN_VALUE,max-Number.EPSILON*max])it('valid gain '+key+value,()=>expect(validateGains({...g,[key]:value}).ok).toBe(true));
    for(const value of [-Number.MIN_VALUE,max+Number.EPSILON*max,NaN,Infinity,-Infinity,'1',null,true,undefined])it('reject gain '+key+String(value),()=>expect(validateGains({...g,[key]:value}).ok).toBe(false));
  }
  it('reject unknown or missing field',()=>{expect(validateGains({...g,extra:0}).ok).toBe(false);expect(validateGains({kp:1,ki:1}).ok).toBe(false);});
  const call=(o:unknown=obs(0),s:unknown={xINm:0},gain:unknown=g,t:unknown=5000,c:unknown=4,m:unknown='CONDITIONAL')=>stepPid(o,s,gain,t,c,m);
  for(const t of [0,4999,5001,10001,25000.5,'5000',null,NaN,Infinity])it('invalid period '+String(t),()=>expect(call(obs(0),{xINm:0},g,t).ok).toBe(false));
  for(const c of [1,21,NaN,Infinity,'4',null])it('invalid cap '+String(c),()=>expect(call(obs(0),{xINm:0},g,5000,c).ok).toBe(false));
  it('invalid mode/profile/time',()=>{
    expect(call(obs(0),{xINm:0},g,5000,4,'UNKNOWN').ok).toBe(false);
    expect(call({...obs(0),sensorProfileId:'wrong'}).ok).toBe(false);
    for(const t of [-1,1,5000.5,8e6,NaN])expect(call(obs(0,0,t)).ok).toBe(false);
  });
  it('nonzero disabled state',()=>expect(call(obs(0),{xINm:1},{...g,ki:0}).ok).toBe(false));
  it('overflow rejects transaction',()=>{
    for(const r of [call(obs(Number.MAX_VALUE)),call(obs(0,Number.MAX_VALUE)),call(obs(-1e307),{xINm:Number.MAX_VALUE}),call(obs(0),{xINm:Number.MAX_VALUE},g,5000,4,'BACK_CALCULATION')]){
      expect(r.ok).toBe(false);if(!r.ok)expect(r.code).toBe('NUMERICAL_FAULT');
    }
  });
  it('immutable defensive snapshot and no commit',()=>{
    const o=obs(.1),s={xINm:.3},gain={...g};const r=call(o,s,gain);
    expect(r.ok).toBe(true);if(!r.ok)return;
    o.thetaRad=5;gain.kp=0;expect(r.value.observation.thetaRad).toBe(.1);expect(r.value.gains.kp).toBe(10);
    expect(s.xINm).toBe(.3);expect(Object.isFrozen(r.value)).toBe(true);expect(Object.isFrozen(r.value.gains)).toBe(true);
  });
});
