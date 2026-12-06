import blocklist from './blocklist.json' with { type: 'json' };

const normalize = (text) => text.normalize('NFKC').toLowerCase().replace(/\s+/gu, '');
const keywords = blocklist.keywords.map(normalize);
const patterns = blocklist.patterns.map((pattern) => new RegExp(pattern, 'u'));

export function isBlockedTopic(text) {
  const normalized = normalize(text);
  return keywords.some((keyword) => normalized.includes(keyword)) || patterns.some((pattern) => pattern.test(normalized));
}
