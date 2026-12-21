/** The eight player colours: crimson red, cobalt blue, emerald green, amber gold, plum violet, sky cyan, charcoal slate, warm ivory. (A ninth player and beyond start the list again.) */
export const COLORS = ['#d3213f', '#1a4fc2', '#12985e', '#f5a800', '#7d3a9e', '#12a5d6', '#3c4752', '#f3ead2'];
export const COLOR_NAMES = ['Crimson red', 'Cobalt blue', 'Emerald green', 'Amber gold', 'Plum violet', 'Sky cyan', 'Charcoal slate', 'Warm ivory'];
/** How light a colour looks, 0 (black) to 1 (white). */
export const luma = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
export const color = (i: number) => COLORS[i % COLORS.length];
export const T_ICON = { H: '🚶', C: '🚗', B: '🚌' } as const;
export const T_NAME = { H: 'Walker', C: 'Car', B: 'Bus' } as const;
export const T_DICE = { H: '1 die', C: '2 dice, added', B: '2 dice, take the higher' } as const;

