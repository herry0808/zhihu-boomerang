/** 本机记住：走过哪些话题、各押了哪条、看准卡 */

export interface DoneRecord { pick: string; ok: boolean; conf: string; at: number }
export interface WatchRecord { query: string; text: string; at: number }
interface State { done: Record<string, DoneRecord>; order: string[]; watch: WatchRecord[]; title?: string; tier?: number }

// 演示链接（?demo=）的进度另存一份，不碰正式进度
const KEY = new URLSearchParams(location.search).get('demo') ? 'boomerang.demo' : 'boomerang.v1';

function read(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { done: s.done || {}, order: s.order || [], watch: s.watch || [], title: s.title, tier: s.tier };
  } catch {
    return { done: {}, order: [], watch: [] };
  }
}
function write(s: State) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 无痕模式下存不了就算了 */ }
}

export const store = {
  get: read,
  done(id: string) { return read().done[id]; },
  setDone(id: string, rec: DoneRecord) {
    const s = read();
    if (!s.done[id]) s.order.push(id);
    s.done[id] = rec;
    write(s);
  },
  /** 看准卡按走过的顺序排：金卡=押中，银卡=看走眼换来的 */
  cards() {
    const s = read();
    return s.order.map((id) => ({ id, kind: s.done[id].ok ? 'gold' as const : 'silver' as const, conf: s.done[id].conf }));
  },
  addWatch(w: WatchRecord) { const s = read(); s.watch.push(w); write(s); },
  /** 上一次给的称号和星级：称号变了或升星了才再放一次解锁 */
  title() { const s = read(); return { title: s.title, tier: s.tier || 0 }; },
  setTitle(t: string, tier: number) { const s = read(); s.title = t; s.tier = tier; write(s); },
  /** 演示链接用：清空演示那份记录，正式进度不受影响 */
  reset() { if (KEY === 'boomerang.v1') return; try { localStorage.removeItem(KEY); } catch { /* 存不了就算了 */ } },
};
