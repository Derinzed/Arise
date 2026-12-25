import type { ExerciseCategory, ExerciseDefinition } from '../../types/arise';

// Auto-discovers every self-contained exercise module in this directory.
// Horizontal expansion: add a new `<exercise-name>.ts` file exporting a default ExerciseDefinition
// and it is automatically registered across the library, quest generator, and quest editor.
const modules = import.meta.glob<{ default: ExerciseDefinition }>('./*.ts', {
  eager: true,
});

export const EXERCISE_LIBRARY: ExerciseDefinition[] = Object.entries(modules)
  .filter(([filePath]) => !filePath.endsWith('/index.ts') && !filePath.endsWith('index.ts'))
  .map(([, mod]) => mod.default)
  .filter((item): item is ExerciseDefinition => Boolean(item && item.id))
  .sort((a, b) => {
    const catOrder: Record<ExerciseCategory, number> = {
      bodyweight: 0,
      cardio: 1,
      weights: 2,
    };
    if (catOrder[a.category] !== catOrder[b.category]) {
      return catOrder[a.category] - catOrder[b.category];
    }
    if (a.difficulty !== b.difficulty) {
      return a.difficulty - b.difficulty;
    }
    return a.name.localeCompare(b.name);
  });

export const EXERCISE_BY_ID: Record<string, ExerciseDefinition> = Object.fromEntries(
  EXERCISE_LIBRARY.map((exercise) => [exercise.id, exercise])
);

export function getExerciseById(id: string): ExerciseDefinition | undefined {
  return EXERCISE_BY_ID[id];
}

export function getExercisesByCategory(category: ExerciseCategory | 'all'): ExerciseDefinition[] {
  if (category === 'all') return EXERCISE_LIBRARY;
  return EXERCISE_LIBRARY.filter((ex) => ex.category === category);
}
