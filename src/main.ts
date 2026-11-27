import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/nunito/900.css';
import { Game } from './game';
import { TitleScene } from './scenes/title';

const errs: string[] = [];
(window as unknown as { __errs: string[] }).__errs = errs;
window.addEventListener('error', (e) => errs.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => errs.push(String(e.reason?.stack ?? e.reason)));

async function boot() {
  if (import.meta.env.DEV && location.search.includes('sprites')) {
    const { spriteSheet } = await import('./debug');
    spriteSheet();
    return;
  }
  if (import.meta.env.DEV && location.search.includes('icons')) {
    const { iconExport } = await import('./debug');
    iconExport();
    return;
  }
  try {
    await Promise.race([
      Promise.all([document.fonts.load("700 16px 'Nunito'"), document.fonts.load("800 16px 'Nunito'"), document.fonts.load("900 16px 'Nunito'")]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch {
    /* fallback font */
  }
  document.getElementById('boot')?.remove();
  const game = new Game();
  (window as unknown as { __game: Game }).__game = game;
  game.push(new TitleScene(game));
  game.start();
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

boot();
