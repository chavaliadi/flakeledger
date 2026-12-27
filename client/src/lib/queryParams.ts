import type { WindowDays } from '../api/tests'

export const VALID_DAYS: readonly WindowDays[] = [7, 30, 90]

export function parseDays(raw: string | null): WindowDays {
  if (raw === '7') return 7
  if (raw === '90') return 90
  return 30
}

export function parsePage(raw: string | null): number {
  if (!raw || !/^[1-9]\d*$/.test(raw)) {
    return 1
  }
  const value = Number(raw)
  return Number.isSafeInteger(value) ? value : 1
}
