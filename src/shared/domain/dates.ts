/** The class is in Indonesia: days and weeks are counted in WIB (UTC+7). */
const WIB_MS = 7 * 60 * 60 * 1000;

export const wibDay = (at: string | Date) => new Date(new Date(at).getTime() + WIB_MS).toISOString().slice(0, 10);

/** Monday of the WIB week, as YYYY-MM-DD. */
export function weekOf(at: string | Date): string {
  const day = new Date(`${wibDay(at)}T00:00:00.000Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}
