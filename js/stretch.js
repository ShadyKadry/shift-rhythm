// Guided stretching routines. Pure data + timing helpers, no DOM.
// Gentle, general-purpose stretches; nothing should hurt. Stop if it does.

const s = (name, seconds, cue) => ({ name, seconds, cue });

export const ROUTINES = [
  {
    id: 'desk',
    name: 'At the desk',
    note: 'No floor needed. Good on a shift break.',
    steps: [
      s('Neck side stretch, left', 30, 'Ear towards shoulder, shoulders down. Breathe slowly.'),
      s('Neck side stretch, right', 30, 'Other side. No bouncing.'),
      s('Shoulder rolls', 30, 'Big slow circles backwards, then forwards.'),
      s('Chest opener', 40, 'Hands clasped behind you, lift the chest, squeeze shoulder blades.'),
      s('Wrist and forearm stretch', 40, 'Arm straight, palm out, gently pull fingers back. Switch halfway.'),
      s('Seated spinal twist', 50, 'Sit tall, turn to one side holding the chair. Switch halfway.'),
      s('Standing hamstring stretch', 40, 'Heel on the floor in front, hinge at the hips. Switch halfway.'),
      s('Calf stretch against the wall', 40, 'Back heel down, lean in. Switch halfway.'),
    ],
  },
  {
    id: 'winddown',
    name: 'Wind-down',
    note: 'Slow and calming, on the floor. Fits your wind-down time.',
    steps: [
      s('Child’s pose', 90, 'Knees wide, arms forward, long slow exhales.'),
      s('Cat–cow', 60, 'Slowly round and arch the back with the breath.'),
      s('Hip flexor lunge, left', 45, 'Back knee down, hips forward, tall chest.'),
      s('Hip flexor lunge, right', 45, 'Other side.'),
      s('Figure-4 glute stretch, left', 45, 'On your back, ankle over knee, pull the leg in.'),
      s('Figure-4 glute stretch, right', 45, 'Other side.'),
      s('Lying spinal twist, left', 45, 'Knees to one side, shoulders stay down.'),
      s('Lying spinal twist, right', 45, 'Other side.'),
      s('Legs up the wall', 180, 'Or just lie flat. Eyes closed, breathe out longer than in.'),
    ],
  },
  {
    id: 'full',
    name: 'Full body',
    note: 'For days off. Standing and floor.',
    steps: [
      s('Shoulder rolls', 30, 'Big slow circles.'),
      s('Neck side stretch, left', 30, 'Ear towards shoulder.'),
      s('Neck side stretch, right', 30, 'Other side.'),
      s('Chest opener', 45, 'Hands behind, lift the chest.'),
      s('Standing side bend', 60, 'Arm overhead, lean to the side. Switch halfway.'),
      s('Forward fold', 60, 'Soft knees, let the head hang.'),
      s('Hip flexor lunge, left', 60, 'Back knee down, hips forward.'),
      s('Hip flexor lunge, right', 60, 'Other side.'),
      s('Hamstring stretch, seated', 60, 'Legs long, hinge from the hips.'),
      s('Figure-4 glute stretch, left', 60, 'On your back, ankle over knee.'),
      s('Figure-4 glute stretch, right', 60, 'Other side.'),
      s('Cat–cow', 60, 'Move with the breath.'),
      s('Child’s pose', 60, 'Rest and breathe.'),
      s('Lying spinal twist', 90, 'Switch sides halfway.'),
      s('Calf stretch', 60, 'Against the wall. Switch halfway.'),
      s('Lie still', 75, 'Done. Notice how it feels.'),
    ],
  },
];

export const totalSeconds = (routine) => routine.steps.reduce((sum, st) => sum + st.seconds, 0);

/** Where you are `elapsed` seconds in: { index, remaining, done }. */
export function stepAt(routine, elapsed) {
  let t = elapsed;
  for (let i = 0; i < routine.steps.length; i++) {
    if (t < routine.steps[i].seconds) return { index: i, remaining: routine.steps[i].seconds - t, done: false };
    t -= routine.steps[i].seconds;
  }
  return { index: routine.steps.length - 1, remaining: 0, done: true };
}
