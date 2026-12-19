import { createdByWhere, UNKNOWN_CREATOR } from './created-by.logic.js';

/**
 * M3-11 AC-3, AC-4: the "Added by" filter of the four content lists. Ids pick
 * people; `unknown` picks items added before the change (no creator).
 */

const ANA = '11111111-1111-4111-8111-111111111111';
const BILAL = '22222222-2222-4222-8222-222222222222';

describe('createdByWhere (M3-11)', () => {
  it('is no filter when no value is sent, whatever the mode', () => {
    expect(createdByWhere(undefined, undefined)).toBeNull();
    expect(createdByWhere([], 'exclude')).toBeNull();
  });

  it('AC-3 includes items added by any of the people', () => {
    expect(createdByWhere([ANA, BILAL, ANA], undefined)).toEqual({
      createdById: { in: [ANA, BILAL] },
    });
  });

  it('AC-4 includes items with no creator, alone or with people', () => {
    expect(UNKNOWN_CREATOR).toBe('unknown');
    expect(createdByWhere(['unknown'], 'include')).toEqual({ createdById: null });
    expect(createdByWhere([ANA, 'unknown'], 'include')).toEqual({
      OR: [{ createdById: { in: [ANA] } }, { createdById: null }],
    });
  });

  it('AC-3 exclude keeps everyone else, including items with no creator', () => {
    expect(createdByWhere([ANA], 'exclude')).toEqual({
      OR: [{ createdById: { notIn: [ANA] } }, { createdById: null }],
    });
  });

  it('AC-4 exclude of unknown keeps only items with a creator', () => {
    expect(createdByWhere(['unknown'], 'exclude')).toEqual({ createdById: { not: null } });
    expect(createdByWhere([ANA, 'unknown'], 'exclude')).toEqual({
      createdById: { notIn: [ANA], not: null },
    });
  });
});
