/** BL07-R012/§14. Strict UTF-8, typed RFC4180, bounded row decoding. */
import type {Result} from '../core/contracts.js';
import {BufferLimitError} from '../runtime/traceStore.js';
import type {OperationBuffers} from '../runtime/traceStore.js';
export const CSV_HEADERS=Object.freeze({
 states:['time_s','theta_rad','omega_rad_s'],
 segments:['start_s','end_s','trial_dt_s','q_end','theta0_rad','omega0_rad_s','theta1_trial_rad','omega1_trial_rad_s','f0_theta_rad_s','f0_omega_rad_s2','f1_theta_rad_s','f1_omega_rad_s2','command_index','disturbance_Nm'],
 commands:['start_s','end_s','sample_us','theta_rad','omega_rad_s','error_rad','kp','ki','kd','p_Nm','i_Nm','d_Nm','raw_Nm','applied_Nm','cap_Nm','clipped','at_limit','xI_before_Nm','delta_proposed_Nm','xI_next_proposed_Nm','next_committed','source_id','anti_windup','branch'],
 summary:['lane_id','source_id','preflight_status','execution_status','terminal_reason','local_continuous','local_discrete','metric_id','unit','window_id','start_s','end_s','duration_s','value','status']
} as const);
export const MEMBER_LIMIT=32*1024*1024;
export type Cell=number|boolean|string|null;
export type CsvHooks=Readonly<{cancelled?:()=>boolean;yieldTask?:()=>Promise<void>;buffers?:OperationBuffers}>;
export class EvidenceError extends Error{
 constructor(readonly code:'INVALID_EVIDENCE'|'RESOURCE_LIMIT'|'CANCELLED'|'INCOMPATIBLE_ARTIFACT'|'UNSUPPORTED_VERSION',detail:string){super(detail);}
}
export function evidenceFailure(e:unknown):Result<never>{return {ok:false,code:e instanceof EvidenceError?e.code:e instanceof BufferLimitError?'RESOURCE_LIMIT':'INVALID_EVIDENCE',detail:e instanceof Error?e.message:'Evidence processing failed',field:null};}
export function check(v:unknown,detail:string):asserts v{if(!v)throw new EvidenceError('INVALID_EVIDENCE',detail);}
export function capacity(v:unknown,detail:string):asserts v{if(!v)throw new EvidenceError('RESOURCE_LIMIT',detail);}
export function cancel(h:CsvHooks):void{if(h.cancelled?.())throw new EvidenceError('CANCELLED','Evidence operation cancelled');}
export async function checkpoint(h:CsvHooks):Promise<void>{cancel(h);await(h.yieldTask??(()=>new Promise<void>(r=>setTimeout(r,0))))();cancel(h);}
const encoder=new TextEncoder();
function controls(s:string):boolean{for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);if(c<32&&c!==9&&c!==10&&c!==13||c===127)return true;}return false;}
export function textCell(s:string):string{
 check(s.length<=4096&&!controls(s),'Invalid CSV text');
 if(/^[\s]*[=+\-@\t\r\n]/u.test(s)||/^[\t\r\n]/.test(s))s="'"+s;
 return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;
}
function encodeCell(v:Cell):string{
 if(v===null)return '';
 if(typeof v==='number'){check(Number.isFinite(v),'Nonfinite CSV number');return String(v===0?0:v);}
 if(typeof v==='boolean')return v?'true':'false';
 return textCell(v);
}
export async function encodeCsv(header:readonly string[],rows:Iterable<readonly Cell[]>,maxRows:number,h:CsvHooks={}):Promise<Uint8Array>{
 const chunks:Uint8Array[]=[];let pending=header.join(',')+'\r\n',size=0,n=0;
 const flush=()=>{const b=encoder.encode(pending);size+=b.length;capacity(size<=MEMBER_LIMIT,'CSV member exceeds limit');h.buffers?.retain('io',b.buffer);chunks.push(b);pending='';};
 try{for(const r of rows){capacity(++n<=maxRows,'CSV row limit');check(r.length===header.length,'Wrong CSV column count');pending+=r.map(encodeCell).join(',')+'\r\n';if(n%128===0){flush();await checkpoint(h);}}
 flush();cancel(h);h.buffers?.check('io',size);const bytes=new Uint8Array(size);h.buffers?.retain('io',bytes.buffer);let pos=0;for(const b of chunks){bytes.set(b,pos);pos+=b.length;}return bytes;
 }finally{for(const b of chunks)h.buffers?.release(b.buffer);}
}
/** Row-sized UTF-8 decoding; no whole-member UTF-16 copy or unbounded row array. */
export async function decodeCsv(bytes:Uint8Array,header:readonly string[],maxRows:number,consume:(row:readonly string[],index:number)=>void,h:CsvHooks={}):Promise<number>{
 capacity(bytes.length<=MEMBER_LIMIT,'CSV member exceeds limit');check(!(bytes[0]===239&&bytes[1]===187&&bytes[2]===191),'CSV BOM forbidden');
 const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});let start=0,quoted=false,closed=false,fieldStart=true,n=-1;
 for(let i=0;i<bytes.length;i++){
  const c=bytes[i]!;
  capacity(i-start<=65536,'CSV row length limit');
  if(quoted){if(c===34){if(bytes[i+1]===34)i++;else{quoted=false;closed=true;}}continue;}
  if(c===34){check(fieldStart&&!closed,'Unexpected CSV quote');quoted=true;fieldStart=false;continue;}
  if(c===44){closed=false;fieldStart=true;continue;}
  if(c===13){
   check(bytes[i+1]===10,'CSV requires CRLF');
   const line=decoder.decode(bytes.subarray(start,i));const row=parseRow(line,header.length);
   if(n===-1)check(row.every((v,j)=>v===header[j]),'Unexpected CSV header');
   else{capacity(n<maxRows,'CSV row limit');consume(row,n);}
   n++;i++;start=i+1;fieldStart=true;closed=false;
   if(n%128===0)await checkpoint(h);continue;
  }
  check(c!==10&&!closed,'Malformed CSV line or quoted field');fieldStart=false;
 }
 check(!quoted&&start===bytes.length&&n>=0,'Truncated CSV or missing header');cancel(h);return n;
}
function parseRow(s:string,width:number):string[]{
 const out:string[]=[];let i=0;
 for(;;){
  let v='';
  if(s[i]==='"'){i++;let end=false;while(i<s.length){const c=s[i++]!;if(c==='"'){if(s[i]==='"'){v+='"';i++;}else{end=true;break;}}else v+=c;}check(end,'Unclosed CSV field');}
  else{const start=i;while(i<s.length&&s[i]!==','){check(s[i]!=='"'&&s[i]!=='\r'&&s[i]!=='\n','Malformed CSV field');i++;}v=s.slice(start,i);}
  capacity(v.length<=4096&&out.length<width,'CSV field/column limit');check(!controls(v),'Invalid CSV control character');out.push(v);
  if(i===s.length)break;check(s[i]===',','Unexpected character after quote');i++;
 }
 check(out.length===width,'Wrong CSV width');return out;
}
export function numberCell(s:string):number{
 check(/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:e[+-]?[0-9]+)?$/.test(s),'Invalid finite decimal');
 const v=Number(s);check(Number.isFinite(v)&&String(v===0?0:v)===s,'Noncanonical or non-roundtrip decimal');return v;
}
export function integerCell(s:string,max:number):number{const v=numberCell(s);check(Number.isSafeInteger(v)&&v>=0&&v<=max,'Invalid integer field');return v;}
export function booleanCell(s:string):number{check(s==='true'||s==='false','Invalid Boolean field');return s==='true'?1:0;}
