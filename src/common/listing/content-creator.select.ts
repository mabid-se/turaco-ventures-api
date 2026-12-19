/**
 * M3-11: how the four content modules read "who added it" and the list of
 * people for the filter. Kept in one place so the four stay alike.
 */

export const CREATOR_SELECT = { select: { id: true, name: true } } as const;

export const CREATOR_ORDER = [{ name: 'asc' }, { id: 'asc' }] as const;
