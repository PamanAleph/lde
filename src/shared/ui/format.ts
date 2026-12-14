const TZ = "Asia/Jakarta";

const day = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: TZ });
const dayTime = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TZ,
});

export const fmtDay = (iso: string) => day.format(new Date(iso));
export const fmtDayTime = (iso: string) => dayTime.format(new Date(iso));

export const fmtNum = (n: number, digits = 1) =>
  new Intl.NumberFormat("id-ID", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);

/** 738 -> "12:18". */
export function fmtClock(sec: number) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
