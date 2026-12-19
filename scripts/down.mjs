import { compose } from './compose.mjs';

process.exitCode = await compose(['down', '--remove-orphans']);
