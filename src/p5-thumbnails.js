import p5 from 'p5';

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function mountP5Thumbnail(container, seedText) {
  const seed = hashSeed(seedText);

  return new p5((p) => {
    let phase = 0;

    p.setup = () => {
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 176;
      p.createCanvas(w, h);
      p.pixelDensity(Math.min(window.devicePixelRatio || 1, 2));
      p.noLoop();
      drawArtwork();
    };

    function drawArtwork() {
      p.randomSeed(seed);
      p.noiseSeed(seed);
      p.background(9, 14, 28);

      const palettes = [
        ['#38bdf8', '#818cf8', '#34d399'],
        ['#f472b6', '#818cf8', '#38bdf8'],
        ['#fbbf24', '#fb7185', '#38bdf8'],
        ['#22d3ee', '#34d399', '#a78bfa']
      ];
      const pal = palettes[seed % palettes.length];

      // Layered generative wave ribbons
      p.noFill();
      for (let i = 0; i < 16; i++) {
        const col = p.color(pal[i % pal.length]);
        col.setAlpha(55 + (i % 4) * 28);
        p.stroke(col);
        p.strokeWeight(1.4);
        p.beginShape();
        const yBase = p.map(i, 0, 15, 22, p.height - 22);
        for (let x = -10; x <= p.width + 10; x += 14) {
          const n = p.noise(x * 0.008, i * 0.22, phase);
          const y = yBase + (n - 0.5) * 68;
          p.curveVertex(x, y);
        }
        p.endShape();
      }

      // Geometric accent nodes
      for (let j = 0; j < 7; j++) {
        const cx = p.random(30, p.width - 30);
        const cy = p.random(30, p.height - 30);
        const r = p.random(8, 26);
        const c = p.color(pal[j % pal.length]);
        c.setAlpha(45);
        p.fill(c);
        p.stroke(pal[j % pal.length]);
        p.strokeWeight(1);
        p.circle(cx, cy, r);
      }
    }

    // Subtle interactive redraw on hover without burning idle CPU
    container.addEventListener('pointermove', () => {
      phase += 0.04;
      drawArtwork();
    }, { passive: true });
  }, container);
}
