import { mkdir, writeFile } from 'node:fs/promises';

export function carrierPath() {
  const path = process.argv[2];
  if (!path) throw new Error('Pass the carrier image path as the first argument.');
  return path;
}

export async function save(filename, image) {
  const directory = new URL('./output/', import.meta.url);
  await mkdir(directory, { recursive: true });
  const destination = new URL(filename, directory);
  await writeFile(destination, image);
  return destination;
}
