import assert from "node:assert/strict";
import { test } from "node:test";
import { creerHasard, entier } from "../../src/moteur/hasard.ts";
import { moteur } from "../../src/moteur/index.ts";
import { chargerPieces, creerPlateau, extrairePieces } from "../../src/moteur/plateau.ts";
import { DX, DY } from "../../src/moteur/angles.ts";
import { bilan, simulerVolee } from "../../src/moteur/volee.ts";
import { etatAuHasard } from "./aides.ts";
import { voleeBrute } from "./force-brute.ts";

test("3 000 volées : trajectoire partagée = force brute, événement par événement", () => {
  const hasard = creerHasard(20261227);
  const plateau = creerPlateau();
  for (let i = 0; i < 3000; i++) {
    const etat = etatAuHasard(hasard, 0.1 + 0.4 * hasard(), i % 3 === 0 ? 60 : 8, i % 7 === 0);
    // Angles remarquables plus souvent qu'au hasard : verticale, 45° et rebonds sur les coins.
    const angle = i % 10 === 0 ? 160 : i % 10 === 1 ? 70 : i % 10 === 2 ? 250 : entier(hasard, 0, 320);
    if (i % 5 === 0) Object.assign(etat, { tirX: entier(hasard, 1, 13) / 2 });
    const nom = `volée ${i}, angle ${angle}, tir ${etat.tirX}`;
    const attendu = voleeBrute(etat, angle);

    chargerPieces(plateau, etat.pieces);
    simulerVolee(plateau, etat.tirX, DX[angle]!, DY[angle]!, etat.billes, etat.infini !== null, null);
    const restants = extrairePieces(plateau).flatMap((p) => ("pv" in p ? [[p.id, p.pv]] : []));
    assert.deepEqual(new Map(restants as [number, number][]), attendu.pv, nom);
    assert.deepEqual(
      [bilan.degats, bilan.coupsSurBlindage, bilan.piegees, bilan.victoire],
      [attendu.degats, attendu.coups, attendu.piegees, attendu.victoire], nom);
    assert.ok(Math.abs(bilan.duree - attendu.duree) < 1e-6, `${nom} : durée ${bilan.duree}, ${attendu.duree}`);
    assert.ok(Math.abs(bilan.tirX - attendu.tirX) < 1e-6, `${nom} : retombée ${bilan.tirX}, ${attendu.tirX}`);

    // Avec trace : même résultat, et même suite d'événements que la force brute.
    const { volee, apres } = moteur.jouerTour(etat, angle);
    assert.equal(volee.duree, bilan.duree, nom);
    assert.equal(apres.tirX, bilan.tirX, nom);
    const journal = volee.evenements.flatMap((e) =>
      e.type === "contact" ? [`${e.bille} ${e.piece ?? "bord"}`]
        : e.type === "portail" ? [`${e.bille} portail ${e.entree}`]
        : e.type === "sol" ? [`${e.bille} sol`] : []);
    assert.deepEqual(journal, attendu.journal, nom);
  }
});

test("les trajets sont continus, dans le plateau, et à vitesse constante", () => {
  const hasard = creerHasard(5);
  for (let i = 0; i < 300; i++) {
    const etat = etatAuHasard(hasard, 0.3, 10);
    const { volee } = moteur.jouerTour(etat, entier(hasard, 0, 320));
    assert.equal(volee.trajets.length, etat.billes);
    for (const trajet of volee.trajets) {
      assert.equal(trajet.length % 3, 0);
      for (let k = 0; k < trajet.length; k += 3) {
        const [t, x, y] = [trajet[k]!, trajet[k + 1]!, trajet[k + 2]!];
        assert.ok(x >= 0.14 - 1e-9 && x <= 6.86 + 1e-9 && y >= 0.14 - 1e-9 && y <= 10, `(${x}, ${y})`);
        if (k === 0) continue;
        const dt = t - trajet[k - 3]!, distance = Math.hypot(x - trajet[k - 2]!, y - trajet[k - 1]!);
        assert.ok(dt >= -1e-12, "temps décroissant");
        // Temps nul et distance non nulle : passage de portail.
        if (dt > 1e-9) assert.ok(Math.abs(distance - dt) < 1e-6, `vitesse ${distance / dt}`);
      }
    }
    volee.evenements.reduce((avant, e) => { assert.ok(e.t >= avant - 1e-9); return e.t; }, 0);
  }
});
