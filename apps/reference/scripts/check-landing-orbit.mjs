import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base=process.env.CLOBELL_PREVIEW_URL??'http://127.0.0.1:3001';
const out=process.env.CLOBELL_SCREENSHOT_DIR??'../../evidence/screenshots';
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try {
  for(const [name,width,height] of [['desktop',1440,900],['mobile',390,844]]){
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.setViewport({width,height});
    assert.equal((await page.goto(base,{waitUntil:'domcontentloaded'})).status(),200);
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'no-preference'}]);
    await page.waitForSelector('.orbit[data-ready=true] .orbit-node a');
    const first=await page.$eval('.orbit-node',node=>getComputedStyle(node).transform);
    await page.waitForFunction(initial=>getComputedStyle(document.querySelector('.orbit-node')).transform!==initial,{timeout:5000},first);
    assert.equal(await page.$$('.orbit-node a').then(items=>items.length),10);
    assert.equal(await page.$$('.catalog-links a').then(items=>items.length),10);
    await page.locator('.orbit-pause').click();
    await page.waitForFunction(()=>document.querySelector('.orbit')?.getAttribute('data-paused')==='true');
    assert.equal(await page.$eval('.orbit-node',node=>getComputedStyle(node).animationPlayState),'paused');
    await page.screenshot({path:`${out}/landing-orbit-${name}.png`,fullPage:true});
    assert(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)),'no horizontal overflow');
    const stock=await page.waitForSelector('.orbit-node a[href="/stocks/AAPLc"]');
    const hit=await stock.evaluate(link=>{const box=link.getBoundingClientRect();const x=box.x+box.width/2,y=box.y+box.height/2;const hit=document.elementFromPoint(x,y);return {x,y,width:innerWidth,height:innerHeight,hit:hit?.outerHTML?.slice(0,200),pointer:getComputedStyle(link).pointerEvents,href:hit?.closest("a")?.getAttribute("href")};});
    assert.equal(hit.href,'/stocks/AAPLc',JSON.stringify(hit));
    await page.mouse.click(hit.x,hit.y);
    await page.waitForFunction(()=>location.pathname==='/stocks/AAPLc' && document.querySelector("main h1")?.textContent==='AAPLc',{timeout:12000});
    assert.match(await page.$eval('main',node=>node.innerText),/does not calculate borrowing limits/);
    await page.goto(base,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.orbit[data-ready=true]');
    await page.locator('.landing-primary').click();
    await page.waitForSelector('#request-12000000');
    const preview=await page.$eval('main',node=>node.innerText);
    for(const phrase of ['13.383937','9.5 USDC','3.883937','Historical snapshot','LiquidityCapExceeded','authorized offchain publisher'])assert(preview.includes(phrase),phrase);
    await page.goto(base,{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.orbit[data-ready=true]');
    await page.locator('.prompt-choice a[href$="12000000"]').click();
    await page.waitForFunction(()=>location.hash==='#request-12000000');
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(base,{waitUntil:'domcontentloaded'});
    assert.equal(await page.$eval('.orbit-node',node=>getComputedStyle(node).animationName),'none');
    await page.waitForFunction(()=>[...document.querySelectorAll('.orbit-node img')].every(img=>img.complete));
    const logos=await page.$$eval('.orbit-node img',nodes=>nodes.filter(node=>node.complete&&node.naturalWidth>0).length);
    assert.equal(logos,10);
    assert.deepEqual(errors,[]);
    console.log(`${name}: catalog, pause, detail click, historical demo, reduced motion, layout passed. Loaded logos: ${logos}.`);
    await page.close();
  }
} finally{await browser.close();}




