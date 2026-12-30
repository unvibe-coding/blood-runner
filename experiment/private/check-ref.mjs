import { runAll } from '../starter/test.mjs'; import { makeRef } from './ref.mjs';
process.exit(runAll(makeRef) ? 0 : 1);
