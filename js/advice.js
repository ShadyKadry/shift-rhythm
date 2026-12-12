// Turns sleep check-in stats into concrete, one-tap settings suggestions.
// Pure functions, no DOM. Conservative on purpose: needs several nights of
// data, changes one setting by 30 minutes, and has caps.

import { fmtDuration } from './dates.js';
import { shiftWindow, POST_NIGHT_UNWIND } from './planner.js';

const MIN_NIGHTS_GROUP = 3;
const MIN_NIGHTS_TOTAL = 5;
const CAPS = { unwind: 150, sleepNeed: 540, windDown: 120 };

/**
 * @param summary  result of checkins.summarize()
 * @param settings state.settings
 * @param templates state.templates, so unwind advice can target one shift type
 * @returns [{ id, text, patch?, template? }]: patch is a partial settings object,
 *          or, when template (a shift code) is set, a partial shift type
 */
export function adviseSleep(summary, settings, now = Date.now(), templates = []) {
  const all = rawAdvice(summary, settings, templates);
  // After applying a suggestion, give it a week of new nights before suggesting it again.
  const applied = settings.adviceApplied || {};
  return all.filter((a) => !(applied[a.id] > now - 7 * 86_400_000));
}

function rawAdvice(summary, settings, templates) {
  const out = [];
  const worst = summary.byShift?.[0];

  // Unwind after a specific shift type changes only that type; after days off, the global setting.
  // Days off have no "getting home" to unwind from, so no unwind advice for them.
  const tpl = worst && templates.find((t) => t.code === worst.code);
  const isNight = Boolean(tpl?.start && tpl?.end) && shiftWindow(tpl, '2027-01-04').kind === 'night';
  const unwindNow = tpl?.unwind ?? (isNight ? POST_NIGHT_UNWIND : settings.unwind);
  if (worst && worst.code !== 'off' && worst.count >= MIN_NIGHTS_GROUP && worst.fellAsleep >= 40 && unwindNow < CAPS.unwind) {
    const next = Math.min(CAPS.unwind, unwindNow + 30);
    out.push({
      id: tpl ? `unwind-${tpl.code}` : 'unwind',
      ...(tpl ? { template: tpl.code } : {}),
      text: `After ${worst.name.toLowerCase() === 'day off' ? 'days off' : `${worst.name} shifts`} it takes you ~${Math.round(worst.fellAsleep)} min to fall asleep. More time between getting home and bed usually helps: ${unwindNow} → ${next} min${tpl ? ` (after ${tpl.name} shifts only)` : ''}.`,
      patch: { unwind: next },
    });
  }

  if (summary.count >= MIN_NIGHTS_TOTAL && summary.snoozeRate >= 0.5 && settings.sleepNeed < CAPS.sleepNeed) {
    const next = Math.min(CAPS.sleepNeed, settings.sleepNeed + 30);
    out.push({
      id: 'sleepNeed',
      text: `You snooze on ${Math.round(summary.snoozeRate * 100)}% of mornings, a sign the plan gives you too little sleep. Sleep need ${fmtDuration(settings.sleepNeed)} → ${fmtDuration(next)}.`,
      patch: { sleepNeed: next },
    });
  }

  const planned = settings.sleepNeed / 60;
  if (summary.count >= MIN_NIGHTS_TOTAL && summary.hours !== null && summary.hours < planned - 0.75 && settings.windDown < CAPS.windDown) {
    const next = Math.min(CAPS.windDown, settings.windDown + 30);
    out.push({
      id: 'windDown',
      text: `You're getting ${summary.hours.toFixed(1)}h on average against a plan of ${fmtDuration(settings.sleepNeed)}. Start winding down earlier: ${settings.windDown} → ${next} min.`,
      patch: { windDown: next },
    });
  }

  // Only praise when no shift type is dragging sleep down.
  const weakGroup = (summary.byShift || []).some((g) => g.count >= 2 && g.quality < 3);
  if (!out.length && !weakGroup && summary.count >= 7 && summary.quality >= 4 && summary.fellAsleep <= 20) {
    out.push({ id: 'good', text: 'Sleep looks good: quality 4+ and falling asleep within 20 minutes. Keep the current rules.' });
  }
  return out;
}
