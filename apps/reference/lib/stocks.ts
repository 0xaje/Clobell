/** Verified public listing from https://www.base.org/assets. Catalog only. */
export const stockSource = 'https://www.base.org/assets';
export const stocks = [
  ['NVDAc', 'NVIDIA', '0xb20000000000000000000078ee7ce2fE4908108C'],
  ['AAPLc', 'Apple', '0xb200000000000000000000C2e324d24d7eEcd1fb'],
  ['TSLAc', 'Tesla', '0xb2000000000000000000001e800a7f5189430cD0'],
  ['MSFTc', 'Microsoft', '0xB200000000000000000000Ab99cFa739E253872B'],
  ['GOOGLc', 'Alphabet', '0xb2000000000000000000002D0BA3164cc74f58B7'],
  ['AMZNc', 'Amazon', '0xb200000000000000000000d9192b6B456483C2E8'],
  ['METAc', 'Meta', '0xb2000000000000000000008bC8786B856E61707C'],
  ['MSTRc', 'Strategy', '0xb2000000000000000000004884b426556b92883d'],
  ['SNDKc', 'SanDisk', '0xb200000000000000000000397293Cb8cda9a10c5'],
  ['SPCXc', 'SpaceX', '0xb2000000000000000000007b9fcbd005511aCBd5'],
].map(([symbol,name,address]) => ({symbol,name,address,preview: symbol==='NVDAc'}));

export function stockIcon(symbol:string) {
  return '/stock-icons/' + encodeURIComponent(symbol) + '.svg';
}

