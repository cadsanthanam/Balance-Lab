import { readFileSync, existsSync, lstatSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { posix } from 'node:path';
import assert from 'node:assert/strict';

const parent='f29b10f641c67ed33adbe8bc722a0dd9a86a9872';
const decision='460eecac567b12cb5bd76448bf527a1b1c4ba9bf';
const recordPath='docs/ADOPTED_BASELINE.json';
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=p=>readFileSync(p);
const frozen=(commit,p)=>execFileSync('git',['show',commit+':'+p],{maxBuffer:8*1024*1024});
const check=(condition,detail)=>assert.ok(condition,detail);
const safePath=p=>typeof p==='string'&&/^[A-Za-z0-9._/-]+$/.test(p)&&!p.startsWith('/')&&p.split('/').every(x=>x&&x!=='.'&&x!=='..');
const exact=(a,b,msg)=>assert.deepEqual(a,b,msg);
const keys=(v,k)=>{check(v&&typeof v==='object'&&!Array.isArray(v),'Expected object');exact(Object.keys(v).sort(),k.split(',').sort(),'Unexpected keys');};
const digest=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
function csv(text){
  const rows=[];let row=[],field='',state='start';
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(state==='quoted'){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else state='closed';}else field+=c;continue;}
    if(c===','||c==='\n'||c==='\r'){
      if(c==='\r'){check(text[i+1]==='\n','Invalid CSV CR');i++;}
      row.push(field);field='';state='start';
      if(c!==','){rows.push(row);row=[];}
      continue;
    }
    if(c==='"'){check(state==='start'&&field==='','Invalid quote');state='quoted';continue;}
    check(state!=='closed','Trailing data after quote');field+=c;state='bare';
  }
  check(state!=='quoted','Unclosed CSV quote');
  if(field!==''||row.length||state!=='start'){row.push(field);rows.push(row);}
  return rows;
}
function progress(text){
  const a='<!-- BL_PROGRESS_BEGIN -->\n',b='<!-- BL_PROGRESS_END -->';
  check(text.split(a).length===2&&text.split(b).length===2,'Expected exactly one progress block');
  const [pre,tail]=text.split(a),[rows,post]=tail.split(b);
  return {pre,post,rows:csv(rows)};
}
const args=process.argv.slice(2);
const stage=args[args.indexOf('--stage')+1];
check(args.includes('--stage')&&['2','release'].includes(stage),'Specify supported stage');
check(stage!=='release','Public build prohibited: Wave 2-scoped authorization; G0/G1–G4 not closed');
const preinstall=args.includes('--preinstall');
check(args.every(x=>['--stage','2','--preinstall','--negative-fixtures'].includes(x)),'Unsupported arguments');
const baseBytes=read(recordPath);
exact(baseBytes,frozen(decision,recordPath),'Owner decision bytes changed');
const base=JSON.parse(baseBytes.toString('utf8'));
keys(base,'schemaId,schemaVersion,profile,owners,planning,snapshot,toolchain,approval,implementationAuthorized');
check(base.schemaId==='BL.BASELINE.1'&&base.schemaVersion==='1.0.0'&&base.profile==='PHASE_1_FDP','Wrong baseline identity');
check(base.implementationAuthorized===true&&base.approval.decisionId==='BL-W2-SCOPED-20261129-01'&&base.approval.scope.includes('OPERATIVE W2-ONLY EXTENSION:'),'No valid scoped authorization');
const prior=JSON.parse(frozen('9bf3afc0ade91d44c7fd252862837886b6524ff5',recordPath).toString('utf8')); 
for(const key of ['owners','planning','snapshot','toolchain','profile'])exact(base[key],prior[key],'Unauthorized prior baseline change: '+key);
keys(base.snapshot,'archiveSha256,commitSha');
check(base.snapshot.commitSha===parent&&base.snapshot.archiveSha256==='c6160e1d62d66612216b472d52880fdbb8bfb4928d0c505db82e3f6a48127c7f','Wrong frozen snapshot');
check(base.owners.length===8&&base.planning.length===2,'Wrong baseline member count');
const ownerNames=['00_MASTER_GOVERNANCE','01_PHYSICAL_SYSTEM','02_PID_CLASSICAL_CONTROL','03_SIMULATION_RUNTIME','04_EXPERIMENTS_EVIDENCE','05_AI_LEARNING_CONTROL','06_GUI_UX_PEDAGOGY','07_ARCHITECTURE_RELEASE'];
exact(base.owners.map(x=>x.path),ownerNames.map(x=>'docs/ssot/BL_SSOT_'+x+'.md'),'Owner order/paths');
for(const item of [...base.owners,...base.planning]){
  keys(item,'path,version,sha256');check(safePath(item.path)&&digest(item.sha256)&&typeof item.version==='string','Invalid baseline member');
  check(sha(frozen(parent,item.path))===item.sha256,'Frozen snapshot digest mismatch: '+item.path);
}
for(const item of base.owners)check(sha(read(item.path))===item.sha256,'Current owner mismatch: '+item.path);
const manifestPath='docs/BL_FILE_BUILD_MANIFEST.csv',checklistPath='docs/BL_MASTER_BUILD_CHECKLIST.md';
exact(base.planning.map(x=>x.path),[checklistPath,manifestPath],'Planning member paths');
const old=csv(frozen(parent,manifestPath).toString('utf8')),cur=csv(read(manifestPath).toString('utf8'));
exact(old[0],['file_id','wave','path','kind','owner','requirements','dependency_paths','test_ids','purpose','status'],'Inventory header');
exact(cur[0],old[0],'Current inventory header');
check(old.length===151&&cur.length===151,'Inventory length');
const rows=new Map(),ids=new Set();
for(let i=1;i<old.length;i++){
  const o=old[i],r=cur[i];
  check(o.length===10&&r.length===10,'Inventory row width');
  exact(r.slice(0,9),o.slice(0,9),'Unauthorized inventory change: '+o[0]);
  check(['NOT_STARTED','IN_PROGRESS','IMPLEMENTED','TEST_FAILED','BLOCKED','VERIFIED','ACCEPTED'].includes(r[9]),'Invalid file status');
  const [id,w,path]=o;
  check(/^F\d{3}$/.test(id)&&!ids.has(id)&&safePath(path)&&!rows.has(path)&&/^[0-9]$/.test(w),'Invalid inventory identity');
  rows.set(path,o);ids.add(id);
}
const done=new Set(),active=new Set();
function visit(p){
  check(!active.has(p),'Cycle in generation inventory: '+p);
  if(done.has(p))return;
  active.add(p);const r=rows.get(p);check(r,'Unknown prerequisite '+p);
  for(const d of r[6].split(' ').filter(Boolean)){check(rows.has(d)&&+rows.get(d)[1]<=+r[1],'Invalid prerequisite '+d+' for '+p);visit(d);}
  active.delete(p);done.add(p);
}
for(const p of rows.keys())visit(p);
const before=progress(frozen(parent,checklistPath).toString('utf8')),after=progress(read(checklistPath).toString('utf8'));
exact(after.pre,before.pre,'Checklist static prefix changed');exact(after.post,before.post,'Checklist static suffix changed');
exact(after.rows[0],['id','status','evidence'],'Progress header');
check(before.rows.length===after.rows.length,'Progress row count');
for(let i=1;i<before.rows.length;i++){
  const [id,status,evidence]=after.rows[i];check(after.rows[i].length===3&&id===before.rows[i][0],'Progress row identity changed');
  check((/^G[0-4]$/.test(id)?['OPEN','PASS']:['NOT_RUN','BLOCKED','PASS','FAIL','NOT_APPLICABLE']).includes(status),'Invalid progress status');
  if(evidence==='-')check(status==='NOT_RUN'||status==='OPEN','Missing evidence for '+id);
  else {
    const m=/^([^#]+)#([a-f0-9]{64})$/.exec(evidence);
    check(m&&safePath(m[1])&&existsSync(m[1])&&sha(read(m[1]))===m[2],'Invalid evidence identity for '+id);
  }
  if(/^G[0-4]$/.test(id))check(status==='OPEN','No gate may close under W2-scoped authorization');
}
const expected=new Set([...rows].filter(([,r])=>+r[1]<=2).map(([p])=>p));
check(expected.size===37,'Wave 0–2 inventory count');
const actual=execFileSync('git',['ls-files','-z']).toString('utf8').split('\0').filter(Boolean);
exact([...actual].sort(),[...expected].sort(),'Missing or undeclared Wave 2 paths');
for(const p of actual)check(lstatSync(p).isFile()&&!lstatSync(p).isSymbolicLink(),'Unexpected tracked file type '+p);
const lock=JSON.parse(read('package-lock.json').toString('utf8')),pkg=JSON.parse(read('package.json').toString('utf8'));
check(sha(read('package-lock.json'))===base.toolchain.npmLockSha256&&sha(read('research/requirements.lock.txt'))===base.toolchain.pythonLockSha256,'Dependency lock hash mismatch');
check(process.version==='v'+base.toolchain.nodeVersion&&read('.nvmrc').toString('utf8').trim()===base.toolchain.nodeVersion,'Wrong Node runtime');
exact(pkg.engines,{node:base.toolchain.nodeVersion,npm:base.toolchain.npmVersion},'Engine pins');
exact(pkg.dependencies,lock.packages[''].dependencies,'Direct dependency pins');exact(pkg.devDependencies,lock.packages[''].devDependencies,'Dev dependency pins');
for(const field of ['dependencies','devDependencies'])for(const [n,v] of Object.entries(pkg[field]))check(lock.packages['node_modules/'+n]?.version===v,'Lock direct mismatch '+n);
const workflow=read('.github/workflows/ci.yml').toString('utf8');
for(const pin of base.toolchain.actionPins)check(workflow.includes(pin.name+'@'+pin.commitSha),'Missing pinned action '+pin.name);
for(const m of workflow.matchAll(/uses:\s*([^\s@]+)@([^\s]+)/g))check(base.toolchain.actionPins.some(p=>p.name===m[1]&&p.commitSha===m[2]),'Unapproved action '+m[0]);
function graphCheck(edges){
  const visited=new Set(),onstack=new Set();
  function walk(p){check(!onstack.has(p),'Import cycle: '+p);if(visited.has(p))return;onstack.add(p);for(const q of edges.get(p)??[])walk(q);onstack.delete(p);visited.add(p);}
  for(const p of edges.keys())walk(p);
}
const permitted={
 'src/core/contracts.ts':[],
 'src/core/units.ts':[],
 'src/core/strictJson.ts':['src/core/contracts.ts'],
 'src/core/canonical.ts':['src/core/contracts.ts','src/core/strictJson.ts'],
 'src/core/sha256.ts':['src/core/contracts.ts','src/core/canonical.ts','src/core/strictJson.ts'],
 'src/core/validation.ts':['src/core/contracts.ts','src/core/units.ts','src/core/strictJson.ts'],
 'src/physics/plant.ts':['src/core/contracts.ts','src/core/units.ts','src/core/validation.ts'],
 'src/physics/sensors.ts':['src/core/contracts.ts','src/core/units.ts','src/core/validation.ts'],
 'src/physics/actuator.ts':['src/core/contracts.ts','src/core/validation.ts'],
 'src/physics/disturbance.ts':['src/core/contracts.ts','src/core/units.ts','src/core/validation.ts']
};
function edge(from,spec){
  if(!spec.startsWith('.')){check(from==='src/core/sha256.ts'&&spec==='@noble/hashes/sha256','Forbidden core import '+from+' -> '+spec);return null;}
  const to=posix.normalize(posix.join(posix.dirname(from),spec)).replace(/\.js$/,'.ts');
  check(permitted[from]?.includes(to),'Forbidden direct edge '+from+' -> '+to);
  return to;
}
if(!preinstall){
  const ts=await import('typescript'),edges=new Map();
  for(const from of Object.keys(permitted)){
    const ast=ts.createSourceFile(from,read(from).toString('utf8'),ts.ScriptTarget.ES2022,true);
    const deps=[];
    function inspect(node){
      let spec;
      if(ts.isImportDeclaration(node)||ts.isExportDeclaration(node))spec=node.moduleSpecifier;
      else if(ts.isImportTypeNode(node)){check(ts.isLiteralTypeNode(node.argument),'Nonliteral import type');spec=node.argument.literal;}
      else if(ts.isCallExpression(node)&&(node.expression.kind===ts.SyntaxKind.ImportKeyword||node.expression.getText(ast)==='require')){check(node.arguments.length===1,'Invalid import call');spec=node.arguments[0];}
      if(spec){check(ts.isStringLiteral(spec),'Dynamic import specifier');const target=edge(from,spec.text);if(target)deps.push(target);}
      ts.forEachChild(node,inspect);
    }
    inspect(ast);edges.set(from,deps);
  }
  graphCheck(edges);
  if(args.includes('--negative-fixtures')){
    assert.throws(()=>edge('src/core/units.ts','react'));
    assert.throws(()=>edge('src/core/contracts.ts','./units.js'));
    assert.throws(()=>edge('src/physics/plant.ts','../control/pid.js'));
    assert.throws(()=>edge('src/physics/actuator.ts','./disturbance.js'));
    assert.throws(()=>graphCheck(new Map([['a',['b']],['b',['a']]])));
  }
}
console.log(JSON.stringify({scope:'W1–W2 only; G0 OPEN; no production release',baselineDigest:sha(baseBytes),snapshot:parent,inventoryPaths:rows.size,stagePaths:actual.length,requiredWave1:21,requiredWave2:5,preinstall,importGraph:preinstall?'NOT_RUN':'PASS',negativeFixtures:args.includes('--negative-fixtures')?'PASS':'NOT_RUN'}));
