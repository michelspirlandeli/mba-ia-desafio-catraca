// Roda dentro do contêiner de gates: tipos, lint e testes ao mesmo tempo.
import { spawn } from 'node:child_process';

const checks = [
  { name: 'Tipos', command: 'node_modules/.bin/tsc', args: ['--noEmit'] },
  { name: 'Lint', command: 'node_modules/.bin/biome', args: ['ci', '.'] },
  {
    name: 'Testes',
    command: process.execPath,
    args: ['--test', '--test-reporter=spec', 'test/**/*.test.ts'],
  },
];

function run({ name, command, args }) {
  const startedAt = Date.now();
  return new Promise((resolve) => {
    let output = '';
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const collect = (chunk) => {
      output += chunk;
    };
    child.stdout.setEncoding('utf8').on('data', collect);
    child.stderr.setEncoding('utf8').on('data', collect);
    child.on('error', (error) => {
      output += error.message;
      resolve({ name, ok: false });
    });
    child.on('close', (code) => {
      const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
      console.log(`\n===== ${name} (${seconds} s) =====\n${output.trim() || 'Sem apontamentos.'}`);
      resolve({ name, ok: code === 0 });
    });
  });
}

const results = await Promise.all(checks.map(run));
console.log('\n===== Resultado =====');
for (const { name, ok } of results) console.log(`${ok ? 'OK   ' : 'FALHA'} ${name}`);
process.exitCode = results.every((result) => result.ok) ? 0 : 1;
