import {getAddress, isAddress} from 'viem';
import {readSepoliaEvidence} from './sepolia-evidence';
import type {VaultDeployment} from './vault';

export async function readVaultConfiguration():Promise<VaultDeployment|null> {
  const {demo}=await readSepoliaEvidence();
  const d=demo?.deployment;
  if (!d || ![d.vault,d.collateral,d.settlement,d.registry,d.consumer].every(value=>typeof value==='string'&&isAddress(value))) return null;
  return {vault:getAddress(d.vault),collateral:getAddress(d.collateral),settlement:getAddress(d.settlement),
    registry:getAddress(d.registry),consumer:getAddress(d.consumer)};
}
