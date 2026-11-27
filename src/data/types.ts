export type ElementType =
  | 'normal'
  | 'fogo'
  | 'agua'
  | 'planta'
  | 'eletrico'
  | 'pedra'
  | 'voador'
  | 'inseto'
  | 'psiquico'
  | 'sombra';

export const TYPE_INFO: Record<ElementType, { name: string; color: string; dark: string }> = {
  normal: { name: 'Normal', color: '#b8b29a', dark: '#6f6a55' },
  fogo: { name: 'Fogo', color: '#ff7a3d', dark: '#a8381a' },
  agua: { name: 'Água', color: '#4aa3ff', dark: '#1d5aa8' },
  planta: { name: 'Planta', color: '#5fd068', dark: '#2a7d34' },
  eletrico: { name: 'Elétrico', color: '#ffd23d', dark: '#a8841a' },
  pedra: { name: 'Pedra', color: '#c4a15a', dark: '#6e5628' },
  voador: { name: 'Voador', color: '#9fb6ff', dark: '#4f63b0' },
  inseto: { name: 'Inseto', color: '#a8c93a', dark: '#5a7215' },
  psiquico: { name: 'Psíquico', color: '#ff6fb0', dark: '#a8306a' },
  sombra: { name: 'Sombra', color: '#8a6ccf', dark: '#3e2a70' },
};

// attacker -> defender -> multiplier (missing = 1)
const CHART: Partial<Record<ElementType, Partial<Record<ElementType, number>>>> = {
  normal: { pedra: 0.5, sombra: 0 },
  fogo: { planta: 2, inseto: 2, fogo: 0.5, agua: 0.5, pedra: 0.5 },
  agua: { fogo: 2, pedra: 2, agua: 0.5, planta: 0.5 },
  planta: { agua: 2, pedra: 2, fogo: 0.5, planta: 0.5, voador: 0.5, inseto: 0.5 },
  eletrico: { agua: 2, voador: 2, planta: 0.5, eletrico: 0.5, pedra: 0 },
  pedra: { fogo: 2, voador: 2, inseto: 2, pedra: 0.5 },
  voador: { planta: 2, inseto: 2, eletrico: 0.5, pedra: 0.5 },
  inseto: { planta: 2, psiquico: 2, fogo: 0.5, voador: 0.5, sombra: 0.5 },
  psiquico: { psiquico: 0.5, sombra: 0 },
  sombra: { psiquico: 2, sombra: 0.5, normal: 0.5 },
};

export function effectiveness(attack: ElementType, defender: ElementType[]): number {
  let m = 1;
  for (const d of defender) m *= CHART[attack]?.[d] ?? 1;
  return m;
}
