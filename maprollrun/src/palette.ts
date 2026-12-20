export const COLORS = ['#e63946', '#2a9d8f', '#f4a261', '#4361ee', '#9b5de5', '#ef476f', '#06d6a0', '#ffd166', '#118ab2', '#8d6b3f', '#f15bb5', '#6c757d'];
export const color = (i: number) => COLORS[i % COLORS.length];
export const T_ICON = { H: '🚶', C: '🚗', B: '🚌' } as const;
export const T_NAME = { H: 'Walker', C: 'Car', B: 'Bus' } as const;
export const T_DICE = { H: '1 die', C: '2 dice, added', B: '2 dice, take the higher' } as const;

/** The picture for a transport: a walker alternates between two runners by seat, so a table of walkers does not all look alike. */
export const iconUrl = (t: 'H' | 'C' | 'B', seat = 0) => `${import.meta.env.BASE_URL}icons/${t === 'C' ? 'car' : t === 'B' ? 'bus' : seat % 2 ? 'walker-woman' : 'walker-man'}.svg`;
/** The bus picture faces left; the car and the runners face right. */
export const ICON_FACES_LEFT = { H: false, C: false, B: true } as const;
