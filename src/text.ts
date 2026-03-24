const DIACRITIC_PATTERN = /\p{Diacritic}/gu;

export const normalizeText = (value: string): string =>
  value
    .normalize('NFKD')
    .replace(DIACRITIC_PATTERN, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export const buildSearchText = (...parts: Array<string | undefined>): string =>
  normalizeText(parts.filter(Boolean).join(' '));

export const generateTvId = (subject: string, prefix = 'TV'): string => {
  const normalized = subject.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = ((hash << 5) - hash) + normalized.charCodeAt(i);
    hash |= 0;
  }
  const initials = subject
    .split(/[\s-]+/)
    .map((w) => w[0] ? w[0].toUpperCase() : '')
    .filter((c) => c !== '' && /[A-Z]/.test(c))
    .slice(0, 2)
    .join('');
  const shortHash = String(Math.abs(hash)).slice(0, 4).padStart(4, '0');
  return `${prefix}-${initials || 'XX'}-${shortHash}`;
};
