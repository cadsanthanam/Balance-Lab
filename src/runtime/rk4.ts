/** BL03-R006, §12.4: pure fixed-order classical RK4 trial. */
import type {State,Result} from '../core/contracts.js';
export type Derivative=(state:State,uNm:number,dNm:number)=>Result<State>;
export type Rk4Trial=Readonly<{x1Trial:State;f0:State;f1:State}>;
const fault=(detail:string):Result<never>=>({ok:false,code:'NUMERICAL_FAULT',detail,field:null});
function pair(a:number,b:number):State{
 if(!Number.isFinite(a)||!Number.isFinite(b))throw new RangeError('Nonfinite RK4 arithmetic');
 return Object.freeze([a===0?0:a,b===0?0:b] as const);
}
function state(x:State):State{if(!Array.isArray(x)||x.length!==2)throw new RangeError('Invalid state dimension');return pair(x[0],x[1]);}
export function rk4Step(f:Derivative,x0:State,dt:number,uNm:number,dNm:number):Result<Rk4Trial>{
 if(typeof f!=='function'||!Number.isFinite(dt)||dt<=0||!Number.isFinite(uNm)||!Number.isFinite(dNm))return fault('Invalid RK4 input');
 try{
 const x=state(x0);
 const evalF=(s:State):State=>{const r=f(s,uNm,dNm);if(!r.ok)throw new Error(r.detail);return state(r.value);};
 const advance=(k:State,half:boolean):State=>{
  const inc=pair(dt*k[0],dt*k[1]);
  const v=half?pair(inc[0]/2,inc[1]/2):inc;
  return pair(x[0]+v[0],x[1]+v[1]);
 };
 const k1=evalF(x),k2=evalF(advance(k1,true)),k3=evalF(advance(k2,true)),k4=evalF(advance(k3,false));
 const twice2=pair(2*k2[0],2*k2[1]),twice3=pair(2*k3[0],2*k3[1]);
 const a=pair(k1[0]+twice2[0],k1[1]+twice2[1]),b=pair(a[0]+twice3[0],a[1]+twice3[1]),sum=pair(b[0]+k4[0],b[1]+k4[1]);
 const inc=pair(dt*sum[0],dt*sum[1]),end=pair(x[0]+inc[0]/6,x[1]+inc[1]/6);
 const f1=evalF(end);
 return {ok:true,value:Object.freeze({x1Trial:end,f0:k1,f1})};
 }catch(e){return fault(e instanceof Error?e.message:'RK4 evaluation failed');}
}
