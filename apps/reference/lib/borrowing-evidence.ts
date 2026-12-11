import {formatUnits} from 'viem';
import evidence from '../../../evidence/market-data/borrowing-preview.json';
import {assessSnapshot} from './assessment';
import type {MarketSnapshot} from './market-types';

export const borrowingEvidence = evidence;
export const historicalBorrowingPolicy = assessSnapshot(
  evidence.market as MarketSnapshot,
  Math.floor(Date.parse(evidence.market.network.data.blockTimestamp) / 1000),
);
export const formatUsdc = (raw:string) => formatUnits(BigInt(raw),6);
export const borrowingDifference = (BigInt(evidence.conventionalRaw)-BigInt(evidence.capRaw)).toString();
export const policyPercent = (bps:number) => (bps/100).toFixed(2)+'%';
