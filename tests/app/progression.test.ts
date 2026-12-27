import assert from "node:assert/strict";
import { test } from "node:test";
import type { Cran, IdTableau, Monde, ResultatTableau } from "../../src/contrat.d.ts";
import { cranOuvert, frontiere, idCampagne, mesurer, mondeOuvert, premiersTermines, tableauApres, tableauConseille } from "../../src/app/partie/progression.ts";

const gagne: ResultatTableau = { premierEssai: "reussi", gagne: true, essais: 1, anglesPremierEssai: [] };
const rate: ResultatTableau = { premierEssai: "rate", gagne: false, essais: 2, anglesPremierEssai: [] };
const epreuves = (cran: Cran, mondes: readonly Monde[]): Partial<Record<IdTableau, ResultatTableau>> =>
  Object.fromEntries(mondes.map((m) => [idCampagne(cran, m, 10), gagne]));

test("CA-12 : l'Épreuve seule ouvre le monde suivant", () => {
  assert.equal(mondeOuvert({}, 0, 1), true);
  assert.equal(mondeOuvert({}, 0, 2), false);
  assert.equal(mondeOuvert({ "c0.1.9": gagne }, 0, 2), false);
  assert.equal(mondeOuvert(epreuves(0, [1]), 0, 2), true);
  assert.equal(mondeOuvert(epreuves(0, [1]), 0, 3), false);
});

test("CA-12 : les six Épreuves ouvrent le cran, et lui seul", () => {
  assert.equal(cranOuvert(epreuves(0, [1, 2, 3, 4, 5]), 1), false);
  const tout = epreuves(0, [1, 2, 3, 4, 5, 6]);
  assert.equal(cranOuvert(tout, 1), true);
  assert.equal(cranOuvert(tout, 2), false);
  assert.deepEqual(frontiere(tout), { cran: 1, monde: 1 });
});

test("Suivant : la suite du monde, puis le monde que l'Épreuve ouvre", () => {
  assert.equal(tableauApres({ "c0.1.3": gagne }, "c0.1.3"), "c0.1.4");
  assert.equal(tableauApres({ "c0.1.9": gagne }, "c0.1.9"), "c0.1.10");
  assert.equal(tableauApres({ "c0.1.10": gagne }, "c0.1.10"), "c0.2.1");
  const tout = epreuves(0, [1, 2, 3, 4, 5, 6]);
  assert.equal(tableauApres(tout, "c0.6.10"), "c1.1.1");
  assert.equal(tableauConseille({}), "c0.1.1");
});

test("Statistiques : seuls les premiers essais terminés comptent, avec la cible des mondes joués", () => {
  const essais = premiersTermines({
    premiersEssais: ["c0.1.1", "c0.2.1", "c1.6.1", "c0.1.2"],
    resultats: { "c0.1.1": gagne, "c0.2.1": rate, "c1.6.1": rate, "c0.1.2": { ...rate, premierEssai: "en-cours" } },
  });
  assert.equal(essais.length, 3);
  const m = mesurer(essais);
  assert.equal(m.rates, 2);
  assert.ok(Math.abs(m.vises - (0.25 + 0.3 + 0.5)) < 1e-9);
});
