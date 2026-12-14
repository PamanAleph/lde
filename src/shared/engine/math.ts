export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Population standard deviation. */
export function sd(xs: number[]): number {
  if (!xs.length) return 0;
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}

export function pearson(xs: number[], ys: number[]): number | null {
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < xs.length; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    dx += (xs[i] - mx) ** 2;
    dy += (ys[i] - my) ** 2;
  }
  return dx > 1e-12 && dy > 1e-12 ? num / Math.sqrt(dx * dy) : null;
}

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/** Absorbs float noise so "at threshold" comparisons behave. */
export const gte = (x: number, t: number) => x >= t - 1e-9;
export const lte = (x: number, t: number) => x <= t + 1e-9;
export const gt = (x: number, t: number) => x > t + 1e-9;
export const lt = (x: number, t: number) => x < t - 1e-9;

export function groupBy<T>(xs: T[], key: (x: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const x of xs) {
    const k = key(x);
    const list = out.get(k);
    if (list) list.push(x);
    else out.set(k, [x]);
  }
  return out;
}

/** Indonesian decimal comma. */
export const num = (x: number, digits = 2) => x.toFixed(digits).replace(".", ",");
export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
