import { shouldExposeAuthDocs } from './auth.logic.js';

describe('shouldExposeAuthDocs', () => {
  it('exposes the schema in development', () => {
    expect(shouldExposeAuthDocs('development')).toBe(true);
  });

  it('exposes the schema in test so the HTTP tests can check it', () => {
    expect(shouldExposeAuthDocs('test')).toBe(true);
  });

  it('hides the schema in production', () => {
    expect(shouldExposeAuthDocs('production')).toBe(false);
  });
});
