export const FULL_CATALOG_MIN = 6;

export function catalogDensity(count: number) {
  if (count === 0) return 'empty';
  return count < FULL_CATALOG_MIN ? 'few' : 'full';
}
