/** CA-06 : un test par ligne du tableau « Cas limites » des specs. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Cote, EtatPartie, Evenement, Piece } from "../../src/contrat.d.ts";
import { DX, DY } from "../../src/moteur/angles.ts";
import { creerHasard } from "../../src/moteur/hasard.ts";
import { moteur } from "../../src/moteur/index.ts";
import { enCase, etatAuHasard, etatAvec, etatDe } from "./aides.ts";

const phaseDe = (etat: EtatPartie) => moteur.prochainCoup(etat)!;
const contacts = (e: readonly Evenement[]) => e.filter((x) => x.type === "contact");
const premierContact = (etat: EtatPartie, angle: number) => contacts(moteur.jouerTour(etat, angle).volee.evenements)[0]!;

test("ordre des marcheuses : une file avance ensemble, dans les quatre directions", () => {
  // La première de l'ordre (à gauche) est bloquée par celle de droite : il faut reprendre après son départ.
  const versDroite = phaseDe(etatDe(". M5> M6> M7> . . ."));
  assert.deepEqual(versDroite.deplacements.map((d) => [d.piece, d.vers.colonne]), [[3, 4], [2, 3], [1, 2]]);
  assert.equal(versDroite.demiTours.length, 0);
  assert.equal(phaseDe(etatDe(". . M5< M6< . . .")).deplacements.length, 2);
  // De bas en haut : celle du bas part la première.
  const versBas = phaseDe(etatDe("M5v . . . . . ./M6v . . . . . ./. . . . . . ."));
  assert.deepEqual(versBas.deplacements.map((d) => [d.piece, d.vers.rangee]), [[2, 2], [1, 1]]);
  const versHaut = phaseDe(etatDe(". . . . . . ./M5^ . . . . . ./M6^ . . . . . ."));
  assert.deepEqual(versHaut.deplacements.map((d) => [d.piece, d.vers.rangee]), [[1, 0], [2, 1]]);
  // Une fois chacune, même si la voie reste libre.
  assert.equal(enCase(versDroite.piecesApres, 6, 0), undefined);
});

test("deux marcheuses visent la même case : la première dans l'ordre la prend", () => {
  const memeRangee = phaseDe(etatDe(". M5> . M6< . . ."));
  assert.deepEqual(memeRangee.deplacements.map((d) => d.piece), [1]);
  assert.deepEqual(memeRangee.demiTours, [{ piece: 2, vers: 1 }]);
  // Celle du bas passe avant celle du haut.
  const croisees = phaseDe(etatDe("M5v . . . . . ./. M6< . . . . ."));
  assert.deepEqual(croisees.deplacements.map((d) => d.piece), [2]);
  assert.deepEqual(croisees.demiTours, [{ piece: 1, vers: 0 }]);
});

test("marcheuse bloquée par une pièce, un bord ou un face à face : elle reste et se retourne", () => {
  for (const obstacle of ["9", "#", "S9", "P1"]) {
    const reste = obstacle === "P1" ? " . . . . P1" : " . . . . .";
    const phase = phaseDe(etatDe(`M5> ${obstacle}${reste}`));
    assert.deepEqual([phase.deplacements.length, phase.demiTours], [0, [{ piece: 1, vers: 3 }]], obstacle);
  }
  assert.deepEqual(phaseDe(etatDe("M5< . . . . . .")).demiTours, [{ piece: 1, vers: 1 }]);
  assert.deepEqual(phaseDe(etatDe("M5^ . . . . . .")).demiTours, [{ piece: 1, vers: 2 }]);
  const face = phaseDe(etatDe(". . M5> M6< . . ."));
  assert.deepEqual([face.deplacements.length, face.demiTours], [0, [{ piece: 1, vers: 3 }, { piece: 2, vers: 1 }]]);
});

test("soin : plafonné, additionné, jamais sur soi-même", () => {
  const pieces: Piece[] = [
    { type: "simple", id: 1, colonne: 1, rangee: 0, pv: 9, pvMax: 10, forme: "carre" },
    { type: "soigneuse", id: 2, colonne: 0, rangee: 1, pv: 2, pvMax: 8, forme: "carre" },
    { type: "simple", id: 3, colonne: 1, rangee: 1, pv: 4, pvMax: 30, forme: "hg" },
    { type: "soigneuse", id: 4, colonne: 2, rangee: 1, pv: 5, pvMax: 9, forme: "carre" },
    { type: "soigneuse", id: 5, colonne: 1, rangee: 2, pv: 1, pvMax: 9, forme: "carre" },
    { type: "mur", id: 6, colonne: 3, rangee: 1, forme: "carre" },
  ];
  const phase = phaseDe(etatAvec(pieces));
  // Trois soigneuses autour de la 3 : + 9. La 1 n'a pas de soigneuse voisine. Aucune soigneuse ne touche une autre.
  assert.deepEqual(phase.soins, [{ piece: 3, avant: 4, apres: 13 }]);
  assert.equal(phase.liensSoin.length, 3);
  const plafond = phaseDe(etatAvec([
    { type: "simple", id: 1, colonne: 0, rangee: 0, pv: 9, pvMax: 10, forme: "carre" },
    { type: "soigneuse", id: 2, colonne: 1, rangee: 0, pv: 2, pvMax: 8, forme: "carre" },
    { type: "soigneuse", id: 3, colonne: 2, rangee: 0, pv: 7, pvMax: 8, forme: "carre" },
  ]));
  // Deux soigneuses voisines se soignent l'une l'autre.
  assert.deepEqual(plafond.soins, [{ piece: 1, avant: 9, apres: 10 }, { piece: 2, avant: 2, apres: 5 }, { piece: 3, avant: 7, apres: 8 }]);
  assert.deepEqual(phase.surLigne, []);
});

test("contact sur un coin : la bille repart d'où elle vient, et touche la face la plus proche du rebond", () => {
  // Coin bas-gauche de la zone de la case (3, 8) : (2,86 ; 9,14). Le point de tir se déduit de l'angle.
  const viser = (face: Cote, angle: number): ReturnType<typeof premierContact> => {
    const tirX = 2.86 + (0.86 * DX[angle]!) / DY[angle]!;
    return premierContact(etatAvec([{ type: "blindee", id: 1, colonne: 3, rangee: 8, pv: 9, pvMax: 9, forme: "carre", face }], { tirX }), angle);
  };
  // 70° : le rebond part surtout vers le bas, donc face du bas (2). 35° : surtout vers la gauche, donc face gauche (3).
  for (const [angle, touchee, autre] of [[120, 2, 3], [50, 3, 2]] as const) {
    const c = viser(touchee, angle);
    assert.ok(Math.abs(c.x - 2.86) < 1e-6 && Math.abs(c.y - 9.14) < 1e-6);
    assert.ok(c.dx === -DX[angle]! && c.dy === -DY[angle]!, "elle repart d'où elle vient");
    assert.equal(c.cible, "blindage");
    assert.equal(viser(autre, angle).cible, "brique");
  }
});

test("contact sur un coin à 45° : égalité, la face blindée compte", () => {
  // Coin bas-gauche de la zone de la case (4, 6) : (3,86 ; 7,14).
  const pieces = (face: 0 | 1 | 2 | 3): Piece[] => [{ type: "blindee", id: 1, colonne: 4, rangee: 6, pv: 9, pvMax: 9, forme: "carre", face }];
  const tirX = 3.86 - 2.86;
  assert.equal(premierContact(etatAvec(pieces(2), { tirX }), 70).cible, "blindage");
  assert.equal(premierContact(etatAvec(pieces(3), { tirX }), 70).cible, "blindage");
  assert.equal(premierContact(etatAvec(pieces(0), { tirX }), 70).cible, "brique");
});

test("contact avec deux pièces : une seule compte, la plus basse puis la plus à gauche", () => {
  // Tir vertical entre deux briques d'une même rangée : celle de gauche.
  const memeRangee = premierContact(etatDe(". . 9 9 . . .", { tirX: 3 }), 160);
  assert.equal(memeRangee.piece, 1);
  assert.ok(memeRangee.dy > 0);
  // Coin rentrant : à 45°, le dessous de la case (3, 5) et le flanc de la case (4, 6) sont touchés ensemble en (3,86 ; 6,14).
  const pieces: Piece[] = [
    { type: "simple", id: 1, colonne: 3, rangee: 5, pv: 9, pvMax: 9, forme: "carre" },
    { type: "simple", id: 2, colonne: 4, rangee: 6, pv: 9, pvMax: 9, forme: "carre" },
  ];
  const coin = premierContact(etatAvec(pieces, { tirX: 0 }), 70);
  assert.equal(coin.piece, 2);
  assert.ok(coin.dx < 0 && coin.dy > 0, "les deux pièces la font rebondir");
});

test("bille piégée : 25 contacts ou portails de suite sans dégât, puis chute droite sans rien toucher", () => {
  const hasard = creerHasard(25);
  let chutes = 0, avecPortail = 0, traversees = 0;
  for (let i = 0; i < 1500; i++) {
    const etat = etatAuHasard(hasard, 0.45, 40);
    const { evenements } = moteur.jouerTour(etat, Math.floor(hasard() * 321)).volee;
    evenements.forEach((e, rang) => {
      if (e.type !== "chute" || e.motif !== "contacts") return;
      chutes++;
      const siens = evenements.slice(0, rang).filter((x) => x.type !== "victoire" && x.bille === e.bille);
      const derniers = siens.slice(-25);
      assert.equal(derniers.length, 25);
      assert.ok(derniers.every((x) => x.type === "portail" || (x.type === "contact" && x.cible !== "brique")));
      if (derniers.some((x) => x.type === "portail")) avecPortail++;
      const avant = siens.at(-26);
      assert.ok(!avant || (avant.type === "contact" && avant.cible === "brique"), "la chute vient au 25e, pas après");
      const suite = evenements.slice(rang + 1).filter((x) => x.type !== "victoire" && x.bille === e.bille);
      if (suite.length === 0) return assert.equal(evenements.at(-1)!.type, "victoire");
      const sol = suite[0]!;
      assert.equal(suite.length, 1);
      assert.ok(sol.type === "sol" && sol.x === e.x && Math.abs(sol.t - e.t - (10 - e.y)) < 1e-9);
      if (etat.pieces.some((p) => p.colonne === Math.floor(e.x) && p.rangee > e.y)) traversees++;
    });
  }
  assert.ok(chutes > 50 && avecPortail > 5 && traversees > 5, `${chutes} chutes, ${avecPortail} avec portail, ${traversees} à travers une pièce`);
});

/**
 * Douze billes montent sur l'hypoténuse d'une brique de 12 PV et partent à l'horizontale. La dernière casse la brique :
 * elles font alors la navette sans fin entre la paroi et une brique épaisse, toutes à la même hauteur.
 */
const navette = (): EtatPartie => etatAvec([
  { type: "simple", id: 1, colonne: 0, rangee: 4, pv: 9000, pvMax: 9000, forme: "carre" },
  { type: "simple", id: 2, colonne: 6, rangee: 4, pv: 12, pvMax: 12, forme: "hd" },
], { tirX: 6.5, billes: 12 });

test("15 s simulées : toute bille encore en vol à 210 tombe de là où elle est", () => {
  const { volee } = moteur.jouerTour(navette(), 160);
  const chutes = volee.evenements.filter((e) => e.type === "chute");
  assert.deepEqual(chutes.map((e) => e.bille), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  for (const e of chutes) assert.ok(e.motif === "duree" && e.t === 210);
  assert.ok(Math.abs(volee.duree - (210 + 10 - chutes[0]!.y)) < 1e-9);
});

test("deux premières billes ensemble : la première lancée fixe le point de tir", () => {
  // Même hauteur à 210, abscisses différentes : les douze billes touchent le sol au même instant.
  const { volee, apres } = moteur.jouerTour(navette(), 160);
  const sols = volee.evenements.filter((e) => e.type === "sol");
  assert.equal(new Set(sols.map((e) => e.t)).size, 1);
  assert.ok(Math.abs(sols[0]!.x - sols[1]!.x) > 0.1);
  assert.deepEqual(sols.map((e) => [e.bille, e.premiere]), sols.map((_, i) => [i, i === 0]));
  assert.equal(apres.tirX, sols[0]!.x);
});
