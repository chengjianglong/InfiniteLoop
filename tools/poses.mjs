// Writes every key pose the robots need to a JSON file, for tools/solve_robots.py.
// Usage: node tools/poses.mjs out.json
import { writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { KEY_POSES, keyTarget } = await server.ssrLoadModule('/src/scene/keys.ts');
const { usesKnife } = await server.ssrLoadModule('/src/scene/pose.ts');
const { TASKS, ROBOTS } = await server.ssrLoadModule('/src/catalog.ts');
writeFileSync(process.argv[2], JSON.stringify({ tasks: TASKS.map((t) => t.id), twoHands: TASKS.map((t) => t.twoHands), robots: ROBOTS.map((r) => r.id), poses: KEY_POSES.map((k) => ({ ...k, both: TASKS[k.task].twoHands || usesKnife(k.phase, k.item), target: Array.from(keyTarget(k)) })) }));
await server.close();
