import { compose, project, wasInterrupted } from './compose.mjs';

const options = { file: 'docker-compose.gates.yml', name: `${project}-gates` };
const cleanUp = () => compose(['down', '--volumes', '--remove-orphans'], options);

let code = await compose(['build'], options);
if (code === 0 && !wasInterrupted()) {
  code = await compose(['run', '--rm', '-T', 'gates'], options);
}
const cleanUpCode = await cleanUp();

code ||= wasInterrupted() ? 130 : cleanUpCode;
console.log(code === 0 ? '\nGates: passaram.' : '\nGates: FALHARAM.');
process.exitCode = code;
