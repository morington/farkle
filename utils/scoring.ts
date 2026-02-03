import { ScoringGroup, ScoringResult } from '../types';

// Calculate score and separate dice into logical groups
export const calculateScoringGroups = (diceValues: number[], diceIds?: number[]): ScoringResult => {
  let score = 0;
  // Working copies
  let availableValues = [...diceValues];
  // Map values to IDs if provided to track specific dice
  let availableIds = diceIds ? [...diceIds] : diceValues.map((_, i) => i); 
  
  const groups: ScoringGroup[] = [];

  // Helper to remove dice from available lists and record a group
  const consume = (vals: number[], description: string, groupScore: number) => {
    const consumedIds: number[] = [];
    // We must find and remove each value one by one to keep IDs synced
    // We iterate backwards or use findIndex to ensure we remove specific instances if duplicates exist,
    // though for simple values standard indexOf is fine as long as we splice.
    vals.forEach(v => {
      const idx = availableValues.indexOf(v);
      if (idx > -1) {
        availableValues.splice(idx, 1);
        if (availableIds.length > idx) {
           consumedIds.push(availableIds[idx]);
           availableIds.splice(idx, 1);
        }
      }
    });
    
    groups.push({
      dice: vals,
      score: groupScore,
      description,
      originalIds: consumedIds
    });
    score += groupScore;
  };

  // --- 1. Straights ---
  // Need to check subset presence without modifying until confirmed
  const counts: Record<number, number> = {};
  availableValues.forEach(val => counts[val] = (counts[val] || 0) + 1);

  // 1-6 (1500)
  if ([1,2,3,4,5,6].every(n => counts[n] >= 1)) {
    consume([1,2,3,4,5,6], 'Стрит 1-6', 1500);
    return { score, groups, leftoverDice: availableValues };
  }
  
  // 2-6 (750)
  // Re-check counts because consume modifies availableValues, but we returned above if 1-6 found.
  // Actually if 1-6 is not found, we check 2-6.
  if ([2,3,4,5,6].every(n => counts[n] >= 1)) {
     consume([2,3,4,5,6], 'Стрит 2-6', 750);
     // Update counts for subsequent checks
     availableValues.forEach(val => counts[val] = (counts[val] || 0) + 1); // Reset logic below handles this implicitly
  } else {
     // 1-5 (500)
     if ([1,2,3,4,5].every(n => counts[n] >= 1)) {
        consume([1,2,3,4,5], 'Стрит 1-5', 500);
     }
  }

  // --- 2. Twos (Special Multiplier Rule) ---
  // "2,2,2 + 2 etc applies only to twos"
  // 3x2=200, 4x2=400, 5x2=800, 6x2=1600
  const twosCount = availableValues.filter(v => v === 2).length;
  if (twosCount >= 3) {
     const val = 100 * Math.pow(2, twosCount - 2); // 3->200, 4->400, 5->800, 6->1600
     const diceToConsume = Array(twosCount).fill(2);
     consume(diceToConsume, `${twosCount}x Двойки`, val);
  }

  // --- 3. Triples for 3, 4, 6 ---
  // Only groups of 3 score. 4th, 5th die do not add to the group score (unless they form another triplet).
  [6, 4, 3].forEach(num => {
    const count = availableValues.filter(v => v === num).length;
    let sets = Math.floor(count / 3);
    while (sets > 0) {
       consume([num, num, num], `Тройка ${num}`, num * 100);
       sets--;
    }
  });

  // --- 4. Triples for 5 ---
  {
    const count = availableValues.filter(v => v === 5).length;
    let sets = Math.floor(count / 3);
    while (sets > 0) {
       consume([5, 5, 5], `Тройка 5`, 500);
       sets--;
    }
  }

  // --- 5. Triples for 1 ---
  {
    const count = availableValues.filter(v => v === 1).length;
    let sets = Math.floor(count / 3);
    while (sets > 0) {
       consume([1, 1, 1], `Тройка 1`, 1000);
       sets--;
    }
  }

  // --- 6. Singles (1s and 5s) ---
  // Handle remaining 1s
  while (availableValues.includes(1)) {
    consume([1], 'Единица', 100);
  }
  // Handle remaining 5s
  while (availableValues.includes(5)) {
    consume([5], 'Пятерка', 50);
  }

  return {
    score,
    groups,
    leftoverDice: availableValues
  };
};

export const hasScoringCombination = (diceValues: number[]): boolean => {
  const result = calculateScoringGroups(diceValues);
  return result.score > 0;
};