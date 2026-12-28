/**
 * How large a JSON request may be (M9-12). Only the staff quotation routes
 * take more than Express's normal 100 KB: a plan of 31 long days needs it.
 */
export const QUOTATION_BODY_LIMIT = '1mb';

const LARGE_JSON_PATH = /^\/api\/v1\/admin\/quotations(?:[/?]|$)/i;
const JSON_TYPE = /^application\/json\s*(?:;|$)/i;

/** True for JSON sent to `/api/v1/admin/quotations` or a route below it. */
export function isLargeJsonRequest(url: string, contentType: string | undefined): boolean {
  return JSON_TYPE.test(contentType ?? '') && LARGE_JSON_PATH.test(url);
}
