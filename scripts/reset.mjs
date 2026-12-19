import { compose } from './compose.mjs';

process.exitCode = await compose(['down', '--volumes', '--remove-orphans']);
