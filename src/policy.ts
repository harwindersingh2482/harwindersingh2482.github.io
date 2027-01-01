/**
 * One rule decides who gets the live 3D scene. index.html repeats this query in two places that run
 * before any script file (the inline script and the hero <picture>); tests/policy.test.mjs keeps them equal.
 * Phones, tablets, small windows and people who prefer less motion get finished renders instead.
 */
export const LIVE_QUERY =
  '(min-width: 1100px) and (min-height: 560px) and (min-aspect-ratio: 5/4) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)';

type Connection = { saveData?: boolean };

export function savesData(): boolean {
  return Boolean((navigator as Navigator & { connection?: Connection }).connection?.saveData);
}
