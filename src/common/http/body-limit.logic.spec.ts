import { isLargeJsonRequest } from './body-limit.logic.js';

describe('request size limit (M9-12 AC-5, AC-6)', () => {
  const json = 'application/json; charset=utf-8';

  it('gives the larger limit to JSON sent to the staff quotation routes', () => {
    expect(isLargeJsonRequest('/api/v1/admin/quotations', json)).toBe(true);
    expect(isLargeJsonRequest('/api/v1/admin/quotations/some-id?x=1', json)).toBe(true);
    expect(isLargeJsonRequest('/API/v1/Admin/Quotations/', 'Application/JSON')).toBe(true);
  });

  it('leaves every other request on the normal limit', () => {
    expect(isLargeJsonRequest('/api/v1/admin/quotations-other', json)).toBe(false);
    expect(isLargeJsonRequest('/api/v1/admin/leads', json)).toBe(false);
    expect(isLargeJsonRequest('/api/v1/admin/leads?next=/api/v1/admin/quotations', json)).toBe(
      false,
    );
    expect(isLargeJsonRequest('/api/v1/admin/quotations', 'text/plain')).toBe(false);
    expect(isLargeJsonRequest('/api/v1/admin/quotations', undefined)).toBe(false);
  });
});
