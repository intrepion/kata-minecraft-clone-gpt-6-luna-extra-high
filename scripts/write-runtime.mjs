import { copyFile } from 'node:fs/promises';
await copyFile(new URL('../.generated/game.js', import.meta.url), new URL('../src/game.js', import.meta.url));
