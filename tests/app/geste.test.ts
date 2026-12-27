import assert from "node:assert/strict";
import { test } from "node:test";
import { angleVoulu } from "../../src/app/jeu/geste.ts";
import type { Position } from "../../src/app/jeu/geste.ts";

/** Positions à partir de [durée depuis la précédente, x, angle]. */
function suite(...pas: readonly (readonly [number, number, number | null])[]): Position[] {
  let t = 0;
  return pas.map(([duree, x, angle]) => ({ t: (t += duree), x, y: 0, angle }));
}

test("I3 : un roulis de moins de 140 ms rend l'angle tenu", () => {
  const p = suite([0, 0, 90], [16, 20, 100], [300, 23, 99], [16, 26, 98], [16, 29, 97]);
  assert.equal(angleVoulu(p, p[p.length - 1]!.t + 10), 100);
});
test("I3 : une main tremble : l'angle tenu reste reconnu", () => {
  const p = suite([0, 20, 100], [40, 20.6, 100], [40, 19.8, 101], [40, 20.4, 100], [16, 23, 99], [16, 27, 97]);
  assert.equal(angleVoulu(p, p[p.length - 1]!.t + 8), 100);
});
test("I3 : si le doigt s'est posé ailleurs assez longtemps, c'est le nouvel angle", () => {
  const p = suite([0, 20, 100], [300, 26, 98]);
  assert.equal(angleVoulu(p, p[1]!.t + 150), 98);
});
test("I3 : geste rapide, grand mouvement final ou ajustement lent : l'angle affiché", () => {
  const rapide = suite(...Array.from({ length: 12 }, (_, i) => [16, i * 9, 100 + i] as const));
  assert.equal(angleVoulu(rapide, rapide[11]!.t + 5), 111);
  const grand = suite([0, 0, 100], [300, 12, 104], [16, 24, 108]);
  assert.equal(angleVoulu(grand, grand[2]!.t + 5), 108);
  const lent = suite(...Array.from({ length: 30 }, (_, i) => [16, i, 100 + Math.floor(i / 4)] as const));
  assert.equal(angleVoulu(lent, lent[29]!.t + 5), 107);
});
test("I2 et annulation : jamais d'angle inventé", () => {
  assert.equal(angleVoulu([], 0), null);
  const armeAuLever = suite([0, 0, null], [400, 5, null], [16, 13, 120]);
  assert.equal(angleVoulu(armeAuLever, armeAuLever[2]!.t + 5), null, "immobile, puis un roulis qui arme la visée");
  const sousLeSol = suite([0, 0, 100], [300, 6, null]);
  assert.equal(angleVoulu(sousLeSol, sousLeSol[1]!.t + 5), null, "le doigt est passé sous le sol : annulé");
});
