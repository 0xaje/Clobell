import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const root=process.env.CLOBELL_PREVIEW_URL??'http://127.0.0.1:3000';
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try {
  for(const [name,width,height] of [['desktop',1440,900],['mobile',390,844]]){
    const page=await browser.newPage();
    await page.setViewport({width,height});
    const landing=await page.goto(root,{waitUntil:'domcontentloaded'});
    assert.equal(landing.status(),200);
    const link=await page.waitForSelector('a[href="/borrowing-preview"]',{visible:true});
    assert.equal(await link.evaluate(el=>el.textContent),'Try Clobell');
    await link.focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('.preview-cases',{visible:true});
    const screen=await page.evaluate(()=>({text:document.body.innerText,overflow:document.documentElement.scrollWidth>innerWidth}));
    for(const phrase of ['Historical snapshot','13.383937 USDC','9.5 USDC','3.883937 USDC','25.78%','LiquidityCapExceeded']) assert(screen.text.includes(phrase),phrase);
    assert(!screen.overflow,'horizontal page overflow');
    await page.screenshot({path:`evidence/screenshots/borrowing-preview-${name}.png`,fullPage:true});
    await page.close();
    console.log(name+' keyboard CTA, exact values, EVM rejection, and no horizontal overflow passed.');
  }
} finally {await browser.close();}
