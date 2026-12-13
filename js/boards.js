// Fixed board layouts: one per board size and difficulty, so every leaderboard is fair.
// ladders: { bottom: top }, snakes: { head: tail }

export const LEVELS = ['easy', 'medium', 'hard'];

export const LEVEL_INFO = {
  easy:   { name: 'קל',     desc: 'הרבה סולמות, מעט נחשים. הבינה המלאכותית מטילה שוב באקראי.' },
  medium: { name: 'בינוני', desc: 'איזון בין סולמות לנחשים. הבינה המלאכותית בורחת מנחשים.' },
  hard:   { name: 'קשה',    desc: 'הלוח מלא נחשים. הבינה המלאכותית משחקת אופטימלי.' },
};

export const BOARDS = {
  100: {
    cols: 10, rows: 10,
    easy: {
      ladders: { 4: 25, 9: 31, 21: 42, 28: 56, 36: 57, 51: 72, 63: 84, 71: 91, 80: 99 },
      snakes:  { 32: 10, 48: 26, 64: 43, 87: 66, 95: 75 },
    },
    medium: {
      ladders: { 4: 14, 9: 31, 21: 42, 28: 84, 51: 67, 71: 91, 80: 99 },
      snakes:  { 17: 7, 54: 34, 62: 19, 64: 42, 87: 24, 93: 73, 98: 79 },
    },
    hard: {
      ladders: { 4: 14, 21: 42, 28: 56, 51: 67, 72: 91 },
      snakes:  { 17: 7, 31: 19, 47: 26, 54: 34, 62: 40, 66: 45, 87: 57, 93: 73, 95: 75, 99: 78 },
    },
  },
  20: {
    cols: 5, rows: 4,
    easy: {
      ladders: { 3: 11, 8: 16, 12: 18 },
      snakes:  { 13: 4 },
    },
    medium: {
      ladders: { 3: 11, 7: 18 },
      snakes:  { 15: 5, 19: 8 },
    },
    hard: {
      ladders: { 2: 10, 7: 17 },
      snakes:  { 13: 3, 15: 5, 19: 9 },
    },
  },
};

export function getBoard(size, level) {
  const b = BOARDS[size];
  return { size, cols: b.cols, rows: b.rows, ladders: b[level].ladders, snakes: b[level].snakes };
}
