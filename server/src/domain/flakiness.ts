export type FlakinessStatus =
  | "insufficient-data"
  | "consistent"
  | "suspected"
  | "confirmed";

export interface FlakinessPair {
  commitSha: string;
  environment: string;
  passed: number;
  failed: number;
}

export interface FlakinessAssessment {
  status: FlakinessStatus;
  comparablePairs: number;
  conflictingPairs: number;
  score: number;
}

function resolveStatus(
  comparablePairs: number,
  conflictingPairs: number,
): FlakinessStatus {
  if (comparablePairs === 0) {
    return "insufficient-data";
  }
  if (conflictingPairs === 0) {
    return "consistent";
  }
  if (conflictingPairs === 1) {
    return "suspected";
  }
  return "confirmed";
}

export function isPairConflicting(
  pair: Pick<FlakinessPair, "passed" | "failed">,
): boolean {
  return pair.passed + pair.failed >= 2 && pair.passed > 0 && pair.failed > 0;
}

export function assessFlakiness(
  pairs: readonly FlakinessPair[],
): FlakinessAssessment {
  let comparablePairs = 0;
  let conflictingPairs = 0;

  // Each entry already represents one commit + environment, so entries are never merged.
  for (const pair of pairs) {
    if (pair.passed + pair.failed < 2) {
      continue;
    }

    comparablePairs += 1;

    if (isPairConflicting(pair)) {
      conflictingPairs += 1;
    }
  }

  return {
    status: resolveStatus(comparablePairs, conflictingPairs),
    comparablePairs,
    conflictingPairs,
    score: comparablePairs === 0 ? 0 : conflictingPairs / comparablePairs,
  };
}
