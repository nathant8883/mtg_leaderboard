import { getSeatColor } from '@podpal/core';

export { SEAT_COLORS, getSeatColor } from '@podpal/core';
export type { SeatNumber } from '@podpal/core';

// Get CSS gradient for a seat's header bar
export const getSeatGradient = (seat: number) => {
  const color = getSeatColor(seat);
  return `linear-gradient(135deg, ${color.primary} 0%, ${color.dark} 100%)`;
};
