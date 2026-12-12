import * as Sentry from '@sentry/node';
import {
  buildInitOptions,
  buildRequestTags,
  shouldReportStatus,
  type ReportingSettings,
  type RequestErrorContext,
} from './monitoring.logic.js';

/**
 * The only file that talks to Sentry (spec M7-04). `main.ts` starts it once;
 * the error filter reports through it. Until it is started (local runs, tests,
 * CI without a DSN) every call does nothing.
 */
let started = false;

/** Starts Sentry when settings are given. Returns whether reporting is on. */
export function startErrorReporting(settings: ReportingSettings | null): boolean {
  if (settings === null) {
    return false;
  }
  Sentry.init(buildInitOptions(settings));
  started = true;
  return true;
}

/** For tests: turn reporting back off. */
export function stopErrorReporting(): void {
  started = false;
}

/**
 * Sends one report for a failed request (AC-2). A Sentry failure is swallowed:
 * a report must never change or delay the answer.
 */
export function reportRequestError(error: unknown, context: RequestErrorContext): void {
  if (!started || !shouldReportStatus(context.status)) {
    return;
  }
  try {
    Sentry.captureException(error, { tags: buildRequestTags(context) });
  } catch {
    // Reporting is best effort; the Render log already has the stack line.
  }
}
