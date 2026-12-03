/** BL03-R007, §13.1: canonical Hermite full-trial basis. */
import type {State,Result,Segment} from '../core/contracts.js';
import type {Rk4Trial} from './rk4.js';
export type Cubic=readonly [number,number,number,number];
export type DenseTrial=Readonly<{x0:State;x1Trial:State;f0:State;f1:State;trialDtS:number;theta:Cubic;omega:Cubic}>;
const failure=(detail:string):Result<never>=>({ok:false,code:'NUMERICAL_FAULT',detail,field:null});
function finite(x:number):number{if(!Number.isFinite(x))throw new RangeError('Nonfinite dense arithmetic');return x===0?0:x;}
function state(x:State):State{if(!Array.isArray(x)||x.length!==2)throw new RangeError('Invalid dense state');return Object.freeze([finite(x[0]),finite(x[1])] as const);}
export function hermiteCoefficients(x0:number,x1:number,f0:number,f1:number,dt:number):Cubic{
 if(!(dt>0&&Number.isFinite(dt)))throw new RangeError('Invalid dense trial duration');
 const delta=finite(x1-x0),m0=finite(dt*f0),m1=finite(dt*f1);
 const a2=finite(finite(finite(3*delta)-finite(2*m0))-m1);
 const a3=finite(finite(finite(-2*delta)+m0)+m1);
 return Object.freeze([finite(x0),m0,a2,a3] as const);
}
export function createDense(x0:State,trial:Rk4Trial,trialDtS:number):Result<DenseTrial>{
 try{
 const start=state(x0),end=state(trial.x1Trial),f0=state(trial.f0),f1=state(trial.f1);
 const theta=hermiteCoefficients(start[0],end[0],f0[0],f1[0],trialDtS);
 const omega=hermiteCoefficients(start[1],end[1],f0[1],f1[1],trialDtS);
 return {ok:true,value:Object.freeze({x0:start,x1Trial:end,f0,f1,trialDtS,theta,omega})};
 }catch(e){return failure(e instanceof Error?e.message:'Dense construction failed');}
}
export function evaluateCubic(c:Cubic,q:number):number{
 if(!Number.isFinite(q)||q<0||q>1)throw new RangeError('Dense coordinate outside full trial');
 return finite(finite(finite(finite(finite(c[3]*q)+c[2])*q+c[1])*q)+c[0]);
}
export function evaluateDense(d:DenseTrial,q:number):Result<State>{
 try{
 if(!Number.isFinite(q)||q<0||q>1)return failure('Dense coordinate outside full trial');
 if(q===0)return {ok:true,value:d.x0};
 if(q===1)return {ok:true,value:d.x1Trial};
 return {ok:true,value:Object.freeze([evaluateCubic(d.theta,q),evaluateCubic(d.omega,q)] as const)};
 }catch(e){return failure(e instanceof Error?e.message:'Dense evaluation failed');}
}
export function denseTimeDerivative(c:Cubic,q:number,dt:number):number{
 if(!Number.isFinite(q)||q<0||q>1||!Number.isFinite(dt)||dt<=0)throw new RangeError('Invalid derivative query');
 return finite(finite(finite(c[1]+finite(finite(2*c[2])*q))+finite(finite(finite(3*c[3])*q)*q))/dt);
}
export function denseFromSegment(s:Segment):Result<DenseTrial>{return createDense(s.x0,{x1Trial:s.x1Trial,f0:s.f0,f1:s.f1},s.trialDtS);}
