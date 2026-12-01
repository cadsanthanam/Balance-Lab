import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';

async function classical(page:Page){
 await page.getByLabel('Experiment',{exact:true}).selectOption('EXP-07');
 await expect(page.getByRole('button',{name:'Run experiment'})).toHaveAttribute('aria-disabled','false');
}
test('actual browser: default, routes, invalid exact entry and confirmation',async({page},info)=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/#unknown');await expect(page).toHaveURL(/#experiment$/);
 await expect(page.getByRole('heading',{name:'Experiment',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Run experiment'})).toHaveAttribute('aria-disabled','true');
 await expect(page.getByText('Static initial configuration — no simulation',{exact:true}).first()).toBeVisible();
 await page.getByLabel('Payload mass (kg)',{exact:true}).fill('1e');
 await page.getByRole('button',{name:'Run experiment'}).focus();await page.keyboard.press('Enter');
 await expect(page.getByLabel('Payload mass (kg)',{exact:true})).toBeFocused();
 await expect(page.getByLabel('Payload mass (kg)',{exact:true})).toHaveValue('1e');
 await page.getByLabel('Experiment',{exact:true}).selectOption('EXP-07');
 const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Cancel',exact:true})).toBeFocused();
 await page.keyboard.press('Escape');await expect(dialog).not.toBeVisible();
 await expect(page.getByLabel('Payload mass (kg)',{exact:true})).toHaveValue('1e');
 await page.getByRole('link',{name:'Theory',exact:true}).click();
 await expect(page).toHaveTitle('Theory | Balance Lab');await page.goBack();
 await expect(page.getByLabel('Payload mass (kg)',{exact:true})).toHaveValue('1e');
 await page.screenshot({path:info.outputPath('invalid-draft.png'),fullPage:true});
 expect(errors).toEqual([]);
});
test('actual worker run, replay, original evidence export and import review',async({page},info)=>{
 const external:string[]=[],errors:string[]=[];page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:4173')&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))external.push(r.url());});page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await classical(page);
 // One analytical lane, explicitly remove others before run. No fallback or model fixture.
 await page.getByRole('button',{name:'Remove lane 1 (confirm)',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Replace draft'}).click();
 await page.getByRole('button',{name:'Remove lane 1 (confirm)',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Replace draft'}).click();
 await page.getByLabel('Initial tilt (°)',{exact:true}).fill('0');await page.getByLabel('Disturbance torque (N·m)',{exact:true}).fill('0');
 await page.getByRole('button',{name:'Run experiment'}).click();
 await expect(page.getByRole('heading',{name:'Accepted trajectory · EXP-07'})).toBeVisible({timeout:120000});
 await expect(page.getByText('Completed 8 s',{exact:true}).first()).toBeVisible();
 await page.getByRole('button',{name:'Exact end',exact:true}).click();
 await expect(page.getByText('Cursor 8.000 s of 8.000 s')).toBeVisible();
 await page.getByRole('button',{name:'Read current values'}).click();await expect(page.getByText(/No current command or disturbance/)).toBeVisible();
 await page.screenshot({path:info.outputPath('accepted-experiment.png'),fullPage:true});
 await page.getByLabel('Payload mass (kg)',{exact:true}).fill('.321');
 await expect(page.getByText('Showing previous experiment. Edited settings have not been executed.')).toBeVisible();
 await page.getByRole('link',{name:'Analysis',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Detailed scientific metrics'})).toBeVisible();
 await page.getByRole('button',{name:'Export evidence ZIP',exact:true}).click();
 const link=page.getByRole('link',{name:'Download evidence ZIP'});await expect(link).toBeVisible({timeout:120000});
 const download=page.waitForEvent('download');await link.click();const file=await download;const saved=info.outputPath('roundtrip.zip');await file.saveAs(saved);
 await page.getByRole('button',{name:'Download requested — release file'}).click();
 await page.getByLabel('Import evidence ZIP (maximum 32 MiB)').setInputFiles(saved);
 await expect(page.getByRole('heading',{name:'Imported evidence review'})).toBeVisible({timeout:120000});
 await page.getByRole('button',{name:'Open imported evidence (confirm)'}).click();await page.getByRole('dialog').getByRole('button',{name:'Open evidence'}).click();
 await expect(page.getByText(/Imported evidence — integrity and schema checked/)).toBeVisible();
 await page.screenshot({path:info.outputPath('imported-analysis.png'),fullPage:true});
 expect(external).toEqual([]);expect(errors).toEqual([]);
});

test('Wave 8F: explicit classical continuation preserves exact draft and route focus',async({page},info)=>{
 await page.goto('/');await expect(page.locator('.bl-lanes figure')).toHaveCount(4);
 const mass=page.getByLabel('Payload mass (kg)',{exact:true});await mass.fill('.553');
 await expect(page.getByText('Slider approximates exact entry').first()).toBeVisible();
 await expect(mass).toHaveValue('.553');
 await page.getByRole('button',{name:'Continue with classical controllers (confirm)'}).click();
 await page.getByRole('dialog').getByRole('button',{name:'Replace draft'}).click();
 await expect(mass).toHaveValue('.553');await expect(page.locator('.bl-lanes figure')).toHaveCount(3);
 await expect(page.getByRole('button',{name:'Run experiment'})).toHaveAttribute('aria-disabled','false');
 for(const route of ['#controller','#theory','#analysis','#experiment']){await page.locator('nav a[href="'+route+'"]').click();await expect(page.locator('h1')).toBeFocused();await page.screenshot({path:info.outputPath('wave8f-'+route.slice(1)+'.png'),fullPage:true});}
});
