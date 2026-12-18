import { Rive, RuntimeLoader, Layout, Fit } from '@rive-app/canvas';
import riveWasmUrl from '@rive-app/canvas/rive.wasm?url';

// Point Rive to the locally bundled WASM file so zero CDN fetches happen
RuntimeLoader.setWasmUrl(riveWasmUrl);

export async function initRiveBadge(canvas, fallbackSvg, src = '/assets/hero.riv') {
  if (!canvas) return;
  try {
    const probe = await fetch(src, { method: 'HEAD' });
    const contentType = probe.headers.get('content-type') || '';
    if (!probe.ok || contentType.includes('text/html')) {
      return; // Keep sleek SVG fallback when no custom .riv file is provided
    }

    const r = new Rive({
      src,
      canvas,
      autoplay: true,
      layout: new Layout({ fit: Fit.Contain }),
      onLoad: () => {
        r.resizeDrawingSurfaceToCanvas();
        if (fallbackSvg) fallbackSvg.style.display = 'none';
      }
    });
  } catch {
    // Gracefully stay on SVG fallback
  }
}
