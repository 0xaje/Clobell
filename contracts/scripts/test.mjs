import { spawnSync } from 'node:child_process';
for (const suite of ['correctness','pinned','vault','demo']) {
  const result = spawnSync(process.execPath, ['--test','--test-timeout=20000','test/policy.test.mjs'],{
    stdio:'inherit', env:{...process.env,CLOBELL_CONTRACT_SUITE:suite},
  });
  if(result.status!==0) process.exit(result.status??1);
}
