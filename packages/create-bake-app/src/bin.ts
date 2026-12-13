#!/usr/bin/env node
import { main } from './cli.ts';
import { commandError } from '../../cli/src/terminal.ts';

await main().catch((error: unknown) => commandError(error));
