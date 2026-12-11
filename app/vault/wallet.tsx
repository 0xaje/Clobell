'use client';

import {useEffect,useState,type FormEvent} from 'react';
import {createPublicClient,encodeFunctionData,formatUnits,getAddress,http,isAddress,isHash,stringToHex,type Address,type Hex} from 'viem';
import {quoteIntent,tokenAbi,tokenAmount,vaultAbi,vaultChain,vaultNetworkHex,type VaultDeployment,type VaultQuote} from '@/lib/vault';

type Provider = {
  request(args:{method:string;params?:readonly unknown[]}):Promise<unknown>;
  on?(event:string,listener:(value:unknown)=>void):void;
  removeListener?(event:string,listener:(value:unknown)=>void):void;
};
type Wallet = {id:string;name:string;provider:Provider};
type Position = {account:Address;collateral:bigint;debt:bigint;walletCollateral:bigint;walletUsdc:bigint;reserve:bigint};
type Action = 'deposit'|'borrow'|'repay'|'withdraw';
const chainClient=createPublicClient({chain:vaultChain,transport:http(undefined,{timeout:8_000,retryCount:1})});
const explorer='https://sepolia.basescan.org';
const currentTimeSeconds=()=>Math.floor(Date.now()/1_000);

function walletAddress(value:unknown):Address|null {
  const account=Array.isArray(value)?value[0]:null;
  return typeof account==='string'&&isAddress(account)?getAddress(account):null;
}

function walletError(error:unknown) {
  const e=error as {code?:number;shortMessage?:string;message?:string};
  return e?.code===4001?'The wallet request was declined.':e?.shortMessage??e?.message??'The wallet request failed.';
}

export default function VaultWallet({deployment,borrowingAvailable}:{deployment:VaultDeployment;borrowingAvailable:boolean}) {
  const [wallets,setWallets]=useState<Wallet[]>([]);
  const [selected,setSelected]=useState('');
  const [provider,setProvider]=useState<Provider|null>(null);
  const [account,setAccount]=useState<Address|null>(null);
  const [network,setNetwork]=useState<string|null>(null);
  const [position,setPosition]=useState<Position|null>(null);
  const [refresh,setRefresh]=useState(0);
  const [pending,setPending]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [readError,setReadError]=useState('');
  const [hash,setHash]=useState<Hex|null>(null);
  const [quote,setQuote]=useState<VaultQuote|null>(null);

  useEffect(()=>{
    function announce(event:Event) {
      const {info,provider}= (event as CustomEvent<{info:{uuid:string;name:string};provider:Provider}>).detail??{};
      if (!info?.uuid || !provider?.request) return;
      setWallets(wallets=>wallets.some(wallet=>wallet.id===info.uuid)?wallets:
        [...wallets,{id:info.uuid,name:info.name,provider}]);
    }
    window.addEventListener('eip6963:announceProvider',announce);
    window.dispatchEvent(new Event('eip6963:requestProvider'));
    return ()=>window.removeEventListener('eip6963:announceProvider',announce);
  },[]);

  useEffect(()=>{
    if (!provider) return;
    const accountsChanged=(value:unknown)=>{setAccount(walletAddress(value));setPosition(null);setQuote(null);};
    const chainChanged=(value:unknown)=>{setNetwork(String(value).toLowerCase());setQuote(null);};
    provider.on?.('accountsChanged',accountsChanged);
    provider.on?.('chainChanged',chainChanged);
    return ()=>{
      provider.removeListener?.('accountsChanged',accountsChanged);
      provider.removeListener?.('chainChanged',chainChanged);
    };
  },[provider]);

  useEffect(()=>{
    if (!account) return;
    let cancelled=false;
    Promise.all([
      chainClient.readContract({address:deployment.vault,abi:vaultAbi,functionName:'balances',args:[account]}),
      chainClient.readContract({address:deployment.collateral,abi:tokenAbi,functionName:'balanceOf',args:[account]}),
      chainClient.readContract({address:deployment.settlement,abi:tokenAbi,functionName:'balanceOf',args:[account]}),
      chainClient.readContract({address:deployment.settlement,abi:tokenAbi,functionName:'balanceOf',args:[deployment.vault]}),
    ]).then(([[collateral,debt],walletCollateral,walletUsdc,reserve])=>{
      if(!cancelled){setPosition({account,collateral,debt,walletCollateral,walletUsdc,reserve});setReadError('');}
    }).catch(()=>{
      if(!cancelled){setPosition(null);setReadError('Position data is unavailable from Base Sepolia.');}
    });
    return ()=>{cancelled=true;};
  },[account,refresh,deployment]);

  async function connect() {
    setPending(true);setError('');setMessage('');
    try {
      const injected=(window as Window&{ethereum?:Provider}).ethereum;
      const wallet=wallets.find(wallet=>wallet.id===selected)?.provider??wallets[0]?.provider??injected;
      if (!wallet) throw new Error('Open Clobell in a wallet browser or enable a browser wallet extension.');
      const address=walletAddress(await wallet.request({method:'eth_requestAccounts'}));
      if (!address) throw new Error('Select an account in your wallet.');
      const network=String(await wallet.request({method:'eth_chainId'})).toLowerCase();
      setProvider(wallet);setAccount(address);setNetwork(network);setPosition(null);setQuote(null);
    } catch(e) {setError(walletError(e));}
    finally {setPending(false);}
  }

  function disconnect() {
    setProvider(null);setAccount(null);setNetwork(null);setPosition(null);
    setQuote(null);setHash(null);setError('');setMessage('');setReadError('');
  }

  async function switchNetwork() {
    if (!provider) return;
    setPending(true);setError('');
    try {
      try {await provider.request({method:'wallet_switchEthereumChain',params:[{chainId:vaultNetworkHex}]});}
      catch(e) {
        if ((e as {code?:number}).code!==4902) throw e;
        await provider.request({method:'wallet_addEthereumChain',params:[{
          chainId:vaultNetworkHex,chainName:vaultChain.name,nativeCurrency:vaultChain.nativeCurrency,
          rpcUrls:vaultChain.rpcUrls.default.http,blockExplorerUrls:[explorer],
        }]});
        await provider.request({method:'wallet_switchEthereumChain',params:[{chainId:vaultNetworkHex}]});
      }
      setNetwork(String(await provider.request({method:'eth_chainId'})).toLowerCase());
    } catch(e) {setError(walletError(e));}
    finally {setPending(false);}
  }

  async function transact(event:FormEvent<HTMLFormElement>,action:Action) {
    event.preventDefault();
    if (pending || !provider || !account || position?.account!==account) return;
    const decimals=action==='deposit'||action==='withdraw'?8:6;
    const amountInput=String(new FormData(event.currentTarget).get('amount')??'');
    const form=event.currentTarget;
    setPending(true);setError('');setMessage('');setHash(null);setQuote(null);
    try {
      const amount=tokenAmount(amountInput,decimals);
      async function requireSession() {
        if (String(await provider!.request({method:'eth_chainId'})).toLowerCase()!==vaultNetworkHex ||
            walletAddress(await provider!.request({method:'eth_accounts'}))!==account)
          throw new Error('Reconnect the same account on Base Sepolia.');
      }
      async function send(to:Address,data:Hex,label:string) {
        await requireSession();
        await chainClient.call({account:account!,to,data});
        setMessage(`Approve ${label} in your wallet.`);
        const tx=await provider!.request({method:'eth_sendTransaction',params:[{from:account,to,data}]});
        if (typeof tx!=='string'||!isHash(tx)) throw new Error('The wallet returned an invalid transaction hash.');
        setHash(tx as Hex);setMessage(`Waiting for ${label} to confirm.`);
        const receipt=await chainClient.waitForTransactionReceipt({hash:tx as Hex,timeout:90_000});
        if(receipt.status!=='success') throw new Error(`The transaction reverted while confirming ${label}.`);
      }
      await requireSession();

      if (action==='borrow') {
        if (!borrowingAvailable) throw new Error('The live position publisher is unavailable.');
        const timestamp=currentTimeSeconds();
        const intent=quoteIntent(deployment.vault,account,amount.toString(),timestamp);
        const intentHex=stringToHex(intent);
        setMessage('Approve the quote request in your wallet.');
        const signature=await provider.request({method:'personal_sign',params:[intentHex,account]});
        setMessage('Collecting a fresh quote and publishing its position authorization.');
        const response=await fetch('/api/vault-quote',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({account,amount:amountInput,timestamp,signature}),
        });
        const result=await response.json() as VaultQuote&{error?:string};
        if (!response.ok) throw new Error(result.error??'Borrowing quote unavailable.');
        if (result.amountRaw!==amount.toString() || result.validUntil<=currentTimeSeconds()+3) throw new Error('The borrowing quote expired. Request a fresh quote.');
        setQuote(result);
        await send(deployment.vault,encodeFunctionData({abi:vaultAbi,functionName:'borrow',
          args:[amount,BigInt(result.collateralValueRaw),BigInt(result.capRaw),result.marketHash]}),'borrowing');
      } else {
        if (action==='deposit'||action==='repay') {
          const token=action==='deposit'?deployment.collateral:deployment.settlement;
          const balance=action==='deposit'?position.walletCollateral:position.walletUsdc;
          if (amount>balance) throw new Error('Your wallet balance is below this amount.');
          if (action==='repay'&&amount>position.debt) throw new Error('Enter an amount within your outstanding debt.');
          const allowance=await chainClient.readContract({address:token,abi:tokenAbi,functionName:'allowance',args:[account,deployment.vault]});
          if (allowance<amount) await send(token,encodeFunctionData({abi:tokenAbi,functionName:'approve',args:[deployment.vault,amount]}),'the exact token allowance');
        } else if (position.debt>0n || amount>position.collateral) {
          throw new Error('Withdrawals require zero debt and enough deposited collateral.');
        }
        const functionName=action==='deposit'?'addCollateral':action==='repay'?'repay':'withdrawCollateral';
        await send(deployment.vault,encodeFunctionData({abi:vaultAbi,functionName,args:[amount]}),action);
      }
      setMessage('Transaction confirmed on Base Sepolia.');
      form.reset();
    } catch(e) {setError(walletError(e));setMessage('');}
    finally {setPending(false);setRefresh(value=>value+1);}
  }

  const current=position?.account===account?position:null;
  const actions = [
    ['deposit','Deposit collateral','CLNVDT',current?.walletCollateral],
    ['borrow','Borrow','test USDC',current?.collateral?current.reserve:0n],
    ['repay','Repay','test USDC',current?.debt],
    ['withdraw','Withdraw collateral','CLNVDT',current?.debt===0n?current.collateral:0n],
  ] as const;
  return <>
    <section className="section" aria-labelledby="wallet-heading">
      <h2 id="wallet-heading">Your wallet</h2>
      {account ? <>
        <p className="vault-address">{account}</p>
        <div className="vault-controls">
          {network===vaultNetworkHex?<span>Base Sepolia connected</span>:
            <button type="button" onClick={switchNetwork} disabled={pending}>Switch to Base Sepolia</button>}
          <button type="button" className="quiet" onClick={disconnect} disabled={pending}>Disconnect</button>
          <button type="button" className="quiet" onClick={()=>setRefresh(value=>value+1)} disabled={pending}>Refresh balances</button>
        </div>
      </> : <div className="vault-controls">
        {wallets.length>1 && <label>Browser wallet <select value={selected||wallets[0].id} onChange={event=>setSelected(event.target.value)}>
          {wallets.map(wallet=><option key={wallet.id} value={wallet.id}>{wallet.name}</option>)}
        </select></label>}
        <button type="button" onClick={connect} disabled={pending}>{pending?'Connecting…':'Connect Wallet'}</button>
      </div>}
      {readError&&<p className="error" role="alert">{readError}</p>}
      {error&&<p className="error" role="alert">{error}</p>}
      <div className="vault-status" role="status">
        {message&&<p>{message}</p>}
        {hash&&<p><a className="source-link" href={`${explorer}/tx/${hash}`}>View transaction on BaseScan</a></p>}
      </div>
    </section>

    {account && <>
      <section className="section">
        <h2>Position and balances</h2>
        {current?<dl className="metrics">
          <div className="metric"><dt>Deposited collateral</dt><dd>{formatUnits(current.collateral,8)} CLNVDT</dd></div>
          <div className="metric"><dt>Outstanding debt</dt><dd>{formatUnits(current.debt,6)} test USDC</dd></div>
          <div className="metric"><dt>Wallet collateral</dt><dd>{formatUnits(current.walletCollateral,8)} CLNVDT</dd></div>
          <div className="metric"><dt>Wallet test USDC</dt><dd>{formatUnits(current.walletUsdc,6)} test USDC</dd></div>
          <div className="metric"><dt>Available vault reserve</dt><dd>{formatUnits(current.reserve,6)} test USDC</dd></div>
        </dl>:!readError&&<p role="status">Reading Base Sepolia balances…</p>}
      </section>
      <div className="vault-actions">
        {actions.map(([action,label,unit,available])=>{
          const unavailable=network!==vaultNetworkHex||!available||(action==='borrow'&&!borrowingAvailable);
          return <form key={action} className="section" onSubmit={event=>transact(event,action)}>
          <h2>{label}</h2>
          <label className="field" htmlFor={`vault-${action}`}>Amount in {unit}
            <input id={`vault-${action}`} name="amount" inputMode="decimal" autoComplete="off" required disabled={pending||unavailable}/>
          </label>
          <button type="submit" disabled={pending||unavailable}>{label}</button>
          {action==='borrow'&&!borrowingAvailable&&<p>Live borrowing authorization is unavailable.</p>}
        </form>;
        })}
      </div>
      {quote && <section className="section">
        <h2>Position authorization</h2>
        <p>Conventional limit {formatUnits(BigInt(quote.conventionalRaw),6)} USDC. Liquidity-adjusted cap {formatUnits(BigInt(quote.capRaw),6)} USDC.</p>
        <p><a className="source-link" href={`${explorer}/tx/${quote.authorizationTransaction}`}>View the position authorization</a>{' '}
          <a className="source-link" href={`https://basescan.org/block/${quote.sourceBlock}`}>View the market block</a></p>
        <details><summary>Inspect the committed market evidence</summary><pre>{quote.marketEvidence}</pre></details>
      </section>}
    </>}
    <p className="vault-status"><a className="source-link" href={`${explorer}/address/${deployment.vault}`}>View the vault on BaseScan</a></p>
  </>;
}
