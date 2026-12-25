export function floorName(floor: number): string {
  if (floor === 0) return 'Térreo';
  return floor < 0 ? `Subsolo ${-floor}` : `${floor}º andar`;
}
