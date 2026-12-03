/**
 * M5-02: dates and order of a customer's itineraries. Pure: no Nest, no Prisma.
 * All dates are `YYYY-MM-DD` Pakistan calendar days.
 */

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** AC-3 and AC-5: day N falls N - 1 days after the start; no start date, no dates. */
export function itineraryDates(
  startDate: string | null,
  durationDays: number,
  dayNumbers: readonly number[],
): { startDate: string | null; endDate: string | null; dayDates: Array<string | null> } {
  if (startDate === null) {
    return { startDate: null, endDate: null, dayDates: dayNumbers.map(() => null) };
  }
  return {
    startDate,
    endDate: addDays(startDate, Math.max(durationDays, 1) - 1),
    dayDates: dayNumbers.map((dayNumber) => addDays(startDate, dayNumber - 1)),
  };
}

function group(startDate: string | null, today: string): number {
  if (startDate === null) {
    return 2;
  }
  return startDate >= today ? 0 : 1;
}

/** AC-6: upcoming trips soonest first, then past ones latest first, then undated ones. */
export function sortItineraries<T extends { startDate: string | null }>(
  rows: readonly T[],
  today: string,
): T[] {
  return [...rows].sort((a, b) => {
    const byGroup = group(a.startDate, today) - group(b.startDate, today);
    if (byGroup !== 0 || a.startDate === null || b.startDate === null) {
      return byGroup;
    }
    const ascending = a.startDate.localeCompare(b.startDate);
    return group(a.startDate, today) === 0 ? ascending : -ascending;
  });
}
