/**
 * Visitor log rules (spec M7-08). Pure: no Nest, no Prisma, no I/O.
 */

/** Our own location shape, whatever file it comes from. */
export type VisitLocation = {
  countryCode: string;
  country: string | null;
  province: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
};

type Names = { names?: { en?: string } };

/** The parts of a DB-IP City Lite (MMDB) record we read. */
export type GeoRecord = {
  /** Present but not stored: the country says enough. */
  continent?: Names & { code?: string };
  country?: Names & { iso_code?: string };
  subdivisions?: Names[];
  city?: Names;
  location?: { latitude?: number; longitude?: number };
};

export const VISITOR_KINDS = ['guest', 'registered'] as const;
export type VisitorKind = (typeof VISITOR_KINDS)[number];

const USER_AGENT_LIMIT = 500;

/**
 * Q3 A: words that only crawlers, link previews and headless browsers put in
 * their user agent. Real browsers never contain them.
 */
const BOT_PATTERN =
  /bot\b|bot\/|crawler|spider|slurp|facebookexternalhit|inspectiontool|headlesschrome|lighthouse|bingpreview|mediapartners|feedfetcher|python-requests|curl\/|wget\//i;

/**
 * AC-3: maps a DB-IP record to our shape. Without a country the address is
 * unknown (or private), so there is no location at all.
 */
export function toVisitLocation(record: GeoRecord | null | undefined): VisitLocation | null {
  const countryCode = record?.country?.iso_code;
  if (record === null || record === undefined || countryCode === undefined) {
    return null;
  }
  return {
    countryCode,
    country: english(record.country),
    province: english(record.subdivisions?.[0]),
    city: english(record.city),
    ...position(record.location),
  };
}

function english(part: Names | undefined): string | null {
  return part?.names?.en ?? null;
}

function position(location: GeoRecord['location']): Pick<VisitLocation, 'latitude' | 'longitude'> {
  return { latitude: location?.latitude ?? null, longitude: location?.longitude ?? null };
}

/** AC-5: a known crawler. A missing user agent counts as a person. */
export function isBotUserAgent(userAgent: string | undefined): boolean {
  return userAgent !== undefined && BOT_PATTERN.test(userAgent);
}

/** The user agent as sent, up to 500 characters; `null` when there is none. */
export function trimUserAgent(userAgent: string | undefined): string | null {
  if (userAgent === undefined || userAgent === '') {
    return null;
  }
  return userAgent.slice(0, USER_AGENT_LIMIT);
}

/** What the website sends (spec M7-08 API contract). */
export type VisitReport = {
  visitId: string;
  path: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
};

/** What the API reads itself: never taken from the report. */
export type VisitFacts = {
  ip: string | undefined;
  userAgent: string | undefined;
  location: VisitLocation | null;
  userId: string | null;
};

export const NO_LOCATION = {
  countryCode: null,
  country: null,
  province: null,
  city: null,
  latitude: null,
  longitude: null,
};

/** The row to save for one visit (AC-1 to AC-5); every missing part is `null`. */
export function visitData(report: VisitReport, facts: VisitFacts) {
  return {
    visitId: report.visitId,
    path: report.path,
    referrer: report.referrer ?? null,
    utmSource: report.utmSource ?? null,
    utmMedium: report.utmMedium ?? null,
    utmCampaign: report.utmCampaign ?? null,
    ip: facts.ip ?? null,
    ...(facts.location ?? NO_LOCATION),
    userAgent: trimUserAgent(facts.userAgent),
    isBot: isBotUserAgent(facts.userAgent),
    userId: facts.userId,
  };
}
