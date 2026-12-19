#!/usr/bin/env node
import { run } from './cli.js';

const result = run(process.argv.slice(2));
if (result.stderr !== undefined) {
    process.stderr.write(`${result.stderr}\n`);
}
process.exitCode = result.exitCode;
