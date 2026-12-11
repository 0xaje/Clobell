import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

type Transaction = {transactionHash: string; blockNumber: number};
type PolicyDeployment = {transactions: {label: string; hash: string; block: number}[]};
type DemoProof = {
  testCollateral?: Transaction & {symbol: string};
  deployment?: Transaction & {vault: string; actor: string; collateral: string; settlement: string; registry: string; consumer: string};
  deposit?: Transaction & {amountRaw: string};
  borrow?: Transaction & {requestedRaw: string; conventionalRaw: string; adjustedRaw: string;
    rejected: {kind: string; amountRaw: string; error: string}};
  repay?: Transaction & {after: {debt: string}};
};

async function readEvidence<T>(filename: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(join(process.cwd(), '..', '..', 'evidence', filename), 'utf8')) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Sepolia evidence read failed.', error);
    return null;
  }
}

export async function readSepoliaEvidence() {
  const [firstPolicy, demo, policyDeployment] = await Promise.all([
    readEvidence<{publicationTransaction: string; publicationBlock: number}>('transactions/base-sepolia-first-risk-report.json'),
    readEvidence<DemoProof>('transactions/base-sepolia-vault.json'),
    readEvidence<PolicyDeployment>('deployments/base-sepolia-registry-consumer.json'),
  ]);
  return {chainId: 84532, firstPolicy, demo, policyDeployment};
}

export const sepoliaTransactionUrl = (hash: string) => `https://sepolia.basescan.org/tx/${hash}`;
