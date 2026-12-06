// 知乎回旋镖 · 三人对接约定（数据格式）
// 三个人都按这里的格式写/读数据。要改格式，先在群里说，三人同意后再改这个文件。

/** 结果标签：已被现实印证 / 前提已变 / 仍在演化 / 信息不足 */
export type Verdict = 'confirmed' | 'premise_changed' | 'evolving' | 'insufficient';

export type Category = '科技' | '职场' | '教育' | '消费' | '生活';

/** 精选题：一道“回到当年”的题，放在 data/topics/<id>.json */
export interface Topic {
  id: string;                 // 小写字母、数字、短横线，如 "ai-programmer"
  status: 'draft' | 'reviewed'; // 只有 reviewed 的题会上线
  question: string;           // 当年知乎问题的原标题
  questionUrl: string;        // 当年问题链接
  eraYear: number;            // 穿越到哪一年（2012—2023）
  category: Category;
  hook: string;               // 开场背景一句话，≤40字，如“AlphaGo 刚赢了李世石”
  options: TopicOption[];     // 2—3 个阵营
  reality: Reality;           // 今天的事实
  lesson: string;             // 理由复盘：哪种理由经得起时间，≤120字
  today: TodayEcho;           // 照回今天
  kanshan: string;            // 刘看山的一句话，≤30字
  reviewedBy?: string;
  reviewedAt?: string;        // "2026-12-06"
}

export interface TopicOption {
  id: string;                 // "a" | "b" | "c"
  stance: string;             // 这一阵营的立场，我们写的一句话，≤30字
  quote: string;              // 当年回答原话，逐字摘录，≤80字
  answerUrl: string;          // 原回答链接
  authorName: string;         // 原作者昵称（showName=false 时页面不显示）
  showName: boolean;          // 只有 verdict=confirmed 才允许 true（对观点不对人）
  voteUpCount: number;        // 赞同数（取数当天的值）
  createTime: number;         // 创建时间，秒级时间戳（来自知乎搜索 CreateTime）
  editTime: number;           // 编辑时间，秒级时间戳（来自知乎搜索 EditTime）
  verdict: Verdict;
  verdictNote: string;        // 为什么这么判，≤60字
  reasoning: string;          // 这一方靠什么理由下判断，≤20字，如“从电池成本下降推”
}

export interface Reality {
  summary: string;            // 2026 年的现实一句话，≤60字
  facts: Fact[];              // 至少 2 条，每条有来源
}

export interface Fact {
  text: string;               // ≤60字
  sourceTitle: string;
  sourceUrl: string;
  publishTime?: string;       // "2025-06" 这样的年月即可
}

export interface TodayEcho {
  text: string;               // 2026 年正在重演的同类争论，≤80字
  hotQuestion: string;        // 今天的相关知乎问题标题
  hotUrl: string;
}

/** 自由对照：GET /api/echo?q=话题 的返回 */
export interface EchoResult {
  query: string;
  generatedAt: number;        // 秒级时间戳
  cached: boolean;
  eras: EchoEra[];            // 按年份从早到晚，2—4 段
  reality: Reality;
  shift: string;              // 看法是怎么变的，≤150字
  guess: EchoGuess;           // V2 新增：揭晓前让用户“先选一次”
  disclaimer: string;         // 固定提示：基于知乎搜索摘要由 AI 生成，点原文看完整语境
}

/** V2 新增：自由对照里的“先选一次”。用户选自己现在的看法，揭晓最早那段年份里多数人站哪边。
 *  只比“和当年多数人同不同边”，不判谁对谁错。 */
export interface EchoGuess {
  question: string;           // 问用户的话，≤40字，如“AI 会取代翻译吗？你现在怎么看”
  eraLabel: string;           // 拿来比较的年份段，固定用 eras[0].label
  options: { id: 'a' | 'b' | 'c'; text: string }[]; // 2—3 个看法，每个≤20字，顺序打乱
  majorityId: 'a' | 'b' | 'c'; // 该年份段多数人（按回答赞数）持有的那个看法
  majorityNote: string;       // 依据，≤40字，如“这段时间赞数最高的 5 条回答里，4 条站这边”
}

export interface EchoEra {
  label: string;              // "2014—2016"
  mainstream: string;         // 这段时间高赞的主流看法，≤40字
  minority: string | null;    // 少数派看法，≤40字，没有就 null
  samples: EchoSample[];      // 1—3 条原话
}

export interface EchoSample {
  quote: string;              // 摘要里的原话，≤80字
  url: string;
  authorName: string;         // 自由对照里页面不显示作者，只留作链接说明
  voteUpCount: number;
  createTime: number;
  editTime: number;
}

/** 今日热榜：GET /api/hot 的返回 */
export interface HotResult {
  updatedAt: number;
  items: { title: string; url: string; summary: string; thumbnailUrl: string }[];
}

/** 所有接口出错时统一返回（HTTP 状态码可以是 4xx/5xx） */
export interface ApiError {
  error: {
    code: 'NO_OLD_CONTENT' | 'QUOTA' | 'SENSITIVE' | 'UPSTREAM' | 'BAD_REQUEST';
    message: string;          // 直接给用户看的话，文案见 copy.json 的 errors
  };
}

/** 界面文案：data/copy.json，页面按 key 取用 */
export interface Copy {
  siteTitle: string;
  siteSubtitle: string;
  demoSet: [string, string, string]; // 开屏 3 题用哪 3 道（题目 id，按顺序），演示和人气帖都用这一组
  squareUrl: string;          // 活动广场作品页链接，作品发布后填
  startButton: string;
  verdictLabels: Record<Verdict, string>;
  editLabels: { original: string; edited: string };
  profiles: { id: 'shiguan' | 'fanche' | 'guaiwan' | 'buke' | 'peilian'; title: string; text: string }[]; // 按猜中率和十成失手次数判定，顺序见 site/src/title.ts pickTitle
  loading: string[];          // 自由对照等待时轮播的话
  errors: Record<ApiError['error']['code'], string>;
  capsule: { placeholder: string; footer: string };
  guess: { same: string; different: string };   // V2：选完后的揭晓句，{era} 换成年份段
  watch: { button: string; footer: string };    // V2：“保持关注”按钮文字；卡片底部，{date} 今天、{topic} 话题
  share: { cta: string };
}
