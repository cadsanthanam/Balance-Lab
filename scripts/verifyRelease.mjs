/** F135 / BL07-R015–R017. Candidate distribution integrity only.
 * Public release remains blocked until adopted authorization and all gates exist.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync,lstatSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';

const args=process.argv.slice(2);
assert(args.length>=1&&args.length<=2&&args[0]==='--candidate'&&(args.length===1||args[1]==='--negative-fixtures'),'Public release prohibited: no approved release decision or closed gates. Use --candidate for integrity diagnostics.');
const reportPath='evidence/wave8-browser/package-integrity.json';
rmSync(reportPath,{force:true});
const read=p=>readFileSync(p);
const json=p=>JSON.parse(read(p).toString('utf8'));
const sha=(b,encoding='hex')=>createHash('sha256').update(b).digest(encoding);
const git=(...args)=>execFileSync('git',args,{maxBuffer:16*1024*1024});
const normalized=v=>Array.isArray(v)?v.map(normalized):v!==null&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,normalized(v[k])])):v;
const canonical=v=>Buffer.from(JSON.stringify(normalized(v)),'utf8');
const hashObject=v=>sha(canonical(v));
const exactText=b=>{const s=b.toString('utf8');assert(Buffer.from(s,'utf8').equals(b),'Invalid UTF-8');assert(!s.includes('\0'),'NUL in text');return s;};
const safe=p=>typeof p==='string'&&/^[A-Za-z0-9._/-]+$/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..');
const validDigest=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const csp="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";
function files(root,dir=''){
 const p=dir?join(root,dir):root,st=lstatSync(p);assert(st.isDirectory()&&!st.isSymbolicLink(),'Unexpected directory type: '+p);
 return readdirSync(p).sort().flatMap(n=>{const rel=dir?dir+'/'+n:n;assert(safe(rel),'Unsafe distribution path');const st=lstatSync(join(root,rel));assert(!st.isSymbolicLink(),'Distribution symlink');if(st.isDirectory())return files(root,rel);assert(st.isFile(),'Unexpected distribution entry');return [rel];});
}
function checkHosted(entries,checksumText,sourceIndex,identity){
 const paths=[...entries.keys()].sort();
 assert.equal(paths.length,4,'Unexpected hosted asset population');
 assert(paths.includes('index.html'),'Missing index.html');
 const one=pattern=>{const matches=paths.filter(p=>pattern.test(p));assert.equal(matches.length,1,'Unexpected asset population: '+pattern);return matches[0];};
 const main=one(/^assets\/index-[A-Za-z0-9_-]+\.js$/),worker=one(/^assets\/engine\.worker-[A-Za-z0-9_-]+\.js$/),css=one(/^assets\/index-[A-Za-z0-9_-]+\.css$/);
 const members=paths.map(path=>({path,bytes:entries.get(path).length,sha256:sha(entries.get(path)),gzipBytes:gzipSync(entries.get(path),{level:9}).length}));
 const expected=members.map(m=>m.sha256+'  dist/'+m.path+'\n').join('');
 assert.equal(checksumText,expected,'Hosted checksum population or bytes mismatch');
 const rawBytes=members.reduce((n,m)=>n+m.bytes,0),gzipBytes=members.reduce((n,m)=>n+m.gzipBytes,0);
 assert(rawBytes<=4*1024*1024&&gzipBytes<=1.5*1024*1024,'Hosted asset cap exceeded');
 const html=exactText(entries.get('index.html')),source=exactText(sourceIndex);
 const meta='<meta http-equiv="Content-Security-Policy" content="'+csp+'">';
 assert.equal(html.split(meta).length,2,'Missing or altered CSP');
 const script='<script type="module" crossorigin src="./'+main+'"></script>',link='<link rel="stylesheet" crossorigin href="./'+css+'">';
 assert.equal(html.split(script).length,2,'Invalid entry script');
 assert.equal(html.split(link).length,2,'Invalid stylesheet');
 assert(html.indexOf(meta)<html.indexOf(script),'CSP must precede script');
 // Compare the exact generated static shell with the tracked source, excluding
 // only the two known Vite asset insertions and inter-tag whitespace.
 const shell=s=>s.replace(/>\s+</g,'><').trim();
 assert.equal(shell(html.replace(script,'').replace(link,'')),shell(source.replace('<script type="module" src="/src/main.tsx"></script>','')),'Unexpected generated HTML content');
 const js=exactText(entries.get(main)),workerJs=exactText(entries.get(worker)),style=exactText(entries.get(css));
 for(const text of [js,workerJs])for(const key of ['engineBuildId','artifactManifestSha256'])assert(text.includes(identity[key]),'Bundle missing build binding: '+key);
 assert(js.includes(worker.split('/').at(-1)),'Main bundle lacks local worker asset');
 assert(!/@import\b/i.test(style),'External CSS import');
 for(const m of style.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi))assert(m[2].startsWith('data:'),'Unexpected CSS resource');
 return {members,rawBytes,gzipBytes,compressionMethod:'sum of independently gzip-compressed exact files, level 9; not measured transfer bytes'};
}
function checkOffline(bytes,p,identity){
 assert(bytes.length<=4*1024*1024,'Offline cap exceeded');
 assert.equal(p.schemaId,'BL.OFFLINE.CANDIDATE.1');assert.equal(p.distribution,'OFFLINE');assert.equal(p.releaseAuthorized,false);assert.equal(p.learned,null);
 for(const key of ['engineBuildId','artifactManifestSha256','baselineManifestSha256','fixedDigest'])assert.equal(p[key],identity[key],'Offline identity mismatch: '+key);
 assert.equal(p.html.path,'evidence/wave9-offline/balance-lab-offline.html');assert.equal(p.html.bytes,bytes.length);assert.equal(p.html.sha256,sha(bytes));
 const html=exactText(bytes);assert(!html.includes('\r'),'HTML normalization risk');
 const m=/^([\s\S]*?)<style>([\s\S]*?)<\/style>([\s\S]*?)<script>([\s\S]*?)<\/script>([\s\S]*)$/.exec(html);assert(m,'Unexpected offline structure');
 const [,head,css,middle,js,tail]=m;
 assert(!/<\/script|<!--/i.test(js)&&!/<\/style|@import\b/i.test(css),'Unsafe inline delimiters');
 assert.equal(Buffer.byteLength(js),p.script.bytes);assert.equal(sha(js),p.script.sha256);
 assert.equal(Buffer.byteLength(css),p.style.bytes);assert.equal(sha(css),p.style.sha256);
 const hash='sha256-'+sha(js,'base64');assert.equal(p.script.cspHash,hash);
 const expectedCsp="default-src 'none'; script-src '"+hash+"'; style-src 'unsafe-inline'; img-src data: blob:; worker-src blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
 assert.equal(head.split('<meta http-equiv="Content-Security-Policy" content="'+expectedCsp+'">').length,2,'Offline CSP hash or policy mismatch');
 const shell=head+middle+tail;assert(!/<script\b|<link\b|<iframe\b|\b(?:src|href|action)\s*=/i.test(shell),'Offline shell has external or executable resource');
 for(const k of ['engineBuildId','artifactManifestSha256'])assert(js.includes(identity[k]),'Offline entry missing build binding: '+k);
 for(const m of css.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi))assert(m[2].startsWith('data:'),'Unexpected offline CSS resource');
 return {bytes:bytes.length,sha256:sha(bytes),scriptSha256:sha(js),cspHash:hash,styleSha256:sha(css)};
}
const head=git('rev-parse','HEAD').toString().trim();
assert.equal(read('evidence/wave8-browser/commit.txt').toString().trim(),head,'Build checkout identity mismatch');
git('diff','--quiet','HEAD','--');
const base=json('docs/ADOPTED_BASELINE.json'),identity=json('evidence/wave8-browser/identity.json');
assert.equal(identity.domain,'BL.WAVE8.CANDIDATE.1');assert.equal(identity.releaseAuthorized,false);assert.equal(identity.learned,null);
for(const x of [...base.owners,...base.planning]){assert(safe(x.path)&&validDigest(x.sha256),'Invalid frozen path or digest');assert.equal(sha(git('show',base.snapshot.commitSha+':'+x.path)),x.sha256,'Frozen member mismatch: '+x.path);}
for(const x of base.owners)assert.equal(sha(read(x.path)),x.sha256,'Current owner mismatch');
const npm=sha(read('package-lock.json')),python=sha(read('research/requirements.lock.txt'));
assert.equal(npm,base.toolchain.npmLockSha256);assert.equal(python,base.toolchain.pythonLockSha256);
const excluded=new Set(['docs/ADOPTED_BASELINE.json','docs/BL_FILE_BUILD_MANIFEST.csv','docs/BL_MASTER_BUILD_CHECKLIST.md']);
const paths=git('ls-files','-z').toString('utf8').split('\0').filter(Boolean).sort();
for(const p of paths){assert(safe(p),'Unsafe tracked path');const st=lstatSync(p);assert(st.isFile()&&!st.isSymbolicLink(),'Unexpected tracked file type');}
const source=paths.filter(p=>!excluded.has(p)).map(path=>({path,sha256:sha(read(path))}));
assert.deepEqual(identity.source,source,'Source membership or digest mismatch');
const fixedDigest=sha(read('models/fixed-minimax.json'));assert.equal(identity.fixedDigest,fixedDigest);
const derived={domain:identity.domain,baselineManifestSha256:sha(read('docs/ADOPTED_BASELINE.json')),sourceTreeDigest:hashObject(source),dependencyLockDigest:hashObject({npm,python,toolchain:base.toolchain}),artifactManifestSha256:hashObject({domain:'BL.PRIVATE.CLASSICAL_CANDIDATE.1',fixedDigest,learned:null})};
for(const [k,v] of Object.entries(derived))assert.equal(identity[k],v,'Derived build identity mismatch: '+k);
assert.equal(identity.engineBuildId,hashObject(derived),'Engine identity mismatch');
const entries=new Map(files('dist').map(p=>[p,read(join('dist',p))]));
const checksumText=exactText(read('evidence/wave8-browser/dist.sha256')),sourceIndex=read('index.html');
const hosted=checkHosted(entries,checksumText,sourceIndex,identity);
const bytes=read('evidence/wave9-offline/balance-lab-offline.html'),packaging=json('evidence/wave9-offline/packaging.json');
const offline=checkOffline(bytes,packaging,identity);
const negative=[];
function rejects(label,f){assert.throws(f,undefined,'Expected rejection: '+label);negative.push(label);}
if(args.includes('--negative-fixtures')){
 rejects('changed hosted bytes',()=>{const copy=new Map(entries);copy.set('index.html',Buffer.concat([copy.get('index.html'),Buffer.from(' ')]));checkHosted(copy,checksumText,sourceIndex,identity);});
 rejects('undeclared asset',()=>checkHosted(new Map([...entries,['private.txt',Buffer.from('x')]]),checksumText,sourceIndex,identity));
 rejects('incorrect hosted CSP even with recomputed checksums',()=>{const copy=new Map(entries);copy.set('index.html',Buffer.from(exactText(copy.get('index.html')).replace("default-src 'self'","default-src *")));const sums=[...copy.keys()].sort().map(p=>sha(copy.get(p))+'  dist/'+p+'\n').join('');checkHosted(copy,sums,sourceIndex,identity);});
 rejects('offline byte alteration',()=>checkOffline(Buffer.concat([bytes,Buffer.from(' ')]),packaging,identity));
 rejects('offline identity mismatch',()=>checkOffline(bytes,{...packaging,engineBuildId:'0'.repeat(64)},identity));
 rejects('offline CSP policy alteration even with recomputed HTML checksum',()=>{const modified=Buffer.from(exactText(bytes).replace("connect-src 'none'","connect-src *"));checkOffline(modified,{...packaging,html:{...packaging.html,bytes:modified.length,sha256:sha(modified)}},identity);});
}
const result={schemaId:'BL.CANDIDATE.PACKAGE.INTEGRITY.1',checkout:head,engineBuildId:identity.engineBuildId,artifactManifestSha256:identity.artifactManifestSha256,baselineManifestSha256:identity.baselineManifestSha256,releaseAuthorized:false,qualification:'NOT_ESTABLISHED',learned:null,checks:'PASS',hosted,offline,negativeFixtures:negative,limitations:['Static integrity only; not security or scientific qualification','No owner-approved public release, license disposition or device acceptance','G0–G4 remain open']};
writeFileSync(reportPath,JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(result));
