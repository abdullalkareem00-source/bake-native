#!/usr/bin/env node
import { main } from './main.js';
import { commandError } from '../src/terminal.ts';

main().catch((error: unknown) => commandError(error, process.argv.includes('--json')));
