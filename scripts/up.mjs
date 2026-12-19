import { compose, port, project } from './compose.mjs';

const code = await compose(['up', '-d', '--build', '--wait', '--remove-orphans']);
if (code === 0) {
  console.log(`\nCatraca no ar: http://localhost:${port}`);
} else {
  console.error(`\nA subida do projeto "${project}" falhou. Últimas linhas da aplicação:`);
  await compose(['logs', '--tail', '40', 'app']);
}
process.exitCode = code;
