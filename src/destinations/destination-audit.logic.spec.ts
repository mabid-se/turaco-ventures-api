import { describeDestinationChange } from './destination-audit.logic.js';

describe('describeDestinationChange', () => {
  it('lists changed field names only, never values', () => {
    expect(
      describeDestinationChange(
        { name: 'Hunza', region: 'punjab', summary: 'old' },
        { name: 'Hunza Valley', region: 'gilgit_baltistan', summary: 'new' },
      ),
    ).toEqual(['name', 'region', 'summary']);
  });

  it('compares lists by their content and ignores fields it does not track', () => {
    const before = { travelTips: ['Carry cash'], seasonMonths: ['best'], other: 1 };
    const after = { travelTips: ['Carry cash'], seasonMonths: ['closed'], other: 2 };

    expect(describeDestinationChange(before, after)).toEqual(['seasonMonths']);
  });
});
