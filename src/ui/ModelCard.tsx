/** BL06 §18.2 / BL05: only supplied inference and provenance; no training in UI. */
import type {RenderSession as Session} from '../app/session.js';
import type {PreflightReport} from '../core/contracts.js';
import {evidenceMetadata,configuredFeatures} from '../app/viewQueries.js';
import {displayNumber} from './Status.js';
export function ModelCard({session:s,context='DRAFT'}:{session:Session;context?:'DRAFT'|'COMMITTED'}){
 const r=context==='COMMITTED'&&s.committed?evidenceMetadata(s.committed.result):null;
 const current=context==='DRAFT'&&s.preview.status==='AVAILABLE'&&s.preview.revision===s.draft.revision&&s.draft.canonical!==null?s.preview.data:null;
 const c=r?.config??(context==='DRAFT'?s.draft.canonical:null);
 const features=c?configuredFeatures(c.plant.mpKg,c.plant.hM):null;
 const lanes=r?.lanes??current?.preflightReports??[];
 const reports:readonly PreflightReport[]=lanes.filter(l=>c?.lanes.find(x=>x.laneId===l.laneId)?.gainSpec.sourceId==='BL.GAIN.ML.1').map(l=>l.preflight);
 return <section className="bl-panel bl-stack" aria-label="Learned controller model"><h2>Learned gain surrogate</h2>
 <p>Offline supervised approximation of analytical sampled PID gain scheduling for known configured payload mass and height. It does not learn during replay or command torque directly. Exact analytical scheduling remains available without ML.</p>
 <p className="bl-notice" data-tone="warning">{s.mlAvailable?'Approved artifact availability reported by the build. Inference is subject to actual preflight.':'No approved learned model is available in this candidate. Learned lanes cannot run; no substitute gains are supplied.'}</p>
 <h3>Configured and canonical inputs · {context==='COMMITTED'?'committed evidence':'draft'}</h3>
 {c?<p>Configured mass: {c.plant.mpKg} kg; height: {c.plant.hM} m; sample period: {c.tsUs/1000} ms.</p>:<p>No valid configuration in this context.</p>}
 {features?.ok&&<p>Canonical model inputs: {features.value.canonicalFeatures.mpKg} kg, {features.value.canonicalFeatures.hM} m. This is a configured input pair, not an inference result.</p>}
 <p>Domain: 0–0.8 kg, 0.30–0.60 m; learned target at 5 ms. For exactly zero payload, the feature height is canonicalized to 0.45 m while physical height remains unchanged. This exact-zero rule need not yield a continuous prediction across the boundary.</p>
 <h3>Network and normalization</h3><svg viewBox="0 0 320 100" width="100%" role="img" aria-label="Schematic network: two inputs, two hidden layers of sixteen tanh units each, three linear outputs">
 {['2 inputs','16 tanh','16 tanh','3 linear'].map((v,i)=><g key={v}><rect x={5+i*80} y="25" width="70" height="40" rx="4" fill="none" stroke="currentColor"/><text x={40+i*80} y="49" textAnchor="middle" fontSize="11" fill="currentColor">{v}</text>{i<3&&<path d={'M '+(75+i*80)+' 45 h 10'} stroke="currentColor"/>}</g>)}</svg>
 <p>Schematic, not all nodes shown. Architecture 2–16–16–3, 371 trainable parameters. Standardization is fitted to training data only; hidden activation tanh, linear output with inverse output scaling.</p>
 <h3>Actual inference and target</h3>
 {reports.length?reports.map((p,i)=><Inference key={i} report={p}/>):<p>No learned inference result in this context.</p>}
 <p>Target: BL.GAIN.ZOH_PP.1 v1.0.0; feature profile: BL.FEATURE.MASS_HEIGHT.1 v1.0.0. The training labels are synthetic analytical gains, not hardware measurements.</p>
 <h3>Qualification evidence</h3><p>Training fits weights; validation evaluates a frozen candidate before authorized held-out testing; coverage examines boundary cases. Per-gain mean relative and maximum errors, closed-loop paired outcomes, browser parity and regression comparator evidence are unavailable for approved production inference in this candidate. No accuracy, confidence or superiority claim is made.</p>
 <h3>Provenance</h3><p>Build artifact binding: <code>{r?.resolvedExperiment?.artifactManifestSha256??s.build.artifactManifestSha256}</code>. No public model upload or candidate selection is available.</p>
 </section>;
}
function Inference({report:p}:{report:PreflightReport}){
 const g=p.predictedGains??p.resolvedGain?.gains??null;
 return <div className="bl-panel bl-stack"><p>Admission: {p.status}. {p.detail??p.mlReason??''}</p>
 {p.rawFeatures&&<p>Raw features: {p.rawFeatures.mpKg} kg, {p.rawFeatures.hM} m.</p>}{p.canonicalFeatures&&<p>Canonical features: {p.canonicalFeatures.mpKg} kg, {p.canonicalFeatures.hM} m.</p>}
 <p>Normalized features: not supplied by this report.</p>
 {g?<><p>{p.status==='ACCEPTED'?'Admitted gains':'Rejected prediction — diagnostic only'}: {displayNumber(g.kp,'N·m/rad')}, {displayNumber(g.ki,'N·m/(rad·s)')}, {displayNumber(g.kd,'N·m·s/rad')}.</p><details><summary>Exact predicted gains and artifact</summary><p>Kp {g.kp}; Ki {g.ki}; Kd {g.kd} (SI). Model parameter digest: <code>{p.resolvedGain?.modelArtifactSha256??'Unavailable'}</code>.</p></details></>:<p>No numeric predicted gains available.</p>}
 </div>;
}
