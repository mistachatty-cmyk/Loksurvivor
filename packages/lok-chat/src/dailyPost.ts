/** Calendar-day rotation independent of DST and missed visits. No streak or backend required. */
export function calendarDayIndex(now: Date): number {
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
}
export interface DailyNote { title: string; message: string }
export function dailyNote(notes: readonly DailyNote[], now: Date): DailyNote | undefined {
  if (!notes.length || !Number.isFinite(now.getTime())) return undefined;
  const day = calendarDayIndex(now);
  return notes[((day % notes.length) + notes.length) % notes.length];
}
/** An ordinary weekly opportunity, not a deadline: missed weeks never remove collectibles. */
export function isMisdeliveryDay(now: Date): boolean {
  return Number.isFinite(now.getTime()) && now.getDay() === 6;
}
