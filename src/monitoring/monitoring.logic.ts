/**
 * Pure rules for error reporting (spec M7-04): when reporting is on, which
 * answers are reported, how a report is tagged and what is scrubbed from it.
 * No Sentry import here, so every rule is a plain unit test.
 */

export const REDACTED = '[redacted]';

/** What Sentry needs to start. `null` means reporting is off. */
export type ReportingSettings = {
  dsn: string;
  environment: string;
  release?: string;
};

export type ReportingInput = {
  dsn?: string;
  nodeEnv: string;
  release?: string;
};

/** Reporting is on only when a DSN is set (AC-1). */
export function resolveReportingSettings(input: ReportingInput): ReportingSettings | null {
  if (input.dsn === undefined) {
    return null;
  }
  const settings: ReportingSettings = { dsn: input.dsn, environment: input.nodeEnv };
  if (input.release !== undefined) {
    settings.release = input.release;
  }
  return settings;
}

/** The one start-up log line. Never includes the DSN. */
export function reportingStatusMessage(on: boolean): string {
  return on ? 'Error reporting on' : 'Error reporting off (no SENTRY_DSN)';
}

/** Only server failures are reported; 4xx answers are expected (AC-2, AC-3). */
export function shouldReportStatus(status: number): boolean {
  return status >= 500;
}

export type RequestErrorContext = {
  method: string;
  route: string;
  status: number;
  requestId?: string;
};

/** Tags on a request's report (AC-4). Environment and release come from init. */
export function buildRequestTags(context: RequestErrorContext): Record<string, string> {
  const tags: Record<string, string> = {
    method: context.method,
    route: context.route,
    status: String(context.status),
  };
  if (context.requestId !== undefined) {
    tags.request_id = context.requestId;
  }
  return tags;
}

/**
 * The matched route pattern (`/api/v1/admin/trips/:id`), never the real path,
 * which could hold a share token or an id. `unknown` when nothing matched.
 */
export function routePatternOf(route: unknown): string {
  if (typeof route === 'object' && route !== null && 'path' in route) {
    const path = (route as { path: unknown }).path;
    if (typeof path === 'string') {
      return path;
    }
  }
  return 'unknown';
}

const DATABASE_URL_PATTERN = /\b(?:postgres(?:ql)?|mysql|redis|mongodb(?:\+srv)?):\/\/[^\s"'<>]+/gi;
const URL_WITH_PASSWORD_PATTERN = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>/@]*@[^\s"'<>]+/gi;
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

/** Hides connection strings, URLs with a password and email addresses (AC-5). */
export function redactText(text: string): string {
  return text
    .replace(DATABASE_URL_PATTERN, REDACTED)
    .replace(URL_WITH_PASSWORD_PATTERN, REDACTED)
    .replace(EMAIL_PATTERN, REDACTED);
}

/** The parts of a Sentry event this file reads or removes. */
export type ScrubbableEvent = {
  message?: string;
  exception?: { values?: Array<{ type?: string; value?: string }> };
  request?: unknown;
  user?: unknown;
  breadcrumbs?: unknown;
  transaction?: string;
  tags?: Record<string, unknown>;
};

/**
 * Last step before a report leaves the server (AC-5, AC-7): drops request
 * data, the user, breadcrumbs (they echo log lines) and the raw transaction
 * name (it can hold a real path), and redacts every message.
 */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  const scrubbed = { ...event };
  delete scrubbed.request;
  delete scrubbed.user;
  delete scrubbed.breadcrumbs;
  delete scrubbed.transaction;

  if (scrubbed.message !== undefined) {
    scrubbed.message = redactText(scrubbed.message);
  }
  if (scrubbed.exception?.values !== undefined) {
    scrubbed.exception = {
      ...scrubbed.exception,
      values: scrubbed.exception.values.map((value) =>
        value.value === undefined ? value : { ...value, value: redactText(value.value) },
      ),
    };
  }
  return scrubbed;
}

/** Sentry start options: no personal data, no tracing, every event scrubbed. */
export function buildInitOptions(settings: ReportingSettings) {
  return {
    ...settings,
    sendDefaultPii: false,
    // Local variables can hold a customer's details; never send them.
    includeLocalVariables: false,
    beforeSend: scrubEvent,
    beforeBreadcrumb: (): null => null,
  };
}
