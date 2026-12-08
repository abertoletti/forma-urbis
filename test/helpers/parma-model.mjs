// The atlas model compiled from the Parma package, as the viewer loads it (protocol/atlas.mjs).
import { fileURLToPath } from 'node:url';
import { readContext, readPackage } from '../../protocol/package.mjs';
import { compileAtlas } from '../../protocol/atlas.mjs';

export const MANIFEST = fileURLToPath(new URL('../../cities/parma/city.json', import.meta.url));
export const parmaPackage = await readPackage(MANIFEST);
export const { files: parmaFiles } = await readContext(MANIFEST, parmaPackage);
export const model = compileAtlas(parmaPackage, parmaFiles);
/** A prepared scene of the atlas model by id. */
export const scene = (id) => model.scenes.find(({ scene: s }) => s.id === id).scene;
