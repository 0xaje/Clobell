import {formatUnits} from 'viem';
import evidence from '@/evidence/market-data/borrowing-preview.json';

export const borrowingEvidence = evidence;
export const formatUsdc = (raw:string) => formatUnits(BigInt(raw),6);
export const borrowingDifference = (BigInt(evidence.conventionalRaw)-BigInt(evidence.capRaw)).toString();
export const policyPercent = (bps:number) => (bps/100).toFixed(2)+'%';
