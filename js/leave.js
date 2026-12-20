// Urlaub balance: yearly leave days, used and planned U days on the roster. Pure.

export const VACATION_CODE = 'U';

/**
 * { allowance, used, planned, left, over } for the year of `today`.
 * used = U days up to today, planned = U days after today (both this year).
 */
export function leaveBalance(roster, settings, today) {
  const year = today.slice(0, 4);
  const allowance = (Number(settings?.leaveDays) || 0) + (settings?.leaveCarriedYear === year ? Number(settings?.leaveCarried) || 0 : 0);
  let used = 0;
  let planned = 0;
  for (const [iso, code] of Object.entries(roster || {})) {
    if (code !== VACATION_CODE || !iso.startsWith(year)) continue;
    if (iso <= today) used += 1; else planned += 1;
  }
  const left = allowance - used - planned;
  return { year, allowance, used, planned, left, over: left < 0 };
}
