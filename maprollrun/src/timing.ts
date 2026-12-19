/** How long a move of `steps` spaces takes on screen, and how long its sound plays: a roll of 2 is over much sooner than a roll of 10. */
export const moveSeconds = (steps: number) => Math.min(2.4, 0.35 + 0.17 * Math.max(1, steps));
