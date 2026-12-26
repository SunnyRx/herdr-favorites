import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {favoritesFiles, fileStamp} from '../mods/favorites/companion.js';

const folder = join(import.meta.dirname, '../mods/favorites');
const files = Object.fromEntries(favoritesFiles.map(name => {
  const text = readFileSync(join(folder, name), 'utf8');
  if (!text.trim()) throw Error(`Empty mod file ${name}`);
  return [name, fileStamp(text)];
}));
const marker = {protocol: 'herdr-favorites', version: 1, files};
writeFileSync(join(folder, 'favorites.json'), JSON.stringify(marker, null, 2) + '\n');
