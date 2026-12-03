/** BL06 §13.1/§15: exact decimal entry and wall-clock replay; no solver. */
import type {Result,ExperimentResult} from '../core/contracts.js';
import {sourceIdentity} from '../workers/protocol.js';
export type Speed=.25|.5|1|2;
export type Replay=Readonly<{identity:string|null;endS:number|null;cursorS:number;status:'STOPPED'|'PLAYING'|'PAUSED';speed:Speed;anchor:Readonly<{wallMs:number;simS:number}>|null;lastWallMs:number|null;error:string|null}>;
const bad=(detail:string):Result<never>=>({ok:false,code:'INVALID_CONFIGURATION',field:null,detail});
export function parseDecimal(raw:string,min:number,max:number):Result<number>{
 if(typeof raw!=='string'||raw.length>128)return bad('Entry must contain at most 128 ASCII characters');
 const s=raw.replace(/^[ \t]+|[ \t]+$/g,'');
 const m=/^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/.exec(s);
 if(!m||m[0]!==s)return bad('Enter a complete ASCII decimal number');
 const v=Number(s);
 if(!Number.isFinite(v)||v===0&&/[1-9]/.test(s.split(/[eE]/)[0]!))return bad('Number is outside representable range');
 if(v<min||v>max)return bad('Value outside permitted range');
 return {ok:true,value:v===0?0:v};
}
export function resetReplay(result:ExperimentResult|null):Replay{
 const ends=result?.lanes.flatMap(l=>l.trace?[l.trace.terminal.tS]:[])??[],id=result?sourceIdentity(result):null;
 return Object.freeze({identity:id?.ok?id.value:null,endS:ends.length?Math.max(...ends):null,cursorS:0,status:'STOPPED',speed:1,anchor:null,lastWallMs:null,error:null});
}
export type ReplayEvent=
 |{type:'PLAY'|'PAUSE';now:number}
 |{type:'FRAME';identity:string;now:number}
 |{type:'SPEED';speed:Speed;now:number}
 |{type:'SEEK';timeS:number}
 |{type:'TIME_INPUT';raw:string}
 |{type:'KEY';key:'Home'|'End'|'ArrowLeft'|'ArrowRight'|'PageUp'|'PageDown'}
 |{type:'RESTART'}
 |{type:'QUERY_ERROR';detail:string};
function frame(r:Replay,now:number):Replay{
 if(r.status!=='PLAYING'||!r.anchor||r.endS===null||!Number.isFinite(now)||now<r.anchor.wallMs||r.lastWallMs!==null&&now<r.lastWallMs)return r;
 const t=Math.min(r.endS,r.anchor.simS+(now-r.anchor.wallMs)*r.speed/1000);
 if(t===r.endS)return {...r,cursorS:t,status:'PAUSED',anchor:null,lastWallMs:now};
 return {...r,cursorS:t,lastWallMs:now};
}
export function replayReduce(r:Replay,e:ReplayEvent):Replay{
 let next:Replay=r;
 const seek=(t:number):Replay=>r.endS===null||!Number.isFinite(t)||t<0||t>r.endS?{...r,error:'No accepted trajectory at this time'}:{...r,cursorS:t===0?0:t,status:'PAUSED',anchor:null,lastWallMs:null,error:null};
 switch(e.type){
  case 'PLAY':if(r.identity&&r.endS!==null&&r.endS>0&&r.status!=='PLAYING'&&Number.isFinite(e.now)){const t=r.cursorS===r.endS?0:r.cursorS;next={...r,cursorS:t,status:'PLAYING',anchor:Object.freeze({wallMs:e.now,simS:t}),lastWallMs:e.now,error:null};}break;
  case 'FRAME':if(e.identity===r.identity)next=frame(r,e.now);break;
  case 'PAUSE':next={...frame(r,e.now),status:r.endS===null?'STOPPED':'PAUSED',anchor:null};break;
  case 'SPEED':if([.25,.5,1,2].includes(e.speed)&&Number.isFinite(e.now)&&(r.lastWallMs===null||e.now>=r.lastWallMs)){const a=frame(r,e.now);next={...a,speed:e.speed,anchor:a.status==='PLAYING'?Object.freeze({wallMs:e.now,simS:a.cursorS}):null};}break;
  case 'SEEK':next=seek(e.timeS);break;
  case 'TIME_INPUT':{const v=parseDecimal(e.raw,0,r.endS??0);next=v.ok?seek(v.value):{...r,error:v.detail};break;}
  case 'KEY':if(r.endS!==null){const t=e.key==='Home'?0:e.key==='End'?r.endS:r.cursorS+({'ArrowLeft':-.001,'ArrowRight':.001,'PageUp':.1,'PageDown':-.1}[e.key]);next=seek(Math.max(0,Math.min(r.endS,t)));}break;
  case 'RESTART':if(r.endS!==null)next=seek(0);break;
  case 'QUERY_ERROR':next={...r,status:r.endS===null?'STOPPED':'PAUSED',anchor:null,error:e.detail};break;
 }
 return Object.freeze(next);
}
