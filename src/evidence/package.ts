/** BL07 §14: restricted ZIP32, bounded raw DEFLATE, immutable scientific evidence. */
import {Deflate} from 'fflate';
import type {ExperimentResult,ComparisonView,LaneResult,TraceStore,Result} from '../core/contracts.js';
import {sha256} from '../core/sha256.js';
import {analyzeTrace} from '../analysis/metrics.js';
import {deriveSubset} from '../analysis/comparison.js';
import {CSV_HEADERS,encodeCsv,decodeCsv,numberCell,integerCell,booleanCell,check,capacity,cancel,checkpoint,evidenceFailure,EvidenceError,MEMBER_LIMIT} from './csv.js';
import type {CsvHooks,Cell} from './csv.js';
import {json,decodeJson,parseManifest,verifyMembers,verifyPreflight,expectedPaths,parseLaneHeader,parseMetrics,parseTrace,verifyMetrics,same,take,freeze,mediaType,allowedPath,EMPTY_ENV,keys} from './schema.js';
import type {Manifest,EvidenceContext,Environment,LaneHeader,MetricsRecord} from './schema.js';
const MiB=1024*1024,ZIP_LIMIT=32*MiB,TOTAL_LIMIT=96*MiB,IO_LIMIT=96*MiB;
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const BRANCHES=['INTEGRAL_DISABLED','CONDITIONAL_INTEGRATE','CONDITIONAL_HOLD','BACK_CALCULATION','NONE_INTEGRATE'];
const MODES=['NONE','CONDITIONAL','BACK_CALCULATION'];
const CRC_TABLE=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
export function crc32(b:Uint8Array):number{let c=0xffffffff;for(const x of b)c=CRC_TABLE[(c^x)&255]!^(c>>>8);return (c^0xffffffff)>>>0;}
class Reader{
 private bit=0;
 constructor(private readonly input:Uint8Array){}
 read(n:number):number{check(n>=0&&n<=16&&this.bit+n<=this.input.length*8,'Truncated DEFLATE stream');let v=0;for(let i=0;i<n;i++,this.bit++)v|=((this.input[this.bit>>>3]!>>>(this.bit&7))&1)<<i;return v;}
 align():void{this.bit=Math.ceil(this.bit/8)*8;}
 finished():boolean{return Math.ceil(this.bit/8)===this.input.length;}
}
type Huffman={table:Map<number,number>;max:number};
function huffman(lengths:readonly number[],allowEmpty=false):Huffman{
 const counts=new Uint16Array(16),next=new Uint16Array(16);let max=0,used=0;
 for(const n of lengths){check(Number.isInteger(n)&&n>=0&&n<=15,'Invalid Huffman length');if(n){counts[n]=(counts[n]??0)+1;used++;max=Math.max(max,n);}}
 if(!used){check(allowEmpty,'Empty Huffman tree');return {table:new Map(),max:0};}
 let left=1,code=0;for(let n=1;n<=15;n++){left=left*2-counts[n]!;check(left>=0,'Oversubscribed Huffman tree');code=(code+(n===1?0:counts[n-1]!))<<1;next[n]=code;}
 check(left===0||(used===1&&max===1),'Incomplete Huffman tree');
 const table=new Map<number,number>();
 lengths.forEach((n,s)=>{if(n){const c=next[n]!;next[n]=c+1;table.set((1<<n)|c,s);}});
 return {table,max};
}
function symbol(r:Reader,t:Huffman):number{let c=0;for(let n=1;n<=t.max;n++){c=(c<<1)|r.read(1);const s=t.table.get((1<<n)|c);if(s!==undefined)return s;}throw new EvidenceError('INVALID_EVIDENCE','Invalid Huffman symbol');}
const LEN_BASE=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
const LEN_EXTRA=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
const DIST_BASE=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
const DIST_EXTRA=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
const fixedLit=huffman(Array.from({length:288},(_,i)=>i<144?8:i<256?9:i<280?7:8)),fixedDist=huffman(Array(32).fill(5) as number[]);
function dynamic(r:Reader):[Huffman,Huffman]{
 const nl=r.read(5)+257,nd=r.read(5)+1,nc=r.read(4)+4;check(nl<=286,'Reserved literal count');
 const order=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15],cl=Array<number>(19).fill(0);
 for(let i=0;i<nc;i++)cl[order[i]!]=r.read(3);
 const tree=huffman(cl),lengths:number[]=[];
 while(lengths.length<nl+nd){const s=symbol(r,tree);if(s<=15)lengths.push(s);else{
  check(s<=18&&(s!==16||lengths.length>0),'Invalid code-length repeat');
  const n=s===16?r.read(2)+3:s===17?r.read(3)+3:r.read(7)+11;
  check(lengths.length+n<=nl+nd,'Code-length repeat overflow');
  const v=s===16?lengths[lengths.length-1]!:0;for(let i=0;i<n;i++)lengths.push(v);
 }}
 check(lengths[256]!>0,'Missing end-of-block symbol');return [huffman(lengths.slice(0,nl)),huffman(lengths.slice(nl),true)];
}
/** Exact stream consumption, no unbounded inflate allocation and no trailing compressed bytes. */
export async function inflateBounded(input:Uint8Array,declared:number,h:CsvHooks={}):Promise<Uint8Array>{
 capacity(Number.isSafeInteger(declared)&&declared>=0&&declared<=MEMBER_LIMIT,'Inflated member limit');cancel(h);
 h.buffers?.check('io',declared);const out=new Uint8Array(declared),r=new Reader(input);h.buffers?.retain('io',out.buffer);let pos=0,work=0,blocks=0,final=0;
 do{
  if(++blocks%256===0)await checkpoint(h);
  work+=1;final=r.read(1);const kind=r.read(2);check(kind!==3,'Reserved DEFLATE block');
  if(kind===0){r.align();const n=r.read(16),inverse=r.read(16);check((n^inverse)===65535,'Stored DEFLATE length mismatch');capacity(pos+n<=declared,'Inflate exceeds declared bounded output');for(let i=0;i<n;i++)out[pos++]=r.read(8);work+=n;}
  else{
   const [lit,dist]=kind===1?[fixedLit,fixedDist]:dynamic(r);
   for(;;){
    const s=symbol(r,lit);work++;
    if(s===256)break;
    if(s<256){capacity(pos<declared,'Inflate exceeds declared bounded output');out[pos++]=s;}
    else{
     check(s>=257&&s<=285,'Reserved DEFLATE length symbol');const i=s-257,n=LEN_BASE[i]!+r.read(LEN_EXTRA[i]!),ds=symbol(r,dist);
     check(ds<30,'Reserved DEFLATE distance symbol');const d=DIST_BASE[ds]!+r.read(DIST_EXTRA[ds]!);
     check(d<=pos,'Invalid DEFLATE back reference');capacity(pos+n<=declared,'Inflate exceeds declared bounded output');
     for(let j=0;j<n;j++){out[pos]=out[pos-d]!;pos++;}work+=n;
    }
    if(work>=65536){work=0;await checkpoint(h);}
   }
  }
  if(work>=65536){work=0;await checkpoint(h);}
 }while(!final);
 check(pos===declared&&r.finished(),'Inflated size or exact stream consumption mismatch');return out;
}
type Entry={name:string;flags:number;method:number;crc:number;compressed:number;size:number;offset:number;start:number};
function directory(bytes:Uint8Array):Entry[]{
 capacity(bytes.length<=ZIP_LIMIT,'Compressed ZIP limit');check(bytes.length>=22,'Truncated ZIP');
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=(p:number)=>v.getUint16(p,true),u32=(p:number)=>v.getUint32(p,true);
 const end=bytes.length-22;check(u32(end)===0x06054b50&&u16(end+4)===0&&u16(end+6)===0&&u16(end+20)===0,'Invalid EOCD, multi-disk, comment or trailing data');
 const n=u16(end+10),size=u32(end+12),start=u32(end+16);check(n===u16(end+8)&&n>0&&n<=64&&start+size===end,'Invalid central directory bounds');
 const entries:Entry[]=[],names=new Set<string>();let p=start,total=0;
 for(let i=0;i<n;i++){
  check(p+46<=end&&u32(p)===0x02014b50,'Invalid central entry');
  const flags=u16(p+8),method=u16(p+10),crc=u32(p+16),compressed=u32(p+20),length=u32(p+24),nl=u16(p+28),offset=u32(p+42);
  check([0,8,0x800,0x808].includes(flags)&&[0,8].includes(method)&&u16(p+6)<=20&&u16(p+30)===0&&u16(p+32)===0&&u16(p+34)===0&&nl>0&&nl<=128&&p+46+nl<=end,'Unsupported ZIP feature');
  const ext=u32(p+38),unixType=(ext>>>16)&0xf000;check((ext&16)===0&&(unixType===0||unixType===0x8000),'ZIP directory or special file forbidden');
  const name=decoder.decode(bytes.subarray(p+46,p+46+nl));check(allowedPath(name)&&!names.has(name),'Unexpected or duplicate ZIP path');names.add(name);
  capacity(length<=MEMBER_LIMIT&&(total+=length)<=TOTAL_LIMIT,'Declared member/aggregate size limit');check(method!==0||compressed===length,'Stored ZIP length mismatch');
  entries.push({name,flags,method,crc,compressed,size:length,offset,start:0});p+=46+nl;
 }
 check(p===end,'Central directory length mismatch');
 let cursor=0;
 for(const e of [...entries].sort((a,b)=>a.offset-b.offset)){
  const q=e.offset;check(q===cursor&&q+30<=start&&u32(q)===0x04034b50,'Noncontiguous or invalid local entry');
  const nl=u16(q+26);check(u16(q+4)<=20&&u16(q+6)===e.flags&&u16(q+8)===e.method&&u16(q+28)===0&&nl>0&&q+30+nl<=start,'Local header mismatch');
  check(decoder.decode(bytes.subarray(q+30,q+30+nl))===e.name,'Local name mismatch');
  e.start=q+30+nl;const finish=e.start+e.compressed;check(finish<=start,'Compressed range exceeds local area');
  if(e.flags&8){check(u32(q+14)===0&&u32(q+18)===0&&u32(q+22)===0&&finish+16<=start&&u32(finish)===0x08074b50&&u32(finish+4)===e.crc&&u32(finish+8)===e.compressed&&u32(finish+12)===e.size,'Invalid signed data descriptor');cursor=finish+16;}
  else{check(u32(q+14)===e.crc&&u32(q+18)===e.compressed&&u32(q+22)===e.size,'Local CRC/size mismatch');cursor=finish;}
 }
 check(cursor===start,'Orphan local data');capacity(bytes.length+entries.reduce((a,e)=>a+(e.method===8?e.size:0),0)<=IO_LIMIT,'ZIP extraction memory reservation exceeded');return entries;
}
async function extract(bytes:Uint8Array,e:Entry,h:CsvHooks):Promise<Uint8Array>{
 await checkpoint(h);const input=bytes.subarray(e.start,e.start+e.compressed),raw=e.method===0?input:await inflateBounded(input,e.size,h);
 check(crc32(raw)===e.crc,'ZIP CRC mismatch: '+e.name);return raw;
}
export async function unpackZip(bytes:Uint8Array,h:CsvHooks={}):Promise<Map<string,Uint8Array>>{
 const out=new Map<string,Uint8Array>();for(const e of directory(bytes))out.set(e.name,await extract(bytes,e,h));return out;
}
/** Manifest schema and member declarations are checked before inflating nonmanifest payloads. */
async function unpackEvidence(bytes:Uint8Array,ctx:EvidenceContext,h:CsvHooks):Promise<Map<string,Uint8Array>>{
 const entries=directory(bytes),manifest=entries.find(e=>e.name==='manifest.json');check(manifest,'Missing manifest');
 capacity(manifest.size<=2*MiB,'Manifest exceeds metadata budget');
 const raw=await extract(bytes,manifest,h),m=parseManifest(decodeJson(raw),ctx),canonical=json(m);h.buffers?.retain('io',canonical.buffer);
 check(raw.length===canonical.length&&raw.every((v,i)=>v===canonical[i]),'Noncanonical manifest');h.buffers?.release(canonical.buffer);
 check(same(entries.map(e=>e.name).sort(),expectedPaths(m)),'Unexpected or missing ZIP member');
 const out=new Map<string,Uint8Array>([['manifest.json',raw]]);
 for(const x of m.members){
  const e=entries.find(v=>v.name===x.path);check(e&&e.size===x.bytes,'Declared member length mismatch');
  const b=await extract(bytes,e,h);check(sha256(b)===x.sha256,'Member digest mismatch: '+x.path);out.set(x.path,b);
 }
 return out;
}
async function compress(raw:Uint8Array,budget:number,h:CsvHooks):Promise<Uint8Array|null>{
 // Stream in bounded chunks, retain compressed bytes only while they are beneficial.
 if(raw.length<32)return null;
 let n=0,beneficial=true;const chunks:Uint8Array[]=[];
 const stream=new Deflate({level:6},(chunk)=>{if(!beneficial)return;n+=chunk.length;if(n>=raw.length||n>budget){beneficial=false;return;}h.buffers?.retain('io',chunk.buffer);chunks.push(chunk);});
 try{for(let i=0;i<raw.length&&beneficial;i+=65536){await checkpoint(h);stream.push(raw.subarray(i,Math.min(i+65536,raw.length)),i+65536>=raw.length);}
 if(!beneficial)return null;
 capacity(2*n<=budget,'Compressed member staging budget exceeded');h.buffers?.check('io',n);const out=new Uint8Array(n);h.buffers?.retain('io',out.buffer);let pos=0;for(const c of chunks){out.set(c,pos);pos+=c.length;}return out;
 }finally{for(const c of chunks)h.buffers?.release(c.buffer);}
}
export async function packZip(files:ReadonlyMap<string,Uint8Array>,h:CsvHooks={}):Promise<Uint8Array>{
 check(files.size>0&&files.size<=64,'Invalid ZIP member count');
 const local:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0,cdSize=0,total=0;
 const rawTotal=[...files.values()].reduce((sum,b)=>sum+b.length,0);capacity(rawTotal<=TOTAL_LIMIT,'ZIP aggregate limit');
 const record=(n:number)=>{h.buffers?.check('io',n);const bytes=new Uint8Array(n);h.buffers?.retain('io',bytes.buffer);return {bytes,v:new DataView(bytes.buffer)};};
 const staged:Uint8Array[]=[];
 for(const [name,raw] of files){
  await checkpoint(h);check(allowedPath(name),'Unexpected ZIP member path');capacity(raw.length<=MEMBER_LIMIT&&(total+=raw.length)<=TOTAL_LIMIT,'ZIP payload limit');
  const nm=encoder.encode(name),crc=crc32(raw),budget=IO_LIMIT-rawTotal-offset-cdSize-2*MiB;
  capacity(budget>0,'ZIP staging budget exceeded');const compressed=await compress(raw,Math.floor(budget/2),h),method=compressed?8:0,data=compressed??raw;
  if(compressed)staged.push(compressed);const a=record(30+nm.length),b=record(46+nm.length),v=a.v,w=b.v;staged.push(a.bytes,b.bytes);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(8,method,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,raw.length,true);v.setUint16(26,nm.length,true);a.bytes.set(nm,30);
  w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(10,method,true);w.setUint16(14,33,true);w.setUint32(16,crc,true);w.setUint32(20,data.length,true);w.setUint32(24,raw.length,true);w.setUint16(28,nm.length,true);w.setUint32(42,offset,true);b.bytes.set(nm,46);
  local.push(a.bytes,data);central.push(b.bytes);offset+=a.bytes.length+data.length;cdSize+=b.bytes.length;capacity(offset+cdSize+22<=ZIP_LIMIT&&rawTotal+offset+cdSize+22<=IO_LIMIT,'Compressed ZIP or staging limit');
 }
 capacity(total+2*(offset+cdSize+22)<=IO_LIMIT,'ZIP output memory reservation exceeded');
 const e=record(22);e.v.setUint32(0,0x06054b50,true);e.v.setUint16(8,files.size,true);e.v.setUint16(10,files.size,true);e.v.setUint32(12,cdSize,true);e.v.setUint32(16,offset,true);
 h.buffers?.check('io',offset+cdSize+22);const out=new Uint8Array(offset+cdSize+22);h.buffers?.retain('io',out.buffer);let pos=0;for(const b of [...local,...central,e.bytes]){out.set(b,pos);pos+=b.length;}cancel(h);for(const b of [...staged,e.bytes])h.buffers?.release(b.buffer);return out;
}
function* numericRows(a:Float64Array,width:number):Iterable<readonly number[]>{for(let i=0;i<a.length;i+=width)yield Array.from(a.subarray(i,i+width));}
function* commands(t:TraceStore,source:string):Iterable<readonly Cell[]>{
 for(let j=0;j<t.counts.commandCount;j++){
  const i=j*18,k=j*5,a=t.commandNumbers,b=t.commandFlags;
  yield [...Array.from(a.subarray(i,i+15)),b[k]===1,b[k+1]===1,...Array.from(a.subarray(i+15,i+18)),b[k+2]===1,source,MODES[b[k+4]!]!,BRANCHES[b[k+3]!]!];
 }
}
function* summary(result:ExperimentResult):Iterable<readonly Cell[]>{
 for(const [i,l] of result.lanes.entries()){
  const prefix:Cell[]=[l.laneId,result.config.lanes[i]!.gainSpec.sourceId,l.preflight.status,l.executionStatus,l.terminalReason,l.stability?.continuous.status??null,l.stability?.discrete.status??null];
  if(!l.metrics.length&&!l.initialSettling&&!l.recovery)yield [...prefix,null,null,null,null,null,null,null,l.analysisStatus];
  for(const m of l.metrics)yield [...prefix,m.id,m.unit,m.windowId,m.window?.startS??null,m.window?.endS??null,m.window?.durationS??null,m.value,m.status];
  for(const [id,t] of [['initial_settling',l.initialSettling],['recovery_time',l.recovery]] as const)if(t)yield [...prefix,id,'s',t.windowId,t.window?.startS??null,t.window?.endS??null,t.window?.durationS??null,t.valueS,t.status];
 }
}
function metricRecord(l:LaneResult):MetricsRecord{return {metrics:l.metrics,initialSettling:l.initialSettling,recovery:l.recovery,analysisStatus:l.analysisStatus,analysisDiagnostic:l.analysisDiagnostic};}
function laneHeader(l:LaneResult):LaneHeader{return {laneId:l.laneId,preflight:l.preflight,executionStatus:l.executionStatus,terminalReason:l.terminalReason,executionDiagnostic:l.executionDiagnostic,stability:l.stability,analysisStatus:l.analysisStatus,analysisDiagnostic:l.analysisDiagnostic,traceHeader:l.trace?.header??null,counts:l.trace?.counts??null,eventDiagnostics:l.trace?.eventDiagnostics??[]};}
const README='Balance Lab BL.EVIDENCE.1 v1.0.0\r\nSI units; original accepted dense trial basis; status and window are part of every metric.\r\nIntegrity and schema checks are not authenticity, independent numerical qualification or hardware measurement.\r\nSubset views contain derived C rows only; original evidence is unchanged.\r\n';
export type ExportedEvidence=Readonly<{bytes:Uint8Array;filename:string;sha256:string}>;
export async function exportEvidence(result:ExperimentResult,ctx:EvidenceContext,view:ComparisonView|null=null,h:CsvHooks={},environment:Environment=EMPTY_ENV):Promise<Result<ExportedEvidence>>{
 try{
  cancel(h);const files=new Map<string,Uint8Array>();let total=0;
  const add=(name:string,b:Uint8Array)=>{capacity(b.length<=MEMBER_LIMIT&&(total+=b.length)<=TOTAL_LIMIT,'Evidence member/aggregate limit');h.buffers?.retain('io',b.buffer);files.set(name,b);};
  for(const [i,l] of result.lanes.entries()){
   await checkpoint(h);const p='lanes/'+l.laneId+'/';add(p+'header.json',json(laneHeader(l)));add(p+'metrics.json',json(metricRecord(l)));
   if(l.trace){const t=l.trace;add(p+'states.csv',await encodeCsv(CSV_HEADERS.states,numericRows(t.states,3),32001,h));add(p+'segments.csv',await encodeCsv(CSV_HEADERS.segments,numericRows(t.segments,14),32000,h));add(p+'commands.csv',await encodeCsv(CSV_HEADERS.commands,commands(t,result.config.lanes[i]!.gainSpec.sourceId),1600,h));add(p+'markers.json',json(t.markers));add(p+'terminal.json',json(t.terminal));}
  }
  add('summary.csv',await encodeCsv(CSV_HEADERS.summary,summary(result),344,h));add('README.txt',encoder.encode(README));if(view)add('subset.json',json(view));
  const m:Manifest={schemaId:'BL.EVIDENCE.1',schemaVersion:'1.0.0',baselineManifestSha256:ctx.baselineManifestSha256,artifactManifestSha256:ctx.artifactManifestSha256,environment,requestId:result.requestId,requestHash:result.requestHash,reproductionHash:result.reproductionHash,config:result.config,resolvedExperiment:result.resolvedExperiment,comparisonStatus:result.comparisonStatus,diagnostics:result.diagnostics,engineBuildId:result.engineBuildId,analysisStatus:result.analysisStatus,analysisDiagnostic:result.analysisDiagnostic,lanes:result.lanes.map(l=>({laneId:l.laneId,hasTrace:l.trace!==null,preflight:l.preflight,stability:l.stability})),view:view?{subsetId:view.subsetId,laneIds:view.laneIds,commonWindow:view.commonWindow}:null,members:[...files].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([path,b])=>({path,bytes:b.length,sha256:sha256(b),mediaType:mediaType(path)}))};
  add('manifest.json',json(m));await validateMembers(files,ctx,h,result);const bytes=await packZip(files,h);cancel(h);for(const b of files.values())h.buffers?.release(b.buffer);
  return {ok:true,value:Object.freeze({bytes,filename:'balance-lab-'+(result.reproductionHash??result.requestHash).slice(0,12)+'-evidence.zip',sha256:sha256(bytes)})};
 }catch(e){return evidenceFailure(e);}
}
function enumIndex(s:string,values:readonly string[]):number{const i=values.indexOf(s);check(i>=0,'Unknown CSV enumeration');return i;}
async function traceColumns(l:LaneHeader,files:ReadonlyMap<string,Uint8Array>,p:string,source:string,h:CsvHooks):Promise<TraceStore>{
 const c=l.counts!;h.buffers?.check('trace',8*(c.stateCount*3+c.segmentCount*14+c.commandCount*18)+c.commandCount*5);
 const states=new Float64Array(c.stateCount*3),segments=new Float64Array(c.segmentCount*14),commandNumbers=new Float64Array(c.commandCount*18),commandFlags=new Uint8Array(c.commandCount*5);for(const a of [states,segments,commandNumbers,commandFlags])h.buffers?.retain('trace',a.buffer);
 const read=async(name:string,header:readonly string[],n:number,consume:(r:readonly string[],i:number)=>void)=>{check(await decodeCsv(files.get(p+name)!,header,n,consume,h)===n,'Trace row count mismatch');};
 await read('states.csv',CSV_HEADERS.states,c.stateCount,(r,i)=>states.set(r.map(numberCell),3*i));
 await read('segments.csv',CSV_HEADERS.segments,c.segmentCount,(r,i)=>{const a=r.map((v,j)=>j===12?integerCell(v,1599):numberCell(v));segments.set(a,14*i);});
 await read('commands.csv',CSV_HEADERS.commands,c.commandCount,(r,i)=>{
  check(r[21]===source,'Command source mismatch');const a=r.slice(0,15).map((v,j)=>j===2?integerCell(v,8000000):numberCell(v));a.push(...r.slice(17,20).map(numberCell));commandNumbers.set(a,18*i);
  commandFlags.set([booleanCell(r[15]!),booleanCell(r[16]!),booleanCell(r[20]!),enumIndex(r[23]!,BRANCHES),enumIndex(r[22]!,MODES)],5*i);
 });
 return parseTrace(l,{states,segments,commandNumbers,commandFlags},decodeJson(files.get(p+'markers.json')!),decodeJson(files.get(p+'terminal.json')!));
}
export type ImportedEvidence=Readonly<{result:ExperimentResult;subset:ComparisonView|null;imported:true}>;
async function validateMembers(files:ReadonlyMap<string,Uint8Array>,ctx:EvidenceContext,h:CsvHooks,original?:ExperimentResult):Promise<ImportedEvidence>{
 const mb=files.get('manifest.json');check(mb,'Missing manifest');const m=parseManifest(decodeJson(mb),ctx);const canonical=json(m);h.buffers?.retain('io',canonical.buffer);check(mb.length===canonical.length&&mb.every((v,i)=>v===canonical[i]),'Noncanonical manifest');h.buffers?.release(canonical.buffer);verifyMembers(m,files);await verifyPreflight(m,ctx,h);
 const lanes:LaneResult[]=[];
 for(const [i,d] of m.lanes.entries()){
  await checkpoint(h);const p='lanes/'+d.laneId+'/',l=parseLaneHeader(decodeJson(files.get(p+'header.json')!),m,i),metrics=parseMetrics(decodeJson(files.get(p+'metrics.json')!),l);
  const own=original?.lanes[i]?.trace;
  const trace=d.hasTrace?(own?parseTrace(l,{states:own.states,segments:own.segments,commandNumbers:own.commandNumbers,commandFlags:own.commandFlags},decodeJson(files.get(p+'markers.json')!),decodeJson(files.get(p+'terminal.json')!)):await traceColumns(l,files,p,m.config.lanes[i]!.gainSpec.sourceId,h)):null;
  const {traceHeader:th,counts,eventDiagnostics,...metadata}=l;void th;void counts;void eventDiagnostics;
  lanes.push({...metadata,...metrics,trace});
 }
 const physical=(l:LaneResult)=>l.executionStatus==='TERMINATED'&&(l.terminalReason==='HORIZON_REACHED'||l.terminalReason==='TILT_LIMIT');
 check(m.comparisonStatus===(m.resolvedExperiment===null?'REJECTED':lanes.every(physical)?'COMPLETE':'INCOMPLETE'),'Comparison status mismatch');
 if(m.comparisonStatus==='REJECTED')check(lanes.every(l=>l.executionStatus==='NOT_EXECUTED'&&l.trace===null)&&m.analysisStatus==='NOT_APPLICABLE','Rejected request contains execution or analysis');
 else{check(m.analysisStatus!=='NOT_APPLICABLE','Accepted experiment cannot have nonapplicable analysis');
  if(m.analysisStatus==='COMPLETE')check(lanes.every(l=>l.analysisStatus==='COMPLETE'||l.analysisStatus==='NOT_APPLICABLE'),'Experiment analysis completion contradicts lane analyses');
  if(m.analysisStatus==='NOT_RUN')check(lanes.every(l=>l.analysisStatus==='NOT_RUN'||l.analysisStatus==='NOT_APPLICABLE'),'Not-run analysis contains completed lane analysis');
 }
 const selected=lanes.map(l=>l.trace);
 for(const l of lanes){cancel(h);if(l.trace){const fresh=await analyzeTrace(l.trace,selected,h);cancel(h);verifyMetrics(metricRecord(l),fresh);}}
 const result:ExperimentResult=freeze({requestId:m.requestId,requestHash:m.requestHash,reproductionHash:m.reproductionHash,config:m.config,resolvedExperiment:m.resolvedExperiment,lanes,comparisonStatus:m.comparisonStatus,diagnostics:m.diagnostics,engineBuildId:m.engineBuildId,analysisStatus:m.analysisStatus,analysisDiagnostic:m.analysisDiagnostic});
 const expected=await encodeCsv(CSV_HEADERS.summary,summary(result),344,h),actual=files.get('summary.csv')!;check(actual.length===expected.length&&actual.every((v,i)=>v===expected[i]),'Summary CSV does not match scientific evidence');
 decoder.decode(files.get('README.txt')!);
 let subset:ComparisonView|null=null;
 if(m.view){
  const raw=decodeJson(files.get('subset.json')!);keys(raw,'subsetId reproductionHash laneIds commonWindow metricsByLane analysisStatus analysisDiagnostic');
  const old=raw as unknown as ComparisonView;check(same(m.view,{subsetId:old.subsetId,laneIds:old.laneIds,commonWindow:old.commonWindow}),'Subset manifest binding mismatch');
  const fresh=take(await deriveSubset(result,old.laneIds,h));check(old.subsetId===fresh.subsetId&&old.reproductionHash===fresh.reproductionHash&&same(old.commonWindow,fresh.commonWindow)&&same(old.laneIds,fresh.laneIds)&&old.metricsByLane.length===fresh.metricsByLane.length,'Subset identity mismatch');
  check((old.analysisStatus===fresh.analysisStatus||old.analysisStatus==='INCOMPLETE')&&(old.analysisStatus==='INCOMPLETE'?typeof old.analysisDiagnostic==='string'&&old.analysisDiagnostic.length>0:old.analysisDiagnostic===null),'Subset analysis status mismatch');
  for(const [i,l] of old.metricsByLane.entries()){
   keys(l,'laneId metrics');const f=fresh.metricsByLane[i]!;check(l.laneId===f.laneId&&Array.isArray(l.metrics)&&l.metrics.length===21,'Subset lane mismatch');
   for(const [j,a] of l.metrics.entries()){const b=f.metrics[j]!;keys(a,'id unit value status windowId window diagnostic');check(a.id===b.id&&a.unit===b.unit&&a.windowId==='C'&&same(a.window,b.window)&&a.status===b.status&&(a.value===null?b.value===null:b.value!==null&&typeof a.value==='number'&&Math.abs(a.value-b.value)<=Math.max(1e-9,1e-8*Math.abs(b.value))),'Subset metric mismatch');}
  }
  subset=freeze(old);
 }
 cancel(h);return Object.freeze({result,subset,imported:true});
}
export async function importEvidence(bytes:Uint8Array,ctx:EvidenceContext,h:CsvHooks={}):Promise<Result<ImportedEvidence>>{
 try{cancel(h);h.buffers?.retain('io',bytes.buffer);const files=await unpackEvidence(bytes,ctx,h);const value=await validateMembers(files,ctx,h);for(const b of files.values())h.buffers?.release(b.buffer);h.buffers?.release(bytes.buffer);return {ok:true,value};}catch(e){return evidenceFailure(e);}
}

/** In-memory structured-clone ingress. Same owner checks as archive import, no ZIP round trip. */
export async function admitWireEvidence(input:unknown,ctx:EvidenceContext,h:CsvHooks={}):Promise<Result<ExperimentResult>>{
 try{
  cancel(h);keys(input,'requestId requestHash reproductionHash config resolvedExperiment lanes comparisonStatus diagnostics engineBuildId analysisStatus analysisDiagnostic');
  const source=input as unknown as ExperimentResult;
  check(Array.isArray(source.lanes)&&source.lanes.length>=1&&source.lanes.length<=4,'Invalid lane population');
  const {lanes:original,...meta}=source;
  for(const l of original)keys(l,'laneId preflight executionStatus terminalReason executionDiagnostic trace stability metrics initialSettling recovery analysisStatus analysisDiagnostic');
  const projection:Manifest={...meta,schemaId:'BL.EVIDENCE.1',schemaVersion:'1.0.0',baselineManifestSha256:ctx.baselineManifestSha256,artifactManifestSha256:ctx.artifactManifestSha256,environment:EMPTY_ENV,view:null,members:[],lanes:original.map(l=>({laneId:l.laneId,hasTrace:l.trace!==null,preflight:l.preflight,stability:l.stability}))};
  // Metadata-only schema projection: no members are read or represented as actual evidence.
  const m=parseManifest(decodeJson(json({...projection,members:expectedPaths(projection).filter(p=>p!=='manifest.json').map(path=>({path,bytes:0,sha256:sha256(new Uint8Array()),mediaType:mediaType(path)}))})),ctx);
  await verifyPreflight(m,ctx,h);const lanes:LaneResult[]=[];
  for(const [i,l] of original.entries()){
   await checkpoint(h);const header=parseLaneHeader(decodeJson(json(laneHeader(l))),m,i),metrics=parseMetrics(decodeJson(json(metricRecord(l))),header);
   let trace:TraceStore|null=null;
   if(l.trace){const t=l.trace;keys(t as unknown,'header counts states segments commandNumbers commandFlags markers terminal eventDiagnostics');
    trace=parseTrace(header,{states:t.states,segments:t.segments,commandNumbers:t.commandNumbers,commandFlags:t.commandFlags},decodeJson(json(t.markers)),decodeJson(json(t.terminal)));
   }
   lanes.push({...l,...metrics,trace});
  }
  check(source.comparisonStatus===(m.resolvedExperiment===null?'REJECTED':lanes.every(l=>l.executionStatus==='TERMINATED')?'COMPLETE':'INCOMPLETE'),'Comparison disposition mismatch');
  if(m.resolvedExperiment===null)check(m.analysisStatus==='NOT_APPLICABLE'&&lanes.every(l=>l.executionStatus==='NOT_EXECUTED'),'Rejected experiment contains execution');
  else check(m.analysisStatus!=='NOT_APPLICABLE'&&(m.analysisStatus!=='COMPLETE'||lanes.every(l=>l.analysisStatus==='COMPLETE'||l.analysisStatus==='NOT_APPLICABLE'))&&(m.analysisStatus!=='NOT_RUN'||lanes.every(l=>l.analysisStatus==='NOT_RUN'||l.analysisStatus==='NOT_APPLICABLE')),'Analysis disposition mismatch');
  const selected=lanes.map(l=>l.trace);
  for(const l of lanes)if(l.trace){cancel(h);const fresh=await analyzeTrace(l.trace,selected,h);cancel(h);verifyMetrics(metricRecord(l),fresh);}
  return {ok:true,value:freeze({...meta,lanes})};
 }catch(e){return evidenceFailure(e);}
}


/** Only for a locally generated, digest-checked export. Extract the already
 * worker-encoded summary member, not a second encoding or full archive unpack.
 * The UI must retain the source ZIP lease until this operation returns. */
export async function extractGeneratedSummary(bytes:ArrayBuffer,h:CsvHooks={}):Promise<Result<ExportedEvidence>>{
 try{
  const input=new Uint8Array(bytes),entries=directory(input),e=entries.find(x=>x.name==='summary.csv');
  check(e,'Missing generated summary');capacity(e.size<=512*1024,'Summary exceeds presentation budget');
  const raw=await extract(input,e,h);
  await decodeCsv(raw,CSV_HEADERS.summary,344,()=>{},h);
  const compact=raw.slice();
  return {ok:true,value:Object.freeze({bytes:compact,filename:'summary.csv',sha256:sha256(compact)})};
 }catch(e){return evidenceFailure(e);}
}
