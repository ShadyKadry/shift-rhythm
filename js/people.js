// "Friend radar": who you haven't seen in a while. Pure functions, no DOM.

import { daysBetween } from './dates.js';

/** { since, dueIn, status } where status is never | overdue | soon | ok. */
export function dueInfo(person, todayIso) {
  if (!person.lastContact) return { since: null, dueIn: 0, status: 'never' };
  const since = daysBetween(person.lastContact, todayIso);
  const dueIn = person.everyDays - since;
  const status = dueIn < 0 ? 'overdue' : dueIn <= 2 ? 'soon' : 'ok';
  return { since, dueIn, status };
}

/** Never-contacted first, then the most overdue. */
export function sortByDue(people, todayIso) {
  return [...people].sort((a, b) => {
    const da = dueInfo(a, todayIso);
    const db = dueInfo(b, todayIso);
    if (da.status === 'never' && db.status !== 'never') return -1;
    if (db.status === 'never' && da.status !== 'never') return 1;
    return da.dueIn - db.dueIn;
  });
}

/** Records a contact on `iso`, keeping the latest 30 dates. */
export function logContact(person, iso) {
  const contacts = [...new Set([iso, ...(person.contacts || [])])].sort().reverse().slice(0, 30);
  return { ...person, contacts, lastContact: contacts[0] };
}
