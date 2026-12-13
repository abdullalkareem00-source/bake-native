// Xcode and Gradle run synchronously. Keep the terminal responsive while they run.
import { parentPort, workerData } from 'node:worker_threads';
import { buildMobileApp } from './mobile-app.ts';

parentPort!.postMessage(buildMobileApp(workerData));
