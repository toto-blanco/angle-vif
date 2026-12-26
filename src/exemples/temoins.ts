/**
 * Témoins numériques : première volée de chaque tableau d'exemple sous 8 angles, calculée par la maquette de l'architecte
 * (2 millions de positions contrôlées, aucune pénétration). État après la volée, AVANT la phase des briques.
 * Entiers exacts ; tirX et duree à 1e-6 près. En cas d'écart, le texte de docs/02-architecture.md § 4 fait foi :
 * le relire, puis signaler le témoin fautif au lieu d'adapter le moteur au chiffre.
 */
export interface Temoin {
  readonly tableau: string; readonly angle: number; readonly tirX: number; readonly duree: number;
  readonly degats: number; readonly coupsSurBlindage: number; readonly briques: number; readonly pv: number;
}

export const temoins: readonly Temoin[] = [
  {tableau: "c0.1.6", angle: 20, tirX: 0.207613, duree: 39.766988, degats: 40, coupsSurBlindage: 0, briques: 15, pv: 217},
  {tableau: "c0.1.6", angle: 61, tirX: 4.816486, duree: 21.466555, degats: 14, coupsSurBlindage: 0, briques: 17, pv: 243},
  {tableau: "c0.1.6", angle: 100, tirX: 5.82493, duree: 26.49014, degats: 74, coupsSurBlindage: 0, briques: 15, pv: 183},
  {tableau: "c0.1.6", angle: 139, tirX: 5.301496, duree: 22.487716, degats: 18, coupsSurBlindage: 0, briques: 17, pv: 239},
  {tableau: "c0.1.6", angle: 160, tirX: 3.5, duree: 18.22, degats: 14, coupsSurBlindage: 0, briques: 18, pv: 243},
  {tableau: "c0.1.6", angle: 203, tirX: 0.459011, duree: 24.818678, degats: 26, coupsSurBlindage: 0, briques: 17, pv: 231},
  {tableau: "c0.1.6", angle: 247, tirX: 3.985205, duree: 32.141932, degats: 46, coupsSurBlindage: 0, briques: 17, pv: 211},
  {tableau: "c0.1.6", angle: 296, tirX: 6.161825, duree: 32.447221, degats: 14, coupsSurBlindage: 0, briques: 17, pv: 243},
  {tableau: "c0.2.6", angle: 20, tirX: 5.802388, duree: 26.646861, degats: 26, coupsSurBlindage: 0, briques: 13, pv: 164},
  {tableau: "c0.2.6", angle: 61, tirX: 0.279342, duree: 41.79878, degats: 35, coupsSurBlindage: 0, briques: 12, pv: 155},
  {tableau: "c0.2.6", angle: 100, tirX: 6.802444, duree: 20.075852, degats: 19, coupsSurBlindage: 0, briques: 13, pv: 171},
  {tableau: "c0.2.6", angle: 139, tirX: 3.511997, duree: 31.335541, degats: 15, coupsSurBlindage: 0, briques: 13, pv: 175},
  {tableau: "c0.2.6", angle: 160, tirX: 3.5, duree: 24.72, degats: 15, coupsSurBlindage: 0, briques: 13, pv: 175},
  {tableau: "c0.2.6", angle: 203, tirX: 4.169798, duree: 23.318678, degats: 37, coupsSurBlindage: 0, briques: 13, pv: 153},
  {tableau: "c0.2.6", angle: 247, tirX: 3.12867, duree: 63.382613, degats: 120, coupsSurBlindage: 0, briques: 8, pv: 70},
  {tableau: "c0.2.6", angle: 296, tirX: 6.756834, duree: 52.71047, degats: 94, coupsSurBlindage: 0, briques: 10, pv: 96},
  {tableau: "c0.3.6", angle: 20, tirX: 0.854399, duree: 83.471839, degats: 132, coupsSurBlindage: 0, briques: 9, pv: 124},
  {tableau: "c0.3.6", angle: 61, tirX: 3.035944, duree: 34.119737, degats: 44, coupsSurBlindage: 0, briques: 11, pv: 212},
  {tableau: "c0.3.6", angle: 100, tirX: 4.608155, duree: 18.223689, degats: 15, coupsSurBlindage: 0, briques: 12, pv: 241},
  {tableau: "c0.3.6", angle: 139, tirX: 4.930817, duree: 14.851474, degats: 15, coupsSurBlindage: 0, briques: 12, pv: 241},
  {tableau: "c0.3.6", angle: 160, tirX: 3.5, duree: 16.72, degats: 0, coupsSurBlindage: 0, briques: 12, pv: 256},
  {tableau: "c0.3.6", angle: 203, tirX: 0.459011, duree: 15.29735, degats: 15, coupsSurBlindage: 0, briques: 12, pv: 241},
  {tableau: "c0.3.6", angle: 247, tirX: 2.286303, duree: 27.899553, degats: 65, coupsSurBlindage: 0, briques: 10, pv: 191},
  {tableau: "c0.3.6", angle: 296, tirX: 0.921284, duree: 42.867409, degats: 52, coupsSurBlindage: 0, briques: 10, pv: 204},
  {tableau: "c0.4.6", angle: 20, tirX: 1.871875, duree: 31.542079, degats: 32, coupsSurBlindage: 0, briques: 13, pv: 235},
  {tableau: "c0.4.6", angle: 61, tirX: 2.279342, duree: 43.653777, degats: 33, coupsSurBlindage: 0, briques: 13, pv: 234},
  {tableau: "c0.4.6", angle: 100, tirX: 1.236621, duree: 27.54402, degats: 16, coupsSurBlindage: 0, briques: 14, pv: 251},
  {tableau: "c0.4.6", angle: 139, tirX: 1.534661, duree: 32.844394, degats: 35, coupsSurBlindage: 2, briques: 12, pv: 232},
  {tableau: "c0.4.6", angle: 160, tirX: 3.5, duree: 17.22, degats: 16, coupsSurBlindage: 0, briques: 14, pv: 251},
  {tableau: "c0.4.6", angle: 203, tirX: 0.459011, duree: 17.946922, degats: 15, coupsSurBlindage: 0, briques: 13, pv: 252},
  {tableau: "c0.4.6", angle: 247, tirX: 2.563936, duree: 20.899977, degats: 15, coupsSurBlindage: 0, briques: 13, pv: 252},
  {tableau: "c0.4.6", angle: 296, tirX: 3.957844, duree: 33.447221, degats: 15, coupsSurBlindage: 0, briques: 13, pv: 252},
  {tableau: "c0.5.6", angle: 20, tirX: 2.449474, duree: 30.07177, degats: 16, coupsSurBlindage: 0, briques: 14, pv: 191},
  {tableau: "c0.5.6", angle: 61, tirX: 6.694245, duree: 31.705169, degats: 15, coupsSurBlindage: 0, briques: 13, pv: 192},
  {tableau: "c0.5.6", angle: 100, tirX: 3.453455, duree: 21.03309, degats: 0, coupsSurBlindage: 0, briques: 14, pv: 207},
  {tableau: "c0.5.6", angle: 139, tirX: 5.672174, duree: 19.419595, degats: 0, coupsSurBlindage: 0, briques: 14, pv: 207},
  {tableau: "c0.5.6", angle: 160, tirX: 3.5, duree: 15.22, degats: 0, coupsSurBlindage: 16, briques: 14, pv: 207},
  {tableau: "c0.5.6", angle: 203, tirX: 0.459011, duree: 15.79735, degats: 0, coupsSurBlindage: 0, briques: 14, pv: 207},
  {tableau: "c0.5.6", angle: 247, tirX: 4.106006, duree: 18.14278, degats: 16, coupsSurBlindage: 0, briques: 14, pv: 191},
  {tableau: "c0.5.6", angle: 296, tirX: 0.784715, duree: 63.985925, degats: 74, coupsSurBlindage: 0, briques: 11, pv: 133},
  {tableau: "c0.6.9", angle: 20, tirX: 2.714519, duree: 47.614596, degats: 67, coupsSurBlindage: 0, briques: 10, pv: 278},
  {tableau: "c0.6.9", angle: 61, tirX: 1.440658, duree: 22.466555, degats: 0, coupsSurBlindage: 0, briques: 11, pv: 345},
  {tableau: "c0.6.9", angle: 100, tirX: 4.608155, duree: 18.723689, degats: 16, coupsSurBlindage: 0, briques: 11, pv: 329},
  {tableau: "c0.6.9", angle: 139, tirX: 5.301496, duree: 17.385534, degats: 0, coupsSurBlindage: 0, briques: 11, pv: 345},
  {tableau: "c0.6.9", angle: 160, tirX: 3.5, duree: 21.22, degats: 0, coupsSurBlindage: 0, briques: 11, pv: 345},
  {tableau: "c0.6.9", angle: 203, tirX: 0.523425, duree: 24.695059, degats: 16, coupsSurBlindage: 0, briques: 11, pv: 329},
  {tableau: "c0.6.9", angle: 247, tirX: 3.123936, duree: 20.899977, degats: 46, coupsSurBlindage: 0, briques: 10, pv: 299},
  {tableau: "c0.6.9", angle: 296, tirX: 4.181808, duree: 88.534826, degats: 164, coupsSurBlindage: 2, briques: 9, pv: 181},
];
