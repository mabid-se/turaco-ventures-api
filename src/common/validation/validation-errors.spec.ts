import { toFieldErrors } from './validation-errors.js';

describe('validation error mapping (pure)', () => {
  it('maps one constraint to one field entry', () => {
    expect(
      toFieldErrors([
        { property: 'phone', constraints: { isNotEmpty: 'phone should not be empty' } },
      ]),
    ).toEqual([{ field: 'phone', message: 'phone should not be empty' }]);
  });

  it('returns one entry per failed constraint on the same field', () => {
    const errors = toFieldErrors([
      {
        property: 'phone',
        constraints: {
          isNotEmpty: 'phone should not be empty',
          isString: 'phone must be a string',
        },
      },
    ]);

    expect(errors).toHaveLength(2);
    expect(errors.map((error) => error.field)).toEqual(['phone', 'phone']);
  });

  it('uses a dotted path for nested fields', () => {
    expect(
      toFieldErrors([
        {
          property: 'passengers',
          children: [
            { property: '0', children: [{ property: 'name', constraints: { isString: 'bad' } }] },
          ],
        },
      ]),
    ).toEqual([{ field: 'passengers.0.name', message: 'bad' }]);
  });

  it('ignores an error object with no constraints and no children', () => {
    expect(toFieldErrors([{ property: 'nickname' }])).toEqual([]);
  });
});
