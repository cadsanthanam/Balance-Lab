/** BL06 §14/17, BL07 §14: explicit evidence transactions and local file handoff. */
import {useEffect,useState,memo} from 'react';
import {sameNonReplay} from '../app/session.js';
import type {RenderSession as Session} from '../app/session.js';
import {evidenceMetadata} from '../app/viewQueries.js';
import {ZIP_BYTE_LIMIT} from '../workers/protocol.js';
import {SettingsStrip} from './Results.js';
import type {ViewProps} from './Results.js';
import {LaneStatus} from './Status.js';
export function reproductionAvailable(s:Session):boolean{
 const r=s.committed?.result;
 return !!r?.resolvedExperiment&&!!r.reproductionHash&&r.engineBuildId===s.build.engineBuildId&&r.resolvedExperiment.artifactManifestSha256===s.build.artifactManifestSha256;
}
/** URL lease is bound to one generated download. Cleanup on replacement/unmount. */
function DownloadLink({session:s,dispatch}:ViewProps){
 const d=s.download,[link,setLink]=useState<{key:string;url:string}|null>(null),[failure,setFailure]=useState<string|null>(null),[requested,setRequested]=useState<string|null>(null),[retry,setRetry]=useState(0);
 const key=d.bytes?d.identity+':'+d.sha256+':'+d.format:null;
 useEffect(()=>{
  if(!d.bytes||key===null){setLink(null);return;}
  let url:string|null=null;
  try{url=URL.createObjectURL(new Blob([d.bytes],{type:d.format==='CSV'?'text/csv;charset=utf-8':'application/zip'}));setLink({key,url});setFailure(null);}
  catch{setFailure('Browser could not prepare the local download. Retain the bytes and retry the view.');}
  return ()=>{if(url!==null)URL.revokeObjectURL(url);};
 },[d.bytes,d.format,key,retry]);
 if(d.status!=='AVAILABLE'||!d.bytes)return d.status==='DELIVERED_TO_BROWSER'?<p role="status">Download requested — disk saving is not confirmed.{d.format==='CSV'?' Summary only; full trace evidence has not been marked exported.':''}</p>:d.status==='BUILDING'?<p role="status">Preparing {d.format==='CSV'?'summary CSV':'evidence ZIP'}…</p>:d.status==='FAILED'||d.status==='CANCELLED'?<p>{d.status==='FAILED'?'Export failed; retry from retained evidence.':'Export cancelled; retained evidence is unchanged.'}</p>:null;
 return <div className="bl-panel bl-stack"><h3>Generated file</h3><p>{d.filename} · {d.bytes.byteLength} bytes · {d.format==='CSV'?'original summary only':'scientific archive'}</p><p>Source identity: <code>{d.identity}</code></p><p>SHA-256: <code>{d.sha256}</code></p>
 {failure&&<><p className="bl-error">{failure}</p><button type="button" onClick={()=>setRetry(v=>v+1)}>Retry download preparation</button></>}
 {key!==null&&link?.key===key&&<a className="bl-button" href={link.url} download={d.filename??undefined} onClick={()=>setRequested(key)}>Download {d.format==='CSV'?'summary CSV':'evidence ZIP'}</a>}
 <p className="bl-help">If the download is blocked, retry the link. Confirm handoff only after requesting the download. The browser cannot verify saving to disk.</p>
 <div className="bl-actions"><button type="button" disabled={key===null||link?.key!==key||requested!==key||s.active!==null} onClick={()=>dispatch({type:'DOWNLOAD_HANDOFF',identity:d.identity!,sha256:d.sha256!})}>Download requested — release file</button><button type="button" disabled={s.active!==null} onClick={()=>dispatch({type:'DISCARD_DOWNLOAD'})}>Discard generated file</button></div></div>;
}
function Review({session:s,dispatch}:ViewProps){
 const p=s.pending;if(!p)return null;const e=p.evidence,r=e?evidenceMetadata(e.result):null;
 return <section className="bl-panel bl-stack"><h3>{p.kind==='IMPORT'?'Imported evidence review':p.kind==='DIAGNOSTIC'?'Pending diagnostic evidence':'Request diagnostic'}</h3><p>{p.detail}</p>
 {e&&r&&<><p>{p.kind==='IMPORT'?'BL.EVIDENCE.1 v1.0.0 · integrity and schema checked; not proof of authorship.':'Incomplete or differing execution; not a qualified comparison.'}</p><p>Identity: <code>{e.identity}</code></p><p>Engine: <code>{r.engineBuildId}</code></p><p>Artifact manifest: <code>{r.resolvedExperiment?.artifactManifestSha256??'Unavailable'}</code></p><SettingsStrip config={r.config}/><p>Physical comparison: {r.comparisonStatus}; analysis: {r.analysisStatus}. {r.lanes.some(l=>l.hasTrace)?'Accepted trajectory available for replay on opening.':'No valid trajectory available.'}</p>{r.lanes.map(l=><div key={l.laneId}><h4>{l.laneId}</h4><LaneStatus lane={l} timeS={l.terminal?.tS??null}/></div>)}<p>Opening leaves the draft unchanged; replacement requires confirmation.</p></>}
 {!r&&p.reports?.preflightReports.map(l=><p key={l.laneId}>{l.laneId}: {l.preflight.status} — {l.preflight.detail??'Not executed'}</p>)}
 <div className="bl-actions">{e&&(p.kind==='IMPORT'||r?.lanes.some(l=>l.hasTrace))&&<button type="button" disabled={s.active!==null||s.confirmation!==null} onClick={()=>dispatch({type:'OPEN_PENDING'})}>{p.kind==='IMPORT'?'Open imported evidence':'Open diagnostic result'} (confirm)</button>}<button type="button" disabled={s.active!==null||s.confirmation!==null} onClick={()=>dispatch({type:'DISCARD_PENDING'})}>Discard pending evidence</button></div>
 </section>;
}
function EvidenceActionsBody(props:ViewProps){
 const {session:s,dispatch,now}=props,e=s.committed,p=s.pending?.evidence,locked=s.active!==null||s.pendingRun!==null||s.confirmation!==null,held=s.download.bytes!==null;
 const two=!!e&&!!p,canExport=!locked&&!held&&!two;
 const [fileError,setFileError]=useState<string|null>(null);
 return <section className="bl-panel bl-stack" aria-label="Evidence actions"><h2>Scientific evidence</h2><p>Files stay local to this browser. No automatic upload or export. Export captures the original evidence, not edited settings.</p>
 {e&&<p>Committed selection: <code>{e.identity}</code>. {e.downloaded?'Full archive handoff requested.':'Full archive handoff not confirmed.'}</p>}
 <div className="bl-actions">
 <button type="button" disabled={!canExport||!e} onClick={()=>dispatch({type:'EXPORT',target:'COMMITTED',format:'ZIP'})}>Export evidence ZIP</button>
 <button type="button" disabled={!canExport||!e} onClick={()=>dispatch({type:'EXPORT',target:'COMMITTED',format:'CSV'})}>Export summary CSV</button>
 {s.presentation.subset&&<button type="button" disabled={!canExport||!e} onClick={()=>dispatch({type:'EXPORT',target:'COMMITTED',format:'ZIP',includeSubset:true})}>Export original ZIP + selected subset</button>}
 <button type="button" disabled={locked||held||!!p||!reproductionAvailable(s)} onClick={()=>dispatch({type:'REPRODUCE',now:now()})}>Reproduce original experiment</button>
 <button type="button" disabled={locked||!e} onClick={()=>dispatch({type:'USE_AS_DRAFT'})}>Use settings as draft</button>
 <button type="button" disabled={locked||!e} onClick={()=>dispatch({type:'CLEAR',target:'COMMITTED'})}>Clear result</button></div>
 {!reproductionAvailable(s)&&<p className="bl-help">Reproduction requires a compatible resolved experiment and original reproduction identity.</p>}
 <div className="bl-field"><label htmlFor="bl-import-file">Import evidence ZIP (maximum 32 MiB)</label><input id="bl-import-file" type="file" accept=".zip,application/zip" disabled={locked||held||!!p} aria-invalid={fileError!==null} aria-describedby={fileError?'bl-import-error':undefined} onChange={ev=>{const file=ev.currentTarget.files?.[0];ev.currentTarget.value='';if(!file)return;if(file.size<22||file.size>ZIP_BYTE_LIMIT){setFileError('Invalid ZIP size. Choose a compatible archive up to 32 MiB.');return;}setFileError(null);dispatch({type:'IMPORT_FILE',file,now:now()});}}/>{fileError&&<p id="bl-import-error" className="bl-error" role="alert">{fileError}</p>}</div>
 {two&&<p className="bl-notice">Two evidence sets are retained. Review or release one explicitly before creating another copy for export.</p>}
 {p&&<div className="bl-actions"><button type="button" disabled={!canExport} onClick={()=>dispatch({type:'EXPORT',target:'PENDING',format:'ZIP'})}>Export pending evidence ZIP</button></div>}
 {s.presentation.subset&&<p className="bl-help">Default ZIP and CSV retain all original lanes. The explicit subset ZIP also includes the derived view.</p>}
 <DownloadLink {...props}/><Review {...props}/>
 </section>;
}

export const EvidenceActions=memo(EvidenceActionsBody,(a,b)=>a.dispatch===b.dispatch&&a.now===b.now&&sameNonReplay(a.session,b.session));
