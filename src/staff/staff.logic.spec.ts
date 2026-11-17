import type { Role } from '../auth/permissions.js';
import {
  ACCOUNT_EXISTS_MESSAGE,
  INVITE_EXPIRED_MESSAGE,
  INVITE_INVALID_MESSAGE,
  INVITE_TTL_DAYS,
  LAST_SUPER_ADMIN_MESSAGE,
  SELF_CHANGE_MESSAGE,
  STAFF_NOT_FOUND_MESSAGE,
  buildInviteUrl,
  checkStaffChange,
  inviteEmailText,
  inviteExpiry,
  inviteStatus,
  losesLeadEligibility,
  normalizeEmail,
  unassignNoteText,
  type StaffChangeInput,
} from './staff.logic.js';

const NOW = new Date('2026-11-11T09:30:00.000Z');
const SEVEN_DAYS_LATER = new Date('2026-11-18T09:30:00.000Z');

describe('staff invite logic (pure)', () => {
  it('inviteExpiry is 7 days after now', () => {
    expect(INVITE_TTL_DAYS).toBe(7);
    expect(inviteExpiry(NOW).toISOString()).toBe(SEVEN_DAYS_LATER.toISOString());
  });

  it('normalizeEmail trims and lowercases the address', () => {
    expect(normalizeEmail('  Ayesha@Example.COM ')).toBe('ayesha@example.com');
  });

  it('buildInviteUrl joins the web origin and the token', () => {
    expect(buildInviteUrl('https://turacoventures.vercel.app', 'abc123')).toBe(
      'https://turacoventures.vercel.app/accept-invite?token=abc123',
    );
  });

  it('inviteEmailText shows the expiry as May 12th, 2026', () => {
    const text = inviteEmailText({
      inviteUrl: 'https://turacoventures.vercel.app/accept-invite?token=abc123',
      expiresAt: new Date('2026-05-12T09:30:00.000Z'),
    });

    expect(text).toContain('https://turacoventures.vercel.app/accept-invite?token=abc123');
    expect(text).toContain('May 12th, 2026');
  });

  it('inviteStatus returns pending, expired, accepted or revoked', () => {
    const cases = [
      {
        name: 'pending',
        invite: { acceptedAt: null, revokedAt: null, expiresAt: new Date(NOW.getTime() + 1) },
        expected: 'pending',
      },
      {
        name: 'expired exactly now',
        invite: { acceptedAt: null, revokedAt: null, expiresAt: NOW },
        expected: 'expired',
      },
      {
        name: 'expired earlier',
        invite: {
          acceptedAt: null,
          revokedAt: null,
          expiresAt: new Date(NOW.getTime() - 60_000),
        },
        expected: 'expired',
      },
      {
        name: 'accepted wins over everything',
        invite: { acceptedAt: NOW, revokedAt: NOW, expiresAt: NOW },
        expected: 'accepted',
      },
      {
        name: 'revoked',
        invite: { acceptedAt: null, revokedAt: NOW, expiresAt: SEVEN_DAYS_LATER },
        expected: 'revoked',
      },
    ] as const;

    for (const testCase of cases) {
      expect({ name: testCase.name, status: inviteStatus(testCase.invite, NOW) }).toEqual({
        name: testCase.name,
        status: testCase.expected,
      });
    }
  });

  it('checkStaffChange refuses self change, last super admin and customer targets', () => {
    const base: StaffChangeInput = {
      targetId: 'target-id',
      actorId: 'actor-id',
      targetRole: 'sales',
      targetIsActive: true,
      requestedRole: 'operations',
      activeSuperAdminCount: 2,
    };

    const cases: Array<{ name: string; input: StaffChangeInput; expected: string | null }> = [
      {
        name: 'customer target is not staff',
        input: { ...base, targetRole: 'customer' },
        expected: STAFF_NOT_FOUND_MESSAGE,
      },
      {
        name: 'self role change',
        input: { ...base, targetId: 'actor-id', targetRole: 'super_admin', requestedRole: 'sales' },
        expected: SELF_CHANGE_MESSAGE,
      },
      {
        name: 'self deactivation',
        input: {
          ...base,
          targetId: 'actor-id',
          requestedIsActive: false,
          requestedRole: undefined,
        },
        expected: SELF_CHANGE_MESSAGE,
      },
      {
        name: 'self with the same role is a no-op',
        input: { ...base, targetId: 'actor-id', targetRole: 'sales', requestedRole: 'sales' },
        expected: null,
      },
      {
        name: 'self with isActive true is a no-op',
        input: { ...base, targetId: 'actor-id', requestedIsActive: true, requestedRole: undefined },
        expected: null,
      },
      {
        name: 'last active super admin demoted',
        input: {
          ...base,
          targetRole: 'super_admin',
          requestedRole: 'sales',
          activeSuperAdminCount: 1,
        },
        expected: LAST_SUPER_ADMIN_MESSAGE,
      },
      {
        name: 'last active super admin deactivated',
        input: {
          ...base,
          targetRole: 'super_admin',
          requestedRole: undefined,
          requestedIsActive: false,
          activeSuperAdminCount: 1,
        },
        expected: LAST_SUPER_ADMIN_MESSAGE,
      },
      {
        name: 'super admin demoted while another stays active',
        input: {
          ...base,
          targetRole: 'super_admin',
          requestedRole: 'sales',
          activeSuperAdminCount: 2,
        },
        expected: null,
      },
      {
        name: 'ordinary staff member deactivated',
        input: { ...base, requestedRole: undefined, requestedIsActive: false },
        expected: null,
      },
      {
        name: 'inactive staff member promoted',
        input: {
          ...base,
          targetIsActive: false,
          requestedIsActive: true,
          requestedRole: undefined,
        },
        expected: null,
      },
    ];

    for (const testCase of cases) {
      const result = checkStaffChange(testCase.input);
      expect({
        name: testCase.name,
        message: result === null ? null : result.message,
      }).toEqual({ name: testCase.name, message: testCase.expected });
    }
  });

  it('checkStaffChange returns the matching HTTP status for each refusal', () => {
    expect(
      checkStaffChange({
        targetId: 'target-id',
        actorId: 'actor-id',
        targetRole: 'customer',
        targetIsActive: true,
        activeSuperAdminCount: 2,
      })?.status,
    ).toBe(404);

    expect(
      checkStaffChange({
        targetId: 'actor-id',
        actorId: 'actor-id',
        targetRole: 'super_admin',
        targetIsActive: true,
        requestedIsActive: false,
        activeSuperAdminCount: 2,
      })?.status,
    ).toBe(409);
  });

  it('keeps the fixed messages the API documents', () => {
    expect(INVITE_INVALID_MESSAGE).toBe('This invite link is not valid');
    expect(INVITE_EXPIRED_MESSAGE).toBe('This invite has expired. Ask for a new one.');
    expect(ACCOUNT_EXISTS_MESSAGE).toBe('An account with this email already exists');
  });

  it('losesLeadEligibility is true for deactivation and for a move to operations or accounts', () => {
    const activeSales = { targetRole: 'sales' as Role, targetIsActive: true };

    expect(losesLeadEligibility({ ...activeSales, requestedIsActive: false })).toBe(true);
    expect(losesLeadEligibility({ ...activeSales, requestedRole: 'operations' })).toBe(true);
    expect(losesLeadEligibility({ ...activeSales, requestedRole: 'accounts' })).toBe(true);

    // Moving between assignable roles, or not changing anything, keeps the leads.
    expect(losesLeadEligibility({ ...activeSales, requestedRole: 'admin' })).toBe(false);
    expect(losesLeadEligibility({ ...activeSales, requestedRole: 'sales' })).toBe(false);
    expect(losesLeadEligibility({ ...activeSales, requestedIsActive: true })).toBe(false);
    expect(
      losesLeadEligibility({ targetRole: 'admin', targetIsActive: true, requestedRole: 'sales' }),
    ).toBe(false);

    // A person who already cannot hold leads loses nothing.
    expect(
      losesLeadEligibility({
        targetRole: 'operations',
        targetIsActive: true,
        requestedIsActive: false,
      }),
    ).toBe(false);
    expect(
      losesLeadEligibility({
        targetRole: 'sales',
        targetIsActive: false,
        requestedRole: 'sales',
      }),
    ).toBe(false);
  });

  it('unassignNoteText names the person and the reason, with the role as a label', () => {
    expect(unassignNoteText('Ayesha Khan', { kind: 'deactivated' })).toBe(
      'Unassigned from Ayesha Khan (deactivated)',
    );
    expect(unassignNoteText('Ayesha Khan', { kind: 'role', role: 'operations' })).toBe(
      'Unassigned from Ayesha Khan (role changed to Operations)',
    );
    expect(unassignNoteText('Bilal Ahmed', { kind: 'role', role: 'accounts' })).toBe(
      'Unassigned from Bilal Ahmed (role changed to Accounts)',
    );
  });
});
