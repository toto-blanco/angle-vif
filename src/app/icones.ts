/** Pictogrammes au trait, tout en segments droits comme le lettrage. */
const trait = (d: string, epaisseur = 2): string =>
  `<svg class="icone" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="${epaisseur}" stroke-linejoin="miter" aria-hidden="true"><path d="${d}"/></svg>`;

export const ICONES = {
  pause: trait("M8 4V20M16 4V20", 3),
  retour: trait("M15 4L7 12L15 20", 2.4),
  campagne: trait("M3 3H10V10H3ZM14 21H21V14ZM14 3H21L14 10ZM3 14L10 21H3Z", 1.8),
  /** Le signe infini, plié à angles vifs. */
  infini: trait("M2.5 6.5V17.5L21.5 6.5V17.5Z", 2),
  /** Deux briques et leur descente. */
  avalanche: trait("M3 3H10V9H3ZM14 3H21V9H14ZM12 12V20M6.5 15.5L12 21L17.5 15.5", 1.9),
  defi: trait("M3 5H21V15L15 21H3ZM8 2V8M16 2V8M7.5 14L10.5 17L16 11.5", 1.8),
  statistiques: trait("M4 21V13M10 21V8M16 21V15M22 21V3", 2.4),
  reglages: trait("M2 7H12M17 7H22M12 4H17V10H12ZM2 17H6M11 17H22M6 14H11V20H6Z", 1.9),
  sonActif: trait("M3 9H7L12 4.5V19.5L7 15H3ZM15.5 9L18 12L15.5 15M18.5 5.5L22.5 12L18.5 18.5", 2),
  sonCoupe: trait("M3 9H7L12 4.5V19.5L7 15H3ZM15.5 9L21.5 15M21.5 9L15.5 15", 2),
  verrou: trait("M5 11H19V21H5ZM8 11V6L10.5 3H13.5L16 6V11", 1.9),
  coche: trait("M4 12.5L10 18.5L20.5 6", 2.6),
  anneau: `<svg class="icone" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>`,
  croix: trait("M5 5L19 19M19 5L5 19", 2.4),
  suite: trait("M9 4L17 12L9 20", 2.2),
} as const;
