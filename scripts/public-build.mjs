// Only the six classroom demonstration clips cleared for public playback are published.
import { readdir, readFile, unlink, writeFile, access } from 'node:fs/promises';

const approved = new Set([
  'squat_s02_side_02_seg0.mp4', 'jumping_jack_s02_front_02_seg0.mp4',
  'lunge_s02_side_02_seg0.mp4', 'push_up_s05_side_05_seg2.mp4',
  'wall_push_up_s03_side_03_seg0.mp4', 'squat_s01_front_01_seg2.mp4',
]);
const samples = new URL('../dist/samples/', import.meta.url);
const manifestFile = new URL('manifest.json', samples);
const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
manifest.defaultDisplayMode = 'video';
for (const sample of manifest.samples) {
  const name = sample.id + '.mp4';
  if (!approved.has(name)) throw new Error('Missing public footage approval: ' + name);
  await access(new URL(name, samples));
  sample.video = 'samples/' + name;
}
for (const entry of await readdir(samples, { withFileTypes: true })) {
  if (entry.isFile() && /\.mp4$/i.test(entry.name) && !approved.has(entry.name)) await unlink(new URL(entry.name, samples));
}
await writeFile(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
