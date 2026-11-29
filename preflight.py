"""G0 dependency-only diagnostic, never an adoption or production qualification."""
import base64, email, hashlib, json, os, platform, re, shutil, subprocess, sys, tempfile, urllib.request, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BASELINE = '79363d70813cd133ec0ef778ee6fcd95718b440e2a7d63efbc2ba51ecf7ebeb1'
E = ROOT/'evidence'

def require(ok, message):
    if not ok: raise ValueError(message)

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def save(name, value):
    (E/name).write_text(json.dumps(value,indent=2,sort_keys=True,allow_nan=False)+'\n')

def command(label, args, cwd, expect=True, timeout=300):
    print(label, flush=True)
    p=subprocess.run(args,cwd=cwd,capture_output=True,text=True,timeout=timeout)
    (E/(label+'.stdout')).write_text(p.stdout)
    (E/(label+'.stderr')).write_text(p.stderr)
    save(label+'.exit.json',{'exitCode':p.returncode,'args':list(map(str,args))})
    if expect: require(p.returncode==0,f'{label}: exit {p.returncode}')
    return p

def normal(name): return re.sub(r'[-_.]+','-',name).lower()

def wheel_info(path):
    with zipfile.ZipFile(path) as z:
        names=[n for n in z.namelist() if n.endswith('.dist-info/METADATA')]
        require(len(names)==1,'missing/duplicate wheel metadata')
        m=email.message_from_bytes(z.read(names[0]))
    name=normal(m['Name']); version=m['Version']
    require(re.fullmatch(r'[a-z0-9][a-z0-9-]*',name) and re.fullmatch(r'[A-Za-z0-9.!+_-]+',version),'invalid name/version')
    return {'name':name,'version':version,'sha256':sha(path),'file':path.name,'licenseExpression':m.get('License-Expression'),'license':m.get('License'),'classifiers':[x for x in m.get_all('Classifier',[]) if x.startswith('License ::')],'requiresDist':m.get_all('Requires-Dist',[])}

def verify_npm_lock(manifest, lock):
    require(lock.get('lockfileVersion')==3,'expected npm lock v3')
    packages=lock['packages']; root=packages['']
    for field in ('dependencies','devDependencies'):
        require(root.get(field)==manifest[field],f'direct {field} changed')
        for name,version in manifest[field].items(): require(packages['node_modules/'+name]['version']==version,'direct version mismatch '+name)
    for path,p in packages.items():
        if not path: continue
        require(path.startswith('node_modules/') and not p.get('link'),'non-registry/link dependency')
        require(isinstance(p.get('resolved'),str) and p['resolved'].startswith('https://registry.npmjs.org/'),'unexpected resolved registry')
        integrity=p.get('integrity',''); require(isinstance(integrity,str) and integrity.startswith('sha512-'),'missing/unsupported integrity '+path)
        require(len(base64.b64decode(integrity[7:],validate=True))==64,'wrong SHA-512 digest length '+path)
    return [{'path':k,'version':v.get('version'),'integrity':v.get('integrity'),'license':v.get('license'),'hasInstallScript':v.get('hasInstallScript',False),'optional':v.get('optional',False),'peerDependencies':v.get('peerDependencies',{}),'engines':v.get('engines',{})} for k,v in sorted(packages.items()) if k]

def osv_results(rows):
    queries=[{'package':{'name':r['name'],'ecosystem':'PyPI'},'version':r['version']} for r in rows]
    req=urllib.request.Request('https://api.osv.dev/v1/querybatch',data=json.dumps({'queries':queries}).encode(),headers={'Content-Type':'application/json'},method='POST')
    with urllib.request.urlopen(req,timeout=60) as response: data=json.load(response)
    results=data.get('results'); require(isinstance(results,list) and len(results)==len(rows),'OSV missing results')
    require(all(isinstance(r,dict) and set(r)<= {'vulns'} and isinstance(r.get('vulns',[]),list) and all(isinstance(v,dict) and isinstance(v.get('id'),str) for v in r.get('vulns',[])) for r in results),'OSV malformed response')
    return [{'name':row['name'],'version':row['version'],'vulns':result.get('vulns',[])} for row,result in zip(rows,results,strict=True)]

def self_test():
    m={'dependencies':{'demo':'1.0.0'},'devDependencies':{}}
    p={'version':'1.0.0','resolved':'https://registry.npmjs.org/demo/-/demo-1.0.0.tgz','integrity':'sha512-'+base64.b64encode(bytes(64)).decode()}
    lock={'lockfileVersion':3,'packages':{'':m,'node_modules/demo':p}}
    require(len(verify_npm_lock(m,lock))==1,'positive lock fixture')
    import copy
    for key,val in [('version','1.0.1'),('resolved','http://evil.invalid/pkg'),('integrity','sha1-AAAA'),('link',True)]:
        wrong=copy.deepcopy(lock); wrong['packages']['node_modules/demo'][key]=val
        try: verify_npm_lock(m,wrong)
        except ValueError: pass
        else: raise AssertionError(key)
    with tempfile.TemporaryDirectory() as tmp:
        w=Path(tmp)/'demo-1.0-py3-none-any.whl'
        with zipfile.ZipFile(w,'w') as z: z.writestr('demo-1.0.dist-info/METADATA','Name: Demo\nVersion: 1.0\nLicense-Expression: MIT\n\n')
        require(wheel_info(w)['sha256']==sha(w) and wheel_info(w)['name']=='demo','wheel metadata')
    print('6 structural self-test fixtures passed')

def main():
    if '--self-test' in sys.argv: self_test(); return 0
    E.mkdir(exist_ok=False)
    summary={'scope':'dependency-only, no adoption','baselineSha256':BASELINE,'runner':{'os':platform.platform(),'machine':platform.machine(),'python':platform.python_version(),'githubRunId':os.environ.get('GITHUB_RUN_ID'),'githubCommit':os.environ.get('GITHUB_SHA')},'checks':{},'manualReviewRequired':['supported/security-patched runtime versions','actual action and transitive licenses/security/SBOM review','all dependency audit findings and proposed pin revisions','remaining G0-c/d/e and owner adoption']}
    def stage(name, action):
        try: action(); summary['checks'][name]={'status':'PASS'}; return True
        except Exception as e: summary['checks'][name]={'status':'FAIL','detail':str(e)}; return False
    def blocked(name,reason): summary['checks'][name]={'status':'BLOCKED','detail':reason}
    try:
        self_test()
        with tempfile.TemporaryDirectory(prefix='bl-g0-') as tmp:
            work=Path(tmp); js=work/'js'; js.mkdir(); py=work/'py'; py.mkdir(); wheels=py/'wheels'; wheels.mkdir()
            for n in ('package.json','offline-probe.mjs'): shutil.copy2(ROOT/n,js/n)
            shutil.copy2(ROOT/'requirements.in',py/'requirements.in')
            shutil.copy2(ROOT/'package.json',E/'candidate-package.json'); shutil.copy2(ROOT/'requirements.in',E/'candidate-requirements.in')
            shutil.copy2(ROOT/'.github/workflows/g0-preflight.yml',E/'workflow.yml')
            def versions():
                node=command('node-version',['node','--version'],js).stdout.strip()
                npm=command('npm-version',['npm','--version'],js).stdout.strip()
                require((node,npm,platform.python_version())==('v22.23.5','10.9.9','3.13.18'),'exact runtime mismatch; review candidate before revision')
                require(sys.platform=='linux' and platform.machine()=='x86_64','wrong lock platform')
                command('pip-version',[sys.executable,'-m','pip','--version'],py)
            env_ok=stage('exactCandidateRuntime',versions)
            def npm_resolve():
                command('npm-resolve',['npm','install','--package-lock-only','--ignore-scripts','--strict-peer-deps','--engine-strict','--no-audit','--no-fund','--registry=https://registry.npmjs.org'],js)
                shutil.copy2(js/'package-lock.json',E/'package-lock.json')
                save('npm-inventory.json',verify_npm_lock(json.loads((js/'package.json').read_text()),json.loads((js/'package-lock.json').read_text())))
            def npm_audit():
                p=command('npm-audit',['npm','audit','--json','--audit-level=low','--registry=https://registry.npmjs.org'],js,False)
                report=json.loads(p.stdout); require(p.returncode==0 and isinstance(report.get('metadata',{}).get('vulnerabilities',{}).get('total'),int) and report['metadata']['vulnerabilities']['total']==0,'npm audit unresolved or reports vulnerabilities; do not execute candidate packages')
            def npm_install():
                lock_hash=sha(js/'package-lock.json')
                for i in range(2):
                    command(f'npm-ci-{i+1}',['npm','ci','--ignore-scripts','--strict-peer-deps','--engine-strict','--no-audit','--no-fund','--registry=https://registry.npmjs.org'],js)
                    require(sha(js/'package-lock.json')==lock_hash,'lock changed')
                    tree=command(f'npm-tree-{i+1}',['npm','ls','--all','--json'],js).stdout
                    if i==0: first_tree=json.loads(tree)
                    else: require(json.loads(tree)==first_tree,'npm clean install tree differs')
                    command(f'npm-sbom-{i+1}',['npm','sbom','--sbom-format=cyclonedx'],js)
                    if i==0: shutil.rmtree(js/'node_modules')
                licenses=[]; scripts=[]
                for item in json.loads((E/'npm-inventory.json').read_text()):
                    f=js/item['path']/'package.json'
                    if not f.exists(): require(item['optional'],'missing required package'); continue
                    p=json.loads(f.read_text()); licenses.append({'path':item['path'],'name':p['name'],'version':p['version'],'license':p.get('license'),'licenses':p.get('licenses')})
                    if p.get('scripts'): scripts.append({'path':item['path'],'scripts':p['scripts']})
                save('npm-installed-licenses.json',licenses); save('npm-lifecycle-inventory.json',scripts)
            def npm_framework_smoke():
                # Diagnostic fixtures only, not production application or acceptance tests.
                positive=js/'g0-api.test.ts'; negative=js/'g0-failure.test.ts'
                positive.write_text("""import { describe, expect, test } from 'vitest'
import fc from 'fast-check'
import { z } from 'zod'
describe('G0 installed API compatibility', () => {
  test('strict schema and deterministic property', () => {
    const schema = z.strictObject({ n: z.number().int() })
    expect(schema.safeParse({ n: 7 }).success).toBe(true)
    expect(schema.safeParse({ n: 7, extra: true }).success).toBe(false)
    fc.assert(fc.property(fc.integer(), x => schema.parse({n:x}).n === x), { seed: 20261129, numRuns: 32 })
  })
})
""")
                negative.write_text("""import { expect, test } from 'vitest'
test('G0 deliberate failure sentinel', () => { expect(1).toBe(2) })
""")
                command('ts-api-typecheck',['node','node_modules/typescript/bin/tsc','--noEmit','--strict','--noUncheckedIndexedAccess','--exactOptionalPropertyTypes','--target','ES2022','--module','NodeNext','--moduleResolution','NodeNext',positive.name,negative.name],js)
                cli=['node','node_modules/vitest/vitest.mjs','run','--reporter=verbose']
                command('vitest-api-pass',cli+[positive.name],js,timeout=120)
                failed=command('vitest-api-intentional-fail',cli+[negative.name],js,False,timeout=120)
                require(failed.returncode==1 and 'G0 deliberate failure sentinel' in failed.stdout+failed.stderr,'Vitest negative fixture did not report intended test failure')
                command('eslint-version',['node','node_modules/eslint/bin/eslint.js','--version'],js)
                texts=[]
                for item in json.loads((E/'npm-installed-licenses.json').read_text()):
                    folder=js/item['path']; files=[]
                    for f in sorted(folder.iterdir()):
                        if f.is_file() and not f.is_symlink() and re.fullmatch(r'(licen[cs]e|copying|notice)([._-].*)?',f.name,re.I):
                            require(f.stat().st_size<=2*1024*1024,'license file unexpectedly large')
                            raw=f.read_bytes()
                            files.append({'name':f.name,'sha256':hashlib.sha256(raw).hexdigest(),'text':raw.decode('utf-8',errors='replace')})
                    texts.append({'path':item['path'],'license':item['license'],'files':files})
                save('npm-license-texts.json',texts)
                # Pre-adoption ZIP capability only; no production evidence decoder.
                probe=js/'g0-zip-capability.mjs'
                probe.write_text("""import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { zipSync, Zip, ZipDeflate, ZipPassThrough, strToU8 } from 'fflate';
const members={'README.txt':strToU8('fixture only'), 'summary.csv':strToU8('lane_id\\\\r\\\\nlane-1\\\\r\\\\n'), 'lanes/lane-1/header.json':strToU8('{}')};
const inspect=(raw,kind)=>{
  const b=Buffer.from(raw), end=b.length-22;
  assert.equal(b.readUInt32LE(end),0x06054b50); assert.equal(b.readUInt16LE(end+4),0); assert.equal(b.readUInt16LE(end+6),0); assert.equal(b.readUInt16LE(end+20),0);
  const count=b.readUInt16LE(end+10), central=b.readUInt32LE(end+16); assert.equal(count,Object.keys(members).length);assert.equal(b.readUInt16LE(end+8),count);assert.equal(central+b.readUInt32LE(end+12),end);
  const records=[]; let p=central;
  for(let i=0;i<count;i++){
    assert.equal(b.readUInt32LE(p),0x02014b50);
    const flags=b.readUInt16LE(p+8),method=b.readUInt16LE(p+10),crc=b.readUInt32LE(p+16),compressed=b.readUInt32LE(p+20),size=b.readUInt32LE(p+24),nameLength=b.readUInt16LE(p+28),extra=b.readUInt16LE(p+30),comment=b.readUInt16LE(p+32),loc=b.readUInt32LE(p+42),name=b.subarray(p+46,p+46+nameLength).toString('ascii');
    assert.equal(extra,0);assert.equal(comment,0);assert.equal(b.readUInt16LE(p+34),0);assert.ok(name in members);assert.ok(method===0||method===8);assert.ok((flags&~0x80e)===0);
    assert.equal(b.readUInt32LE(loc),0x04034b50);assert.equal(b.readUInt16LE(loc+6),flags);assert.equal(b.readUInt16LE(loc+8),method);assert.equal(b.readUInt16LE(loc+26),nameLength);assert.equal(b.readUInt16LE(loc+28),0);
    assert.equal(b.subarray(loc+30,loc+30+nameLength).toString('ascii'),name);
    const start=loc+30+nameLength, stop=start+compressed, local=[b.readUInt32LE(loc+14),b.readUInt32LE(loc+18),b.readUInt32LE(loc+22)], hasDescriptor=Boolean(flags&8);
    const bytes=method===0?b.subarray(start,stop):inflateRawSync(b.subarray(start,stop));
    assert.deepEqual(bytes,Buffer.from(members[name]));assert.equal(bytes.length,size);
    let descriptor=null;
    if(hasDescriptor){
      descriptor=[b.readUInt32LE(stop),b.readUInt32LE(stop+4),b.readUInt32LE(stop+8),b.readUInt32LE(stop+12)];
      assert.deepEqual(descriptor,[0x08074b50,crc,compressed,size]);assert.deepEqual(local,[0,0,0]);
    }else assert.deepEqual(local,[crc,compressed,size]);
    records.push({name,flags,method,local,descriptor,offset:loc,end:stop+(hasDescriptor?16:0)});
    p+=46+nameLength;
  }
  assert.equal(p,end);let cursor=0; for(const r of records.sort((a,b)=>a.offset-b.offset)){assert.equal(r.offset,cursor);cursor=r.end;}assert.equal(cursor,central);
  return {kind,bytes:b.length,records};
};
const mtime=new Date(2000,0,1,0,0,0);
const sync=inspect(zipSync(members,{level:6,mtime}),'zipSync-deflate');
const store=inspect(zipSync(members,{level:0,mtime}),'zipSync-store');
const streaming=await new Promise((resolve,reject)=>{const chunks=[]; const zip=new Zip((err,data,final)=>{if(err)reject(err);else{chunks.push(Buffer.from(data));if(final)resolve(Buffer.concat(chunks));}});for(const [i,[name,data]] of Object.entries(members).entries()){const file=i===0?new ZipPassThrough(name):new ZipDeflate(name,{level:6});file.mtime=mtime;zip.add(file);file.push(data,true);}zip.end();});
console.log(JSON.stringify({scope:'synthetic exact fflate encoder formats; no production archive or memory qualification',profiles:[sync,store,inspect(streaming,'streaming-mixed')]}));
""")
                p=command('fflate-zip-capability',['node',probe.name],js,timeout=60)
                result=json.loads(p.stdout); require(len(result['profiles'])==3,'ZIP capability profile count');save('fflate-zip-capability.json',result)

            def npm_offline():
                # Only after registry audit success. Explicit reviewed CLI, not package lifecycle scripts.
                command('playwright-browser',['node','node_modules/@playwright/test/cli.js','install','chromium'],js,timeout=600)
                # Fixture writes evidence relative to cwd; copy only successful result.
                (js/'evidence').mkdir()
                command('vite-offline',['node','offline-probe.mjs'],js,timeout=120)
                shutil.copy2(js/'evidence/offline-probe.json',E/'offline-probe.json')
            if env_ok:
                if stage('npmResolution',npm_resolve):
                    if stage('npmSecurityAudit',npm_audit):
                        if stage('npmCleanInstall',npm_install):
                            stage('npmFrameworkCompatibility',npm_framework_smoke)
                            stage('offlineViteCapability',npm_offline)
                        else:
                            blocked('npmFrameworkCompatibility','clean install failed'); blocked('offlineViteCapability','clean install failed')
                    else:
                        blocked('npmCleanInstall','security audit did not pass'); blocked('offlineViteCapability','security audit did not pass')
                else:
                    for n in ('npmSecurityAudit','npmCleanInstall','offlineViteCapability'): blocked(n,'resolution failed')
            else:
                for n in ('npmResolution','npmSecurityAudit','npmCleanInstall','offlineViteCapability'): blocked(n,'runtime mismatch')
            if 'npmFrameworkCompatibility' not in summary['checks']:
                blocked('npmFrameworkCompatibility','runtime, resolution or security prerequisite failed')
            def python_resolve():
                command('pip-download',[sys.executable,'-m','pip','download','--only-binary=:all:','--index-url=https://pypi.org/simple','--dest',str(wheels),'-r','requirements.in'],py,timeout=600)
                rows=sorted([wheel_info(w) for w in wheels.glob('*.whl')],key=lambda r:r['name'])
                require(rows and len({r['name'] for r in rows})==len(rows),'empty/duplicate wheel inventory')
                direct=dict(x.split('==') for x in (py/'requirements.in').read_text().splitlines() if x.strip()); resolved={r['name']:r['version'] for r in rows}
                require(all(resolved.get(normal(k))==v for k,v in direct.items()),'direct Python mismatch')
                save('python-wheel-inventory.json',rows)
                licenses=[]
                for wheel in sorted(wheels.glob('*.whl')):
                    files=[]
                    with zipfile.ZipFile(wheel) as z:
                        for info in z.infolist():
                            name=info.filename
                            if not info.is_dir() and '.dist-info/' in name and ('/licenses/' in name.lower() or re.search(r'/(licen[cs]e|copying|notice)([._-][^/]*)?$',name,re.I)):
                                require(info.file_size<=2*1024*1024,'wheel license file unexpectedly large')
                                raw=z.read(info)
                                files.append({'name':name,'sha256':hashlib.sha256(raw).hexdigest(),'text':raw.decode('utf-8',errors='replace')})
                    licenses.append({'wheel':wheel.name,'files':files})
                save('python-license-texts.json',licenses)
                (E/'requirements-linux-x86_64-py313.lock').write_text(''.join(f"{r['name']}=={r['version']} --hash=sha256:{r['sha256']}\n" for r in rows))
            def python_audit():
                rows=json.loads((E/'python-wheel-inventory.json').read_text()); audit=osv_results(rows); save('python-osv-audit.json',audit)
                require(not any(r['vulns'] for r in audit),'Python vulnerabilities reported; do not install')
            def python_install():
                lock=E/'requirements-linux-x86_64-py313.lock'; expected=sha(lock)
                (py/'test_g0_api.py').write_text("import numpy as np\nimport pytest\n\n@pytest.mark.parametrize('n',[1,2,3])\ndef test_g0_api(n):\n    assert np.eye(n).shape == (n,n)\n")
                (py/'test_g0_failure.py').write_text("def test_g0_deliberate_failure_sentinel():\n    assert 1 == 2\n")
                for i in range(2):
                    v=py/f'venv{i+1}'; command(f'python-venv-{i+1}',[sys.executable,'-m','venv',str(v)],py); exe=str(v/'bin/python')
                    command(f'python-install-{i+1}',[exe,'-m','pip','install','--no-index','--only-binary=:all:','--find-links',str(wheels),'--require-hashes','-r',str(lock)],py)
                    command(f'python-check-{i+1}',[exe,'-m','pip','check'],py)
                    inventory=json.loads(command(f'python-inventory-{i+1}',[exe,'-m','pip','inspect','--local'],py).stdout)
                    found={normal(r['metadata']['name']):r['metadata']['version'] for r in inventory['installed']}
                    expected_versions={r['name']:r['version'] for r in json.loads((E/'python-wheel-inventory.json').read_text())}
                    require({k:v for k,v in found.items() if k!='pip'}==expected_versions,'Python installed distribution inventory mismatch')
                    command(f'python-smoke-{i+1}',[exe,'-c','import numpy, scipy, sympy, sklearn, pytest, threadpoolctl; from scipy.linalg import expm; import numpy as n; assert n.allclose(expm(n.zeros((2,2))),n.eye(2)); numpy.show_config(); print(threadpoolctl.threadpool_info())'],py)
                    command(f'python-pip-version-{i+1}',[exe,'-m','pip','--version'],py)
                    command(f'pytest-api-pass-{i+1}',[exe,'-m','pytest','-q','-p','no:cacheprovider','test_g0_api.py'],py)
                    bad=command(f'pytest-api-intentional-fail-{i+1}',[exe,'-m','pytest','-q','-p','no:cacheprovider','test_g0_failure.py'],py,False)
                    require(bad.returncode==1 and 'test_g0_deliberate_failure_sentinel' in bad.stdout+bad.stderr,'pytest negative fixture did not report intended test failure')
                    require(sha(lock)==expected,'Python lock changed'); shutil.rmtree(v)
            if env_ok:
                if stage('pythonResolution',python_resolve):
                    if stage('pythonSecurityAudit',python_audit): stage('pythonCleanInstall',python_install)
                    else: blocked('pythonCleanInstall','security audit did not pass')
                else:
                    for n in ('pythonSecurityAudit','pythonCleanInstall'): blocked(n,'resolution failed')
            else:
                for n in ('pythonResolution','pythonSecurityAudit','pythonCleanInstall'): blocked(n,'runtime mismatch')
    except Exception as e: summary['checks']['runner']={'status':'FAIL','detail':str(e)}
    ok=bool(summary['checks']) and all(v['status']=='PASS' for v in summary['checks'].values())
    summary['status']='REVIEW_REQUIRED' if ok else 'NOT_QUALIFIED'
    summary['g0Closed']=False
    summary['evidenceFiles']={p.name:sha(p) for p in sorted(E.iterdir()) if p.is_file()}
    save('summary.json',summary); print(json.dumps(summary['checks'],indent=2)); return 0 if ok else 1

if __name__=='__main__': sys.exit(main())
