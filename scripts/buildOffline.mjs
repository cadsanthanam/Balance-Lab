/** F134 / BL07-R016. Private distribution only; no release authority. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync,mkdirSync,rmSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {build} from 'vite';
import ts from 'typescript';

const dir='evidence/wave9-offline',intermediate=join(dir,'intermediate');
const output=join(dir,'balance-lab-offline.html'),report=join(dir,'packaging.json');
const sha=(bytes,encoding='hex')=>createHash('sha256').update(bytes).digest(encoding);
const read=p=>readFileSync(p);
function exactText(bytes,label){
 const text=bytes.toString('utf8');
 assert(Buffer.from(text,'utf8').equals(bytes),label+' is not exact UTF-8');
 assert(!text.includes('\r')&&!text.includes('\0'),label+' requires HTML normalization');
 return text;
}
function classicScript(text){
 // Reject a generated delimiter rather than silently changing program bytes.
 // A script-data escape can also change parser state, so reject comment opener.
 assert(!/<\/script|<!--/i.test(text),'Unsafe script-data delimiter');
 const ast=ts.createSourceFile('inline.js',text,ts.ScriptTarget.ES2022,true,ts.ScriptKind.JS);
 assert(ast.parseDiagnostics.length===0,'Generated classic JavaScript failed parsing');
 const inspect=n=>{
  assert(!ts.isImportDeclaration(n)&&!ts.isExportDeclaration(n)&&!ts.isExportAssignment(n)&&!ts.isMetaProperty(n),'Generated module syntax is not offline-safe');
  if(ts.isCallExpression(n))assert(n.expression.kind!==ts.SyntaxKind.ImportKeyword,'Dynamic import forbidden');
  ts.forEachChild(n,inspect);
 };inspect(ast);
}
function safeStyle(text){
 assert(!/<\/style|@import\b/i.test(text),'Unsafe style delimiter or external stylesheet');
 for(const m of text.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi))assert(m[2].startsWith('data:'),'Unresolved CSS resource');
}
assert.deepEqual(process.argv.slice(2),['--candidate'],'Offline release prohibited; explicit --candidate is required');
mkdirSync(dir,{recursive:true});rmSync(output,{force:true});rmSync(report,{force:true});
const binding=JSON.parse(process.env.BL_CANDIDATE_BINDING??'null');
assert(binding&&[binding.engineBuildId,binding.artifactManifestSha256,binding.baselineManifestSha256].every(x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)),'Trusted candidate identity required');
const hosted=JSON.parse(read('evidence/wave8-browser/identity.json').toString('utf8'));
assert.equal(hosted.releaseAuthorized,false);assert.equal(hosted.learned,null);
for(const key of ['engineBuildId','artifactManifestSha256','baselineManifestSha256'])assert.equal(binding[key],hosted[key],'Hosted/offline binding differs: '+key);
assert.equal(sha(Buffer.from(binding.fixedArtifactText)),hosted.fixedDigest,'Fixed artifact digest mismatch');
assert.equal(sha(read('docs/ADOPTED_BASELINE.json')),binding.baselineManifestSha256,'Baseline digest mismatch');
await build({mode:'wave9-offline-candidate'});
const entries=readdirSync(intermediate).sort();
assert.deepEqual(entries,['balance-lab.css','balance-lab.js'],'Offline bundle must contain exactly one classic script and one stylesheet');
const js=read(join(intermediate,'balance-lab.js')),css=read(join(intermediate,'balance-lab.css'));
const script=exactText(js,'JS'),style=exactText(css,'CSS');classicScript(script);safeStyle(style);
const scriptHash=sha(js,'base64');
const csp="default-src 'none'; script-src 'sha256-"+scriptHash+"'; style-src 'unsafe-inline'; img-src data: blob:; worker-src blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
const html='<!doctype html>\n<html lang="en"><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="description" content="Private Balance Lab offline numerical simulation candidate."><title>Experiment | Balance Lab</title><style>'+style+'</style></head><body><div id="root"></div><noscript>Balance Lab requires JavaScript to run its local numerical simulation.</noscript><script>'+script+'</script></body></html>\n';
const bytes=Buffer.from(html,'utf8');assert(bytes.length<=4*1024*1024,'Offline 4 MiB cap exceeded');
assert.equal(html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>')),script);
assert.equal(html.slice(html.indexOf('<style>')+7,html.lastIndexOf('</style>')),style);
writeFileSync(output,bytes,{flag:'wx'});assert(read(output).equals(bytes));
const evidence={schemaId:'BL.OFFLINE.CANDIDATE.1',distribution:'OFFLINE',releaseAuthorized:false,learned:null,engineBuildId:binding.engineBuildId,artifactManifestSha256:binding.artifactManifestSha256,baselineManifestSha256:binding.baselineManifestSha256,fixedDigest:hosted.fixedDigest,html:{path:output,bytes:statSync(output).size,sha256:sha(bytes)},script:{bytes:js.length,sha256:sha(js),cspHash:'sha256-'+scriptHash},style:{bytes:css.length,sha256:sha(css)},browserQualification:'NOT_RUN'};
writeFileSync(report,JSON.stringify(evidence,null,2)+'\n');console.log(JSON.stringify(evidence));
