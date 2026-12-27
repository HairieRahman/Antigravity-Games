/**
 * Client-side chat moderation: lightweight profanity mask, length limits, and rate limiter.
 */

const BLOCKED_WORDS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'damn',
  'crap',
  'dick',
  'piss',
  'slut',
  'whore',
  'idiot',
  'stupid',
];

const PROFANITY_REGEX = new RegExp(`\\b(${BLOCKED_WORDS.join('|')})\\b`, 'gi');
export const MAX_CHAT_LENGTH = 140;

export function sanitizeChatText(raw: string): { cleanText: string; wasFiltered: boolean } {
  const collapsed = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_CHAT_LENGTH);
  let wasFiltered = false;
  const cleanText = collapsed.replace(PROFANITY_REGEX, (match) => {
    wasFiltered = true;
    return '*'.repeat(Math.min(match.length, 4));
  });
  return { cleanText, wasFiltered };
}

export class ChatRateLimiter {
  private timestamps: number[] = [];
  private readonly maxPerWindow: number;
  private readonly windowMs: number;
  private readonly minIntervalMs: number;

  constructor(maxPerWindow = 4, windowMs = 6000, minIntervalMs = 850) {
    this.maxPerWindow = maxPerWindow;
    this.windowMs = windowMs;
    this.minIntervalMs = minIntervalMs;
  }

  check(now = Date.now()): { allowed: boolean; retryAfterMs: number } {
    this.timestamps = this.timestamps.filter((ts) => now - ts < this.windowMs);
    const last = this.timestamps[this.timestamps.length - 1];
    if (last && now - last < this.minIntervalMs) {
      return { allowed: false, retryAfterMs: this.minIntervalMs - (now - last) };
    }
    if (this.timestamps.length >= this.maxPerWindow) {
      const oldest = this.timestamps[0];
      return { allowed: false, retryAfterMs: Math.max(250, this.windowMs - (now - oldest)) };
    }
    this.timestamps.push(now);
    return { allowed: true, retryAfterMs: 0 };
  }
}
