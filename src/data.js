export const upperExercises = [
  ['Single-Arm Triceps Extension', 1, '22.5', '8'],
  ['Overhead Triceps Extension', 1, '37.5', '7'],
  ['T-Bar Row', 1, '80', '8'],
  ['T-Bar Row — Lats', 1, '70', '9'],
  ['Seated Smith Shoulder Press', 1, '102.5', '6'],
  ['Smith Incline Bench Press', 1, '105', '5'],
  ['Smith Shrug', 1, '140', '8'],
  ['Cable Lateral Raise', 1, '23', '8'],
  ['Machine Lat Pulldown', 1, '86', '7'],
  ['Nautilus Chest Press', 1, '91', '6'],
  ['Machine Crunch', 2, '75', '10'],
];

export const lowerExercises = [
  ['Barbell Preacher Curl', 2, '37.5', '5'],
  ['Reverse Curl Cuffs', 2, '79', '8'],
  ['Smith Split Squat', 1, '85', '7'],
  ['Nautilus Hip Thrust', 1, '140', '8'],
  ['Good Girl Machine', 1, '82', '5'],
  ['Single-Leg Extension', 1, '74', '6'],
  ['Hack Squat', 1, '130', '7'],
  ['Barbell Romanian Deadlift', 1, '130', '9'],
  ['Lying Leg Curl', 1, '54', '5'],
  ['Calf Press — Leg Press', 2, '70', '9'],
];

const toExercise = ([name, count, kg, reps], index) => ({
  id: `${name}-${index}`,
  name,
  note: index === 0 ? 'Controlled negative. Earn the next rep.' : '',
  rest: 180,
  sets: Array.from({ length: count }, (_, setIndex) => ({
    id: `${name}-${index}-${setIndex}`,
    type: 'W',
    previous: `${kg} kg × ${reps}`,
    kg,
    reps,
    rir: 0,
    done: false,
  })),
});

export const templates = [
  {
    id: 'upper',
    name: 'MYTHICAL BEAST SLAYER',
    subtitle: 'Upper body · 12 sets',
    god: 'UPPER RITUAL',
    quote: 'Command the weight.',
    exercises: upperExercises.map(toExercise),
  },
  {
    id: 'lower',
    name: 'TITAN CHAINBREAKER',
    subtitle: 'Lower body · 13 sets',
    god: 'LOWER RITUAL',
    quote: 'Carry what breaks others.',
    exercises: lowerExercises.map(toExercise),
  },
];

export const seedHistory = [
  {
    id: 'h1', name: 'TITAN CHAINBREAKER', date: '20 Dec', day: 'Sunday', duration: '50m', volume: '7,259 kg', prs: 5,
    exercises: [
      ['2×', 'Reverse Curl Cuffs', '79 kg × 8'], ['1×', 'Romanian Deadlift', '130 kg × 9'],
      ['1×', 'Single-Leg Extension', '74 kg × 6'], ['1×', 'Good Girl Machine', '82 kg × 5'],
      ['1×', 'Hack Squat', '130 kg × 7'], ['1×', 'Lying Leg Curl', '54 kg × 5'], ['2×', 'Calf Press', '70 kg × 9'],
    ],
  },
  {
    id: 'h2', name: 'MYTHICAL BEAST SLAYER', date: '19 Dec', day: 'Saturday', duration: '1h 03m', volume: '4,596 kg', prs: 3,
    exercises: [
      ['1×', 'Preacher Curl', '37.5 kg × 5'], ['1×', 'Smith Shoulder Press', '102.5 kg × 6'],
      ['1×', 'T-Bar Row', '80 kg × 8'], ['1×', 'Incline Bench Press', '105 kg × 5'],
      ['1×', 'Cable Lateral Raise', '23 kg × 8'],
    ],
  },
];
