import { htmlToPlainText } from './html-to-text.logic.js';

/**
 * M9-10: rules of a quotation's plan (days, included and not included lines).
 * Pure: no Nest, no Prisma, no clock.
 */

export { htmlToPlainText };

/** Same values as the Prisma enums, kept here so this file stays Prisma-free. */
export type PlanMeal = 'breakfast' | 'lunch' | 'dinner';
export type PlanInclusion = { kind: 'included' | 'excluded'; text: string };

export type PlanDay = {
  title: string;
  /** Plain text; a line starting with "- " is a bullet. */
  details: string;
  meals: PlanMeal[];
  overnightPlace: string | null;
  travelTime: string | null;
};

export type NumberedDay = PlanDay & { dayNumber: number };

export type TripPlanSource = {
  title: string;
  departureCities: readonly string[];
  /** In day order; Day 0 is the night before. */
  days: ReadonlyArray<NumberedDay & { stops: ReadonlyArray<{ time: string; label: string }> }>;
  inclusions: readonly PlanInclusion[];
};

export type QuotationPlan = {
  title: string;
  departureCity: string | null;
  startsNightBefore: boolean;
  days: PlanDay[];
  inclusions: PlanInclusion[];
};

/** The plan starts the night before when its first day is Day 0. */
export function startsNightBefore(days: ReadonlyArray<{ dayNumber: number }>): boolean {
  return days[0]?.dayNumber === 0;
}

/** `HH:mm` as people read it: `07:00` is `7:00 AM`. */
function clockTime(time: string): string {
  const [hours, minutes] = time.split(':');
  const hour = Number(hours);
  return `${hour % 12 === 0 ? 12 : hour % 12}:${minutes} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** AC-2: the trip's content as a plan ready to edit; timed stops become bullets. */
export function planFromTrip(trip: TripPlanSource): QuotationPlan {
  return {
    title: trip.title,
    departureCity: trip.departureCities[0] ?? null,
    startsNightBefore: startsNightBefore(trip.days),
    days: trip.days.map((day) => {
      const stops = day.stops.map((stop) => `- ${clockTime(stop.time)}: ${stop.label}`);
      const { title, meals, overnightPlace, travelTime } = day;
      const details = [htmlToPlainText(day.details), ...stops]
        .filter((line) => line.length > 0)
        .join('\n');
      return { title, details, meals: [...meals], overnightPlace, travelTime };
    }),
    inclusions: trip.inclusions.map(({ kind, text }) => ({ kind, text })),
  };
}

/**
 * The days to save after a change, or `null` when it leaves them alone. A field
 * left out keeps its saved value, so Day 0 stays when only the days are sent.
 */
export function planChange(
  saved: readonly NumberedDay[],
  change: { days?: readonly PlanDay[]; startsNightBefore?: boolean },
): NumberedDay[] | null {
  if (change.days === undefined && change.startsNightBefore === undefined) return null;
  const first = (change.startsNightBefore ?? startsNightBefore(saved)) ? 0 : 1;
  return (change.days ?? saved).map((day, index) => ({ ...day, dayNumber: index + first }));
}
