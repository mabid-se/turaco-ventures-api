import { MAX_REQUEST_ID_LENGTH, resolveRequestId } from './request-id.logic.js';

const generate = () => 'generated-id';

describe('request id resolution (pure)', () => {
  it('keeps a safe id sent by the client so one trace spans both sides', () => {
    expect(resolveRequestId('trace-abc_123:4', generate)).toBe('trace-abc_123:4');
  });

  it('generates a new id when the client sends none', () => {
    expect(resolveRequestId(undefined, generate)).toBe('generated-id');
  });

  it('generates a new id for a blank value', () => {
    expect(resolveRequestId('   ', generate)).toBe('generated-id');
  });

  it('rejects newlines and unsafe characters so logs cannot be forged', () => {
    expect(resolveRequestId('trace\nfake 200 OK', generate)).toBe('generated-id');
    expect(resolveRequestId('trace id with spaces', generate)).toBe('generated-id');
    expect(resolveRequestId('<script>', generate)).toBe('generated-id');
  });

  it('rejects ids longer than the limit', () => {
    expect(resolveRequestId('a'.repeat(MAX_REQUEST_ID_LENGTH + 1), generate)).toBe('generated-id');
    expect(resolveRequestId('a'.repeat(MAX_REQUEST_ID_LENGTH), generate)).toHaveLength(
      MAX_REQUEST_ID_LENGTH,
    );
  });

  it('accepts repeated headers resolved by Node as an array', () => {
    expect(resolveRequestId(['trace-first', 'trace-second'], generate)).toBe('trace-first');
  });
});
