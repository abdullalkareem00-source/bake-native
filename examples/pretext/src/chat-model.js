// A chat of 10,000 messages of different heights, virtualized by exact heights. Pretext prepares
// each message once (in time slices, so the list scrolls while the rest is prepared); after that,
// every height at a width is `layout()` arithmetic, the scroll extent is a prefix sum, and the rows
// on screen are found by binary search. Only those rows exist as views.
import { layout, prepare, walkLineRanges } from './vendor/pretext/layout.js';
import { BUBBLE_FONT, LINE_HEIGHT, PAD_X, PAD_Y } from './bubbles-model.js';

export const COUNT = 10000;
export const GAP = 6;

const EN = [
  'ok',
  'on my way',
  'lol yes',
  'sounds good to me',
  'can you send the deck before the call?',
  'I pushed the fix, the build is green now',
  'did anyone try the new layout on the foldable?',
  'the list scrolls at 120 fps on my phone and I have no idea how',
  'lunch?',
  'Pretext measures every word once and the rest is arithmetic, so a resize never touches the views',
  'we should ship the virtualized chat this week, the heights are exact so there is no jump when you scroll back up',
  'ping me when you are free',
  'running 5 min late',
  'nice',
  'can we move standup to 10:30?',
  'that shrink-wrap trick finds the narrowest bubble that keeps the same number of lines',
  'here is the thing: the browser makes you pay a reflow for every measurement, we just do not',
  'agreed',
  'thanks!',
  'also the memory graph stays flat after ten thousand messages, which is the part I like most',
];
const KO = [
  '네 좋아요',
  '지금 출발합니다',
  '회의는 세 시에 시작해요',
  '확인했습니다 감사합니다',
  '빌드 다시 돌려볼게요 잠시만요',
  '폴더블에서 펼쳤을 때도 줄바꿈이 그대로 맞네요',
  '메시지 만 개를 스크롤해도 메모리가 거의 안 늘어요',
  '점심 뭐 먹을까요?',
  '높이를 미리 정확히 알아서 스크롤할 때 튀지 않아요',
  '오늘 배포 전에 한 번만 더 봐주세요',
  'ㅋㅋㅋ 그거 진짜 웃기다',
  '내일 오전에 다시 얘기해요',
  '좋아요 👍',
  '텍스트 측정은 한 번만 하고 나머지는 전부 산술 계산이라서 화면 크기가 바뀌어도 바로 다시 배치돼요',
];
const NAMES = ['Mina', 'Jae', 'Sam', 'Ari', 'Dev', 'Hana', 'Leo', 'Yuna'];

/**
 * Deterministic messages (a seeded generator): one to four phrases each, English and Korean.
 * `next()` makes the next one, so a chat can make them in the same time slices that prepare them
 * instead of all 10,000 before its first frame.
 */
export function messageSource() {
  let seed = 7;
  let i = 0;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  return {
    next() {
      const bank = rnd() < 0.35 ? KO : EN;
      const parts = 1 + Math.floor(rnd() * rnd() * 4);
      const words = [];
      for (let p = 0; p < parts; p++) words.push(bank[Math.floor(rnd() * bank.length)]);
      if (rnd() < 0.15) words.push('#' + (i + 1));
      const side = rnd() < 0.5 ? 'sent' : 'recv';
      const msg = { id: i, side, name: NAMES[i % NAMES.length], text: joinPhrases(words) };
      i++;
      return msg;
    },
  };
}

/** The first `n` messages of `messageSource()`. */
export function generateMessages(n = COUNT) {
  const source = messageSource();
  const out = [];
  for (let i = 0; i < n; i++) out.push(source.next());
  return out;
}

function joinPhrases(words) {
  let text = words[0];
  for (let i = 1; i < words.length; i++)
    text += (/[.?!]$/.test(text) || /[가-힣👍]$/u.test(text) ? ' ' : '. ') + words[i];
  return text;
}

export class ChatModel {
  /** `messages`: all of them, or `{ count, next() }` (made as they are prepared). */
  constructor(messages) {
    this.total = Array.isArray(messages) ? messages.length : messages.count;
    this.source = Array.isArray(messages) ? null : messages;
    this.messages = Array.isArray(messages) ? messages : [];
    this.prepared = [];
    this.lines = new Uint16Array(this.total);
    this.offsets = new Float64Array(this.total + 1);
    this.contentWidth = 0;
    this.prepareMs = 0;
    this.relayoutMs = 0;
    this.tight = new Map();
  }

  get count() {
    return this.prepared.length;
  }

  get done() {
    return this.prepared.length === this.total;
  }

  get height() {
    return this.offsets[this.prepared.length];
  }

  /**
   * Prepares messages until `budgetMs` has passed (or `upTo` are prepared); lays out the new ones at
   * the current width.
   */
  prepareSome(budgetMs, upTo = this.total) {
    const t0 = performance.now();
    const from = this.prepared.length;
    const limit = Math.min(upTo, this.total);
    while (this.prepared.length < limit && performance.now() - t0 < budgetMs) {
      const end = Math.min(this.prepared.length + 25, limit);
      for (let i = this.prepared.length; i < end; i++) {
        if (i === this.messages.length) this.messages.push(this.source.next());
        this.prepared.push(prepare(this.messages[i].text, BUBBLE_FONT));
      }
    }
    this.prepareMs += performance.now() - t0;
    if (this.contentWidth > 0) this.layoutRange(from, this.prepared.length);
    return this.prepared.length - from;
  }

  layoutRange(from, to) {
    for (let i = from; i < to; i++) {
      const lines = layout(this.prepared[i], this.contentWidth, LINE_HEIGHT).lineCount;
      this.lines[i] = lines;
      this.offsets[i + 1] = this.offsets[i] + lines * LINE_HEIGHT + PAD_Y * 2 + GAP;
    }
  }

  /** Every height again at a new bubble content width (the resize path). */
  relayout(contentWidth) {
    if (contentWidth === this.contentWidth) return;
    this.contentWidth = contentWidth;
    this.tight.clear();
    const t0 = performance.now();
    this.layoutRange(0, this.prepared.length);
    this.relayoutMs = performance.now() - t0;
  }

  /** First index whose row ends below `y`. */
  indexAt(y) {
    let lo = 0;
    let hi = this.prepared.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.offsets[mid + 1] <= y) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /** The narrowest bubble content width with the same line count (cached per width). */
  tightWidth(i) {
    let w = this.tight.get(i);
    if (w !== undefined) return w;
    const p = this.prepared[i];
    const target = this.lines[i];
    let lo = 1;
    let hi = Math.ceil(this.contentWidth);
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (layout(p, mid, LINE_HEIGHT).lineCount <= target) hi = mid;
      else lo = mid + 1;
    }
    let widest = 0;
    walkLineRanges(p, lo, (line) => {
      if (line.width > widest) widest = line.width;
    });
    w = Math.ceil(widest) + PAD_X * 2;
    this.tight.set(i, w);
    return w;
  }
}
