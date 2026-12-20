#!/usr/bin/env node
import { runAsync } from './cli.js';

const result = await runAsync(process.argv.slice(2));
if (result.stdout !== undefined && result.stdout.length > 0) {
    process.stdout.write(`${result.stdout}\n`);
}
if (result.stderr !== undefined && result.stderr.length > 0) {
    process.stderr.write(`${result.stderr}\n`);
}
process.exitCode = result.exitCode;
