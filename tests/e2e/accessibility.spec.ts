import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
test('keyboard navigation, semantic labels and default dialog cancel',async({page},info)=>{
 await page.goto('/');
 await page.keyboard.press('Tab');await expect(page.getByRole('link',{name:'Skip to main content'})).toBeFocused();
 await page.keyboard.press('Enter');await expect(page.locator('main')).toBeFocused();
 await page.getByLabel('Payload mass (kg)',{exact:true}).fill('bad');
 await page.getByRole('button',{name:'Run experiment'}).focus();await page.keyboard.press('Enter');
 await expect(page.getByLabel('Payload mass (kg)',{exact:true})).toBeFocused();
 await page.getByLabel('Experiment',{exact:true}).selectOption('EXP-01');
 await expect(page.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true})).toBeFocused();
 await page.keyboard.press('Enter');await expect(page.getByRole('dialog')).not.toBeVisible();
 await expect(page.getByLabel('Payload mass (kg)',{exact:true})).toHaveValue('bad');
 // The frozen axe dependency resolves a newer transitive Playwright declaration.
 // Bridge only the constructor type; actual compatibility is exercised in browser CI.
 const a=await new AxeBuilder({page:page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page']}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
 await info.attach('axe-experiment',{body:JSON.stringify(a,null,2),contentType:'application/json'});
 expect(a.violations).toEqual([]);
});
for(const width of [320,360,390,768,1024,1199,1200,1440,1920]){
 test('viewport '+width+' reflow and navigation',async({page},info)=>{
  await page.setViewportSize({width,height:width===320?568:width===360?800:width===390?844:900});await page.goto('/');
  for(const route of ['#experiment','#controller','#analysis','#theory']){
   await page.locator('nav[aria-label="Main navigation"] a[href="'+route+'"]').click();await expect(page.locator('nav[aria-label="Main navigation"] a[href="'+route+'"]')).toHaveAttribute('aria-current','page');
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
  }
  await page.locator('nav a[href="#experiment"]').click();
  await page.screenshot({path:info.outputPath('experiment-'+width+'.png'),fullPage:true});
  if(width===320||width===360||width===390){
   await page.evaluate(()=>window.scrollTo(0,0));
   const run=await page.getByRole('button',{name:'Run experiment',exact:true}).boundingBox();
   expect(run).not.toBeNull();expect(run!.y+run!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
   await page.screenshot({path:info.outputPath('first-viewport-'+width+'.png')});
  }
  if(width===1440){await page.evaluate(()=>window.scrollTo(0,0));const cards=page.locator('.bl-initial-lanes figure');await expect(cards).toHaveCount(4);for(const card of await cards.all()){const bounds=await card.boundingBox();expect(bounds).not.toBeNull();expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(900);}await page.screenshot({path:info.outputPath('first-viewport-1440.png')});}
 });
}

test('Wave 8F: automated accessibility on all four route entry states',async({page},info)=>{
 await page.goto('/');
 for(const route of ['#experiment','#controller','#analysis','#theory']){
  await page.locator('nav[aria-label="Main navigation"] a[href="'+route+'"]').click();
  const a=await new AxeBuilder({page:page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page']}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
  await info.attach('axe-'+route.slice(1),{body:JSON.stringify(a,null,2),contentType:'application/json'});expect(a.violations).toEqual([]);
 }
});
