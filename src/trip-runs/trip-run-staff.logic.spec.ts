import { canBeOnRun, planStaffChange } from './trip-run-staff.logic.js';

const BILAL = 'bilal-id';
const OMAR = 'omar-id';
const SANA = 'sana-id';

describe('M6-01b trip run staff rules', () => {
  it('AC-2 replacing the list adds the new people and removes the missing ones', () => {
    expect(planStaffChange([BILAL, OMAR], [OMAR, SANA])).toEqual({ add: [SANA], remove: [BILAL] });
    expect(planStaffChange([BILAL, OMAR], [])).toEqual({ add: [], remove: [BILAL, OMAR] });
    expect(planStaffChange([], [BILAL])).toEqual({ add: [BILAL], remove: [] });
    expect(planStaffChange([BILAL], [BILAL])).toEqual({ add: [], remove: [] });
  });

  it('AC-3 only active operations users can be put on a run', () => {
    expect(canBeOnRun({ role: 'operations', isActive: true })).toBe(true);
    expect(canBeOnRun({ role: 'operations', isActive: false })).toBe(false);
    expect(canBeOnRun({ role: 'accounts', isActive: true })).toBe(false);
    expect(canBeOnRun({ role: 'super_admin', isActive: true })).toBe(false);
  });
});
