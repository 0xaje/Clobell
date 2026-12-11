import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const root=process.env.CLOBELL_PREVIEW_URL??'http://127.0.0.1:3000';
const evidenceResponse=await fetch(new URL('/api/sepolia-evidence',root));
assert.equal(evidenceResponse.status,200);
const {firstPolicy,demo,policyDeployment}=await evidenceResponse.json();
const receiptHashes=[
  ...policyDeployment.transactions.filter(({label})=>['registry-deployment','consumer-deployment'].includes(label)).map(({hash})=>hash),
  firstPolicy.publicationTransaction,demo.testCollateral.transactionHash,
  ...[demo.deployment,demo.deposit,demo.borrow,demo.repay].filter(Boolean).map(({transactionHash})=>transactionHash),
];
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try {
  for(const [name,width,height] of [['desktop',1440,900],['mobile',390,844]]){
    const page=await browser.newPage();
    await page.setCacheEnabled(false);
    await page.setViewport({width,height});
    const landing=await page.goto(root,{waitUntil:'domcontentloaded'});
    assert.equal(landing.status(),200);
    const navigation=await page.waitForSelector('nav[aria-label="Main navigation"]',{visible:true});
    assert.deepEqual(await navigation.evaluate(el=>Array.from(el.querySelectorAll('a'),link=>[
      link.textContent, link.getAttribute('href'),
    ])), [
      ['Risk terminal','/risk'], ['Borrowing preview','/borrowing-preview'], ['Vault','/vault'], ['Onchain policy','/policy'],
      ['Stocks','/#stocks'], ['Developers','/developers'],
    ]);
    assert(await navigation.evaluate(el=>Array.from(el.querySelectorAll('a'),link=>link.offsetHeight>=44).every(Boolean)));
    await page.screenshot({path:`../../evidence/screenshots/judge-landing-${name}.png`,fullPage:true});
    await page.locator('main a[href="#proof"]').click();
    await page.waitForFunction(()=>location.hash==='#proof');
    const proof=await page.waitForSelector('#proof',{visible:true});
    const proofContent=await proof.evaluate(el=>({text:el.innerText,
      links:Array.from(el.querySelectorAll('a'),link=>link.getAttribute('href'))}));
    for(const label of ['Historical Base mainnet','Base Sepolia transactions','CLNVDT test collateral creation']) {
      assert(proofContent.text.includes(label),label);
    }
    for(const href of ['/borrowing-preview','/api/borrowing-evidence','/policy#execution-evidence','/api/sepolia-evidence',
      ...receiptHashes.map(hash=>`https://sepolia.basescan.org/tx/${hash}`)]) assert(proofContent.links.includes(href),href);
    assert.equal(proofContent.text.includes('Confirmed evidence pending'), !demo.deployment||!demo.deposit||!demo.borrow||!demo.repay);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'landing horizontal overflow');
    await proof.screenshot({path:`../../evidence/screenshots/judge-landing-proof-${name}.png`});
    const link=await page.waitForSelector('main a[href="/borrowing-preview"]',{visible:true});
    assert.equal(await link.evaluate(el=>el.textContent),'Try Clobell');
    await link.focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('.preview-cases',{visible:true});
    const screen=await page.evaluate(()=>({text:document.body.innerText,overflow:document.documentElement.scrollWidth>innerWidth}));
    for(const phrase of ['Historical snapshot','13.383937 USDC','9.5 USDC','3.883937 USDC','25.78%','LiquidityCapExceeded']) assert(screen.text.includes(phrase),phrase);
    for(const [id,liquidity] of [['request-9500000','Passed'],['request-12000000','Failed']]){
      const decisions=await page.$eval(`#${id}`,el=>Object.fromEntries(Array.from(el.querySelectorAll('.policy-detail'),row=>[
        row.querySelector('dt').textContent,row.querySelector('dd').textContent,
      ])));
      assert.equal(decisions['Liquidity check'],liquidity);
      assert.match(decisions['Full policy at snapshot'],/PROTECTION.*Borrowing blocked/);
    }
    assert(!screen.overflow,'horizontal page overflow');
    await page.screenshot({path:`../../evidence/screenshots/borrowing-preview-${name}.png`,fullPage:true});
    await page.locator('main a[href="/policy#execution-evidence"]').click();
    await page.waitForSelector('#execution-evidence a[href="/api/sepolia-evidence"]',{visible:true});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'policy horizontal overflow');
    await page.screenshot({path:`../../evidence/screenshots/judge-policy-${name}.png`,fullPage:true});
    await page.locator('nav[aria-label="Main navigation"] a[href="/vault"]').click();
    await page.waitForSelector('#wallet-heading',{visible:true});
    const connect=page.locator('button').filter(el=>el.textContent==='Connect Wallet');
    await connect.wait();
    const contractLink=await page.waitForSelector('main a[href^="https://sepolia.basescan.org/address/"]',{visible:true});
    assert.equal(await contractLink.evaluate(el=>el.getAttribute('href')),`https://sepolia.basescan.org/address/${demo.deployment.vault}`);
    await page.screenshot({path:`../../evidence/screenshots/sepolia-vault-${name}.png`,fullPage:true});
    await connect.click();
    const walletNotice=await page.waitForSelector('[role="alert"]',{visible:true});
    assert.match(await walletNotice.evaluate(el=>el.textContent),/wallet browser or enable a browser wallet extension/);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'vault horizontal overflow');
    await page.close();
    console.log(name+' landing receipts, keyboard preview, onchain policy and wallet-free vault entry passed.');
  }
} finally {await browser.close();}
