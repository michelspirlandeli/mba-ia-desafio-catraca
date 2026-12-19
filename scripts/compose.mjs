import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

export const project = process.env.CATRACA_PROJECT || 'catraca';
export const port = process.env.CATRACA_PORT || '3000';

// Um Ctrl+C chega também ao docker, que encerra sozinho. O script continua
// vivo para fazer a própria limpeza e devolver o código de saída.
let interrupted = false;
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    interrupted = true;
  });
}
export const wasInterrupted = () => interrupted;

/** Roda `docker compose` e devolve o código de saída. */
export function compose(args, { file = 'docker-compose.yml', name = project } = {}) {
  return new Promise((resolve) => {
    const child = spawn('docker', ['compose', '-p', name, '-f', file, ...args], {
      cwd: root,
      stdio: 'inherit',
    });
    child.on('error', (error) => {
      console.error(`Não foi possível executar o docker: ${error.message}`);
      resolve(127);
    });
    child.on('close', (code) => resolve(code ?? 1));
  });
}
