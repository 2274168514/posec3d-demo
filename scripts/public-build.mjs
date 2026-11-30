// Build a separate public artifact. Group-only footage stays in the local edition.
import { readdir, readFile, unlink, writeFile } from 'node:fs/promises';

const samples = new URL('../dist/samples/', import.meta.url);
const manifestFile = new URL('manifest.json', samples);
const manifest = JSON.parse(await readFile(manifestFile, 'utf8'));
manifest.defaultDisplayMode = 'skeleton-only';
for (const sample of manifest.samples) sample.video = null;
for (const entry of await readdir(samples, { withFileTypes: true })) {
  if (entry.isFile() && /\.mp4$/i.test(entry.name)) await unlink(new URL(entry.name, samples));
}
await writeFile(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
