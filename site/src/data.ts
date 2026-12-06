import type { Topic, Copy, EchoResult } from '../../contract/types';
import copyJson from '../../data/copy.json';

export type { Topic, Copy, EchoResult };

export interface RevealExtra {
  id: string;
  options: Record<string, { how: string; miss?: string }>;
  ask: string;
  after: string;
  proof?: { title: string; numbers: { value: string; unit: string; label: string }[] };
  method: string;
  hook?: { text: string; sub: string; url: string };
  todayCamps?: { stance: string; quote: string; voteUpCount: number; date: string; url: string }[];
}

const topicFiles = import.meta.glob<Topic>('../../data/topics/*.json', { eager: true, import: 'default' });
const revealFiles = import.meta.glob<RevealExtra>('../../data/reveal/*.json', { eager: true, import: 'default' });
const echoFiles = import.meta.glob<EchoResult>('../../data/echo/*.json', { eager: true, import: 'default' });

export const copy = copyJson as unknown as Copy;
export const topics: Topic[] = Object.values(topicFiles);
export const reveals: Record<string, RevealExtra> = Object.fromEntries(Object.values(revealFiles).map((r) => [r.id, r]));
/** 提前查好的自由搜索结果（推荐话题用），按搜索词存 */
export const echoCache: Record<string, EchoResult> = Object.fromEntries(Object.values(echoFiles).map((r) => [r.query, r]));

export const topicById = (id: string) => topics.find((t) => t.id === id);

/** 首页的入口：10 个精选话题按类别交错排 + 1 个任意话题（老邮局）；看准卡和“下一个话题”按这个顺序 */
export const SPOTS: { kind: 'topic' | 'echo'; id: string }[] = [
  { kind: 'topic', id: 'ebook-paper' },
  { kind: 'topic', id: 'five-g' },
  { kind: 'topic', id: 'luckin-fraud' },
  { kind: 'topic', id: 'online-edu' },
  { kind: 'topic', id: 'ai-programmer' },
  { kind: 'echo', id: 'echo' },
  { kind: 'topic', id: 'takeout-cooking' },
  { kind: 'topic', id: 'self-driving' },
  { kind: 'topic', id: 'guoman-dasheng' },
  { kind: 'topic', id: 'ev-replace' },
  { kind: 'topic', id: 'liuliang-film' },
];

/** 推荐话题：自由搜索没查成时给的备选，也放在任意话题格里 */
export const SUGGESTED = ['AI 会取代翻译吗', '网购会取代实体店吗', '考公热会持续吗', '新能源车值得买吗'];
