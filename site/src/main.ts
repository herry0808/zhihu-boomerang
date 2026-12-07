import './style.css';
import './river.css';
import './echo.css';
import { installTextures } from './ui';
import { riverView } from './river';
import { topicView } from './topic';
import { echoView } from './echo';
import { installSparkle } from './sparkle';
import { installAudio, audio } from './audio';
import './splash.css';
import { mountSplash } from './splash';
import { asset } from './ui';
import './auth.css';
import { initAuth, notifySplashEntered } from './auth';

try { sessionStorage.removeItem('boot-retry'); } catch { /* 无痕模式等取不到时不影响启动 */ }
installTextures();
installSparkle();
installAudio();
const app = document.getElementById('app')!;
let cleanup: (() => void) | void;

export function nav(hash: string) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

function route() {
  cleanup?.();
  cleanup = undefined;
  app.replaceChildren();
  document.body.removeAttribute('data-theme');
  scrollTo(0, 0);
  const hash = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = hash.split('?');
  const m = path.match(/^\/t\/([\w-]+)$/);
  if (m) { audio.setMood('dawn'); cleanup = topicView(app, m[1], nav); }
  else if (path === '/echo') { audio.setMood('noon'); cleanup = echoView(app, new URLSearchParams(qs).get('q') || '', nav); }
  else { audio.setMood('river'); cleanup = riverView(app, nav); }
}

addEventListener('hashchange', route);
route();
const authParam = new URLSearchParams(location.search).get('auth');
// 开屏（时间裂隙 2015 ⇄ 2026）：直接打开首页时放一次，点进来就露出底下的首页；从话题页或 OAuth 回调回来不重复放
const willMountSplash = (location.hash.replace(/^#/, '') || '/') === '/' && !authParam;
if (willMountSplash) {
  mountSplash({ assets: { img2015: asset('assets/splash/c-2015.webp'), img2026: asset('assets/splash/c-2026.webp'), logo: asset('assets/splash/boomerang.svg') }, onEnter: () => notifySplashEntered() });
}
void initAuth({ waitForSplash: willMountSplash });
