import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { EXERCISE_BY_ID, EXERCISE_LIBRARY, getExercisesByCategory } from '../data/exercises';

describe('Modular Exercise Library (Unit)', () => {
  it('auto-discovers every self-contained exercise file in src/data/exercises/', () => {
    const dir = path.resolve(process.cwd(), 'src/data/exercises');
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.ts') && f !== 'index.ts');

    expect(files.length).toBeGreaterThanOrEqual(15);
    expect(EXERCISE_LIBRARY.length).toBe(files.length);
  });

  it('contains bodyweight focus, walking & running cardio, and weighted exercises', () => {
    const bodyweight = getExercisesByCategory('bodyweight');
    const cardio = getExercisesByCategory('cardio');
    const weights = getExercisesByCategory('weights');

    expect(bodyweight.length).toBeGreaterThan(weights.length);
    expect(bodyweight.length).toBeGreaterThanOrEqual(10);
    expect(cardio.some((c) => c.id === 'brisk-walking')).toBe(true);
    expect(cardio.some((c) => c.id === 'distance-running' || c.id === 'jogging')).toBe(true);
    expect(weights.length).toBeGreaterThanOrEqual(3);
  });

  it('validates every exercise has valid difficulty (1-5), video guide, form cues, and sane targets', () => {
    const seenIds = new Set<string>();

    for (const ex of EXERCISE_LIBRARY) {
      expect(seenIds.has(ex.id)).toBe(false);
      seenIds.add(ex.id);
      expect(EXERCISE_BY_ID[ex.id]).toBe(ex);

      expect(ex.name.length).toBeGreaterThan(2);
      expect(ex.difficulty).toBeGreaterThanOrEqual(1);
      expect(ex.difficulty).toBeLessThanOrEqual(5);
      expect(ex.baseTarget).toBeGreaterThanOrEqual(ex.minTarget);
      expect(ex.baseTarget).toBeLessThanOrEqual(ex.maxTarget);
      expect(ex.xpReward).toBeGreaterThan(0);
      expect(ex.formCues.length).toBeGreaterThanOrEqual(3);
      expect(ex.videoGuide.youtubeId.length).toBeGreaterThanOrEqual(6);
      expect(ex.videoGuide.title.length).toBeGreaterThan(3);
    }
  });
});
