import { ballIcon } from './gfx/tiles';
import { DEX_ORDER } from './data/species';
import { creatureSprites } from './gfx/creatures';
export function spriteSheet() {
  document.getElementById('boot')?.remove();
  const c = document.getElementById('game') as HTMLCanvasElement;
  const cols = 6, cell = 84, k = 3;
  c.width = cols * 2 * cell * k; c.height = Math.ceil(30 / cols) * cell * k;
  const x = c.getContext('2d')!;
  x.imageSmoothingEnabled = false;
  x.fillStyle = '#7ab0d8'; x.fillRect(0, 0, c.width, c.height);
  DEX_ORDER.forEach((id, i) => {
    const s = creatureSprites(id);
    const cx = (i % cols) * 2 * cell * k, cy = Math.floor(i / cols) * cell * k;
    x.drawImage(s.front, cx, cy, 80 * k, 80 * k);
    x.drawImage(s.back, cx + cell * k, cy, 80 * k, 80 * k);
  });
  c.style.width = '100vw'; c.style.height = 'auto'; document.body.style.overflow = 'auto';
}

export function iconExport() {
  document.getElementById('boot')?.remove();
  const out: Record<string, string> = {};
  for (const size of [512, 192, 180]) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d')!;
    const g = x.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, '#2a1f6e');
    g.addColorStop(0.6, '#6a3a9a');
    g.addColorStop(1, '#ff8a5a');
    x.fillStyle = g;
    x.fillRect(0, 0, size, size);
    const sg = x.createRadialGradient(size / 2, size * 0.62, 0, size / 2, size * 0.62, size * 0.5);
    sg.addColorStop(0, 'rgba(255,230,160,0.8)');
    sg.addColorStop(1, 'rgba(255,230,160,0)');
    x.fillStyle = sg;
    x.fillRect(0, 0, size, size);
    x.imageSmoothingEnabled = false;
    const k = size / 512;
    const ball = ballIcon('esfera', 14);
    x.drawImage(ball, 300 * k, 300 * k, 168 * k, 168 * k);
    const s = creatureSprites('brasito').front;
    x.drawImage(s, 40 * k, 60 * k, 400 * k, 400 * k);
    out[size] = c.toDataURL('image/png');
  }
  (window as unknown as { __icons: Record<string, string> }).__icons = out;
}
