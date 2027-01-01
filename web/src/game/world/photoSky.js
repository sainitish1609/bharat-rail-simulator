// Realistic look: photographed skies (Poly Haven HDRIs, CC0). The JPG is what you
// see; `tint` colours both; the small HDR lights the world and shows in glass, paint and wet floors.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { assetUrl } from '../assetUrl.js';
import { trackLoad } from '../state/loadSettle.js';

// sunU / sunEl: where the sun stands in the picture (measured on the HDR). Night keeps the game's own sky.
export const PHOTO_SKIES = {
  morning: { sunU: 0.6001, sunEl: 20.2, gain: 1.05 },
  noon: { sunU: 0.5952, sunEl: 48, gain: 1.05 },
  evening: { sunU: 0.6011, sunEl: 4.0, tint: [1.12, 0.93, 0.74], gain: 0.8 },
};
const pics = new Map();
const lights = new Map();

export function skyPicture(key) {
  if (!pics.has(key)) {
    const p = trackLoad(new THREE.TextureLoader().loadAsync(assetUrl(`textures/sky/${key}.jpg`)));
    pics.set(
      key,
      p.then((t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.generateMipmaps = false; // the wrap seam would show at low mips
        t.minFilter = THREE.LinearFilter;
        return t;
      }),
    );
    p.catch(() => pics.delete(key));
  }
  return pics.get(key);
}

/** The HDR as an equirectangular texture (for PMREM). */
export function skyLight(key) {
  if (!lights.has(key)) {
    const p = trackLoad(new HDRLoader().loadAsync(assetUrl(`textures/sky/${key}.hdr`)));
    lights.set(
      key,
      p.then((t) => {
        // the sun itself is the directional light: cap it, or it would light everything twice and sparkle
        const d = t.image.data;
        const half = d instanceof Uint16Array;
        const cap = half ? THREE.DataUtils.toHalfFloat(12) : 12;
        for (let i = 0; i < d.length; i++) if (i % 4 !== 3 && d[i] > cap) d[i] = cap;
        // Delhi dust warms the evening's light more than the photograph's cleaner air
        const tint = PHOTO_SKIES[key].tint;
        if (tint && half) for (let i = 0; i < d.length; i++) if (i % 4 !== 3) d[i] = THREE.DataUtils.toHalfFloat(THREE.DataUtils.fromHalfFloat(d[i]) * tint[i % 4]);
        t.mapping = THREE.EquirectangularReflectionMapping;
        t.needsUpdate = true;
        return t;
      }),
    );
    p.catch(() => lights.delete(key));
  }
  return lights.get(key);
}

/** Turn (radians, in u) that puts the picture's sun in the direction `sunDir`. three's equirect: u = atan2(z, x)/2π + 0.5. */
export function skyTurn(key, sunDir) {
  return PHOTO_SKIES[key].sunU - (Math.atan2(sunDir.z, sunDir.x) / (2 * Math.PI) + 0.5);
}
