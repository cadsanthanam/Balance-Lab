/** F137: actual local file, same build, no network, real worker and evidence. */
import {test,expect} from '@playwright/test';
import type {Page,TestInfo} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {unzipSync} from 'fflate';
import {createHash} from 'node:crypto';
const file=resolve('evidence/wave9-offline/balance-lab-offline.html');
const url=pathToFileURL(file).href;
type Manifest={engineBuildId:string;artifactManifestSha256:string;requestHash:string;reproductionHash:string;comparisonStatus:string;analysisStatus:string};
async function oneClassical(page:Page){
 await expect(page.getByRole('button',{name:'Run experiment'})).toHaveAttribute('aria-disabled','true');
 await page.getByLabel('Experiment',{exact:true}).selectOption('EXP-07');
 for(let i=0;i<2;i++){await page.getByRole('button',{name:'Remove lane 1 (confirm)',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Replace draft'}).click();}
 await page.getByLabel('Initial tilt (°)',{exact:true}).fill('0');await page.getByLabel('Disturbance torque (N·m)',{exact:true}).fill('0');
 await page.getByRole('button',{name:'Run experiment'}).click();
 await expect(page.getByRole('heading',{name:'Accepted trajectory · EXP-07'})).toBeVisible({timeout:120000});
 await expect(page.getByText('Completed 8 s',{exact:true}).first()).toBeVisible();
 await page.getByRole('button',{name:'Exact end',exact:true}).click();
 await expect(page.getByText('Cursor 8.000 s of 8.000 s')).toBeVisible();
}
async function exportResult(page:Page,info:TestInfo,name:string){
 await page.getByRole('link',{name:'Analysis',exact:true}).click();
 await page.getByRole('button',{name:'Export evidence ZIP',exact:true}).click();
 const link=page.getByRole('link',{name:'Download evidence ZIP'});await expect(link).toBeVisible({timeout:120000});
 const pending=page.waitForEvent('download');await link.click();const d=await pending,path=info.outputPath(name+'.zip');await d.saveAs(path);
 await page.getByRole('button',{name:'Download requested — release file'}).click();
 const member=unzipSync(readFileSync(path))['manifest.json'];expect(member).toBeDefined();
 return {path,manifest:JSON.parse(new TextDecoder().decode(member!)) as Manifest};
}
test('ARC-T18 candidate: direct file, offline worker, exact hosted parity and evidence import',async({browser,page},info)=>{
 const packaging=JSON.parse(readFileSync('evidence/wave9-offline/packaging.json','utf8'));
 const bytes=readFileSync(file);expect(bytes.length).toBeLessThanOrEqual(4*1024*1024);expect(createHash('sha256').update(bytes).digest('hex')).toBe(packaging.html.sha256);
 await page.goto('/');await oneClassical(page);const hosted=await exportResult(page,info,'hosted');
 const context=await browser.newContext({offline:true,acceptDownloads:true});
 const external:string[]=[],errors:string[]=[];
 context.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))external.push(r.url());});
 await context.route(/^https?:\/\//,r=>r.abort());
 // Force the portable digest branch without changing worker or numerical configuration.
 await context.addInitScript(()=>{if(globalThis.crypto)Object.defineProperty(globalThis.crypto,'subtle',{value:undefined,configurable:true});});
 const local=await context.newPage();local.on('pageerror',e=>errors.push(e.message));
 try{
  await local.goto(url);await expect(local).toHaveURL(/^file:/);await oneClassical(local);
  const offline=await exportResult(local,info,'offline');
  for(const key of ['engineBuildId','artifactManifestSha256','requestHash','reproductionHash','comparisonStatus','analysisStatus'] as const)expect(offline.manifest[key],key).toBe(hosted.manifest[key]);
  expect(offline.manifest.engineBuildId).toBe(packaging.engineBuildId);expect(offline.manifest.reproductionHash).toMatch(/^[a-f0-9]{64}$/);
  await local.getByLabel('Import evidence ZIP (maximum 32 MiB)').setInputFiles(hosted.path);
  await expect(local.getByRole('heading',{name:'Imported evidence review'})).toBeVisible({timeout:120000});
  await local.getByRole('button',{name:'Open imported evidence (confirm)'}).click();await local.getByRole('dialog').getByRole('button',{name:'Open evidence'}).click();
  await expect(local.getByText(/Imported evidence — integrity and schema checked/)).toBeVisible();
  await local.screenshot({path:info.outputPath('offline-analysis.png'),fullPage:true});
  expect(external).toEqual([]);expect(errors).toEqual([]);
 }finally{await context.close();}
});
