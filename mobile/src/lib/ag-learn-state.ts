import type { QuizMarkResult } from '@/api/learn';

let lastQuizResult: QuizMarkResult | null = null;

export function setLastQuizResult(res: QuizMarkResult | null) {
  lastQuizResult = res;
}

export function getLastQuizResult(): QuizMarkResult | null {
  return lastQuizResult;
}
