import { useEffect, useState } from 'react';
import { assetUrl } from '../game/assetUrl.js';
import { loadProgress } from '../game/state/loadSettle.js';

const PICTURE = assetUrl('images/loading.webp'); // a picture of the game itself (docs/ASSET_CREDITS.md)

/** Resolves once the picture is really on the screen (or after 4 s, so a failed download never stops the game). */
export async function pictureOnScreen() {
  const img = document.querySelector('.loading-art__picture') ?? Object.assign(new Image(), { src: PICTURE });
  const painted = img.decode().catch(() => {}).then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 200))))); // two frames asked for, and time to draw them
  await Promise.race([painted, new Promise((r) => setTimeout(r, 4000))]);
}

/**
 * The picture, "Loading" in the bottom right corner and one bar along the bottom. Shown at
 * start-up and on every route switch (App's LoadingLayer). The bar follows the models and textures really loaded; it only
 * moves forwards, and holds near the end until the scene has settled (`done`).
 */
function LoadingArt({ done = false }) {
  const [progress, setProgress] = useState(0.04);
  useEffect(() => {
    const id = setInterval(() => {
      // what is loaded counts for most of it; the small step shows that the page is alive while the world is built
      setProgress((p) => Math.min(0.96, Math.max(p + (0.96 - p) * 0.02, loadProgress() * 0.9)));
    }, 200);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="loading-art">
      <img className="loading-art__picture" src={PICTURE} alt="" decoding="sync" fetchPriority="high" />
      <span className="loading-art__label">Loading</span>
      <div className="loading-art__bar" aria-hidden="true">
        <div style={{ transform: `scaleX(${done ? 1 : progress})` }} />
      </div>
    </div>
  );
}

/** `entering`: fade in over the old scene before a route switch. `leaving`: loading is done and the screen is fading off the new scene (App's LoadingLayer). */
export default function LoadingScreen({ leaving = false, entering = false, fadeMs = 450 }) {
  return (
    <div className={`overlay overlay--loading ${leaving ? 'is-leaving' : entering ? 'is-entering' : ''}`} style={{ '--loading-fade-ms': `${fadeMs}ms` }} role="status" aria-live="polite">
      <LoadingArt done={leaving} />
    </div>
  );
}
