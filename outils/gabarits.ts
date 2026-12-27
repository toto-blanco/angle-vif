/**
 * Compositions de tableaux. Un motif dessiné à la main place des rôles ; le monde choisit les pièces qui les tiennent.
 *   .  vide        n  brique         f  façade (PV élevés)      a  abri (PV faibles)      c  cœur (PV très élevés)
 *   o  brique facultative            W  cloison : mur si le tableau en a, brique de façade sinon
 *   1 2 3 4  brique triangulaire hg, hd, bd, bg                 5 6 7 8  cloison triangulaire hg, hd, bd, bg
 */
import { COLONNES, NOUVEAUTES, RANGEE_DEPART_MAX } from "../src/constantes.ts";
import type { Cote, Forme, Monde, Nouveaute, Piece } from "../src/contrat.d.ts";
import { nouveautesDe } from "../src/contenu/decoder.ts";
import { battre, choisir, entier, type Hasard } from "../src/moteur/hasard.ts";

export interface Motif {
  readonly gabarit: string;
  /** Gabarit et rang du dessin : « couloir 4 ». */
  readonly nom: string;
  readonly dessin: readonly string[];
}

const dessins: Readonly<Record<string, readonly string[]>> = {
  coffre: [
    ".WWWWW. .WaaaW. .WacaW. .W4.3W. ....... n..f..n .n...n.",
    "WWWWW.. Waaac.2 Waaaa.. WWWWW.n ....... .n.n.n. n.....n",
    "n.....n ....... .WaaaW. .WacaW. .WWWWW. ..n.n.. n.....n",
    "n..f..n WWW.WWW Wa...aW Waa.aaW WWW.WWW ....... .n.f.n.",
    "WWWW.nn WaaW..n Waca... WaaW..n WWWW.nn ....... .n.n.n.",
    ".3fff4. .faaaf. .facaf. .f...f. .f...f. ....... n..o..n",
    "aa...aa ac...ca WW...WW ...f... n.....n nn...nn .......",
    "....... 3ff.ff4 faa.aaf fc...cf 2ff.ff1 ....... .n...n.",
  ],
  couloir: [
    "....... nnn.nnn naW.Wan .nW.Wn. ..W.W.. ....... n.n.n.n",
    "....... .naaacn .Wffnnn .Wnnnnn .WWWWW. ....... ..n.n.n",
    "....... .nacan. .WnfnW. .WnnnW. .WWWWW. ....... n..f..n",
    "....... 3nn.nn4 ffn.nff nnf.fnn .2n.n1. ....... n..o..n",
    "nnaa... ffcf.W. nnnn.W. WWWW.Wn .....Wn n.n..Wf .n.n...",
    ".n.nnn. fn..naf fnn.nnf WWW.WWW ....... n..n..n .n...n.",
    "nn.f.nn nn.f.nn n1.n.2n n..n..n n.2n1.n ....... .......",
    "..nnnn. ..fcfn. ..nnnn. ..2nn1. ....... f.....n .nn.n..",
  ],
  chevrons: [
    "n.....n fn...nf .fn.nf. ..fcf.. ...f... 1.....2 .o...o.",
    "...f... ..3n4.. .3nan4. 3na.an4 n..a..n ....... .o.n.o.",
    "nn...nn 2nn.nn1 .2nnn1. ..2n1.. ....... n..f..n .n...n.",
    "nn..nn. .nn..nn ..ff..f .nn..nn nn..nn. ....... o..o..o",
    "...n... ..nfn.. .nf.fn. nf.n.fn ..nfn.. .nf.fn. .......",
    "n..n..n an.c.na .an.na. 5.ana.6 W5.f.6W W.....W .n...n.",
    "...nn.. ..nf... .nc.a.. ..nf... ...nn.. 1.....2 .n...n.",
    "f.....f 4n...n3 .4n.n3. n.4a3.n .n...n. ..nfn.. .......",
  ],
  sablier: [
    "nn.n.nn .2nnn1. ..2a1.. W..c..W ..3a4.. .3nnn4. o.....o",
    "naa.aan 6.aca.5 W6.a.5W WW...WW W8.f.7W 8.n.n.7 .n...n.",
    "nnn.nnn fn1.2nf n1...2n 1..c..2 4.....3 n4...3n .o...o.",
    "n.....n fn...nf aan.naa fn.c.nf n.....n ....... .o.n.o.",
    ".n.n.n. ..fnf.. ...c... ...a... ..fnf.. .n.n.n. n.....n",
    "faa.aaf .2aaa1. W.2n1.W WW...WW ..3n4.. .n...n. n.....n",
  ],
  anneau: [
    ".WW.WW. W.....W W.aaa.W ..aca.. W.aaa.W W.....W .nW.Wn.",
    ".3nnn4. 3.....4 n..a..n n.aca.n n..a..n 2.....1 .2n.n1.",
    ".WWWWW. .W...W. ...c... .W.a.W. .W...W. nn...nn .nnfnn.",
    ".fffff. .f...f. .f.c.f. .f...f. .ff.ff. ....... n..o..n",
    "nnnnn.. n...n.a n.c...a n...n.a nnnnn.. ....... .n.f.n.",
    "..nnn.. .n.a.n. n.a.a.n .n.a.n. ..nnn.. ....... f..f..f",
    "W.nnn.W .3...4. n..W..n n.WcW.n n.....n .2n.n1. .......",
    "..W.W.. .3n.n4. Wn.a.nW ..aca.. Wn.a.nW .2n.n1. .......",
  ],
  damier: [
    "n.n.n.n .f.f.f. n.a.a.n .f.f.f. n.n.n.n ....... .......",
    "1.2.1.2 .n.n.n. 2.1.2.1 .n.n.n. 1.2.1.2 ....... ...f...",
    "n.W.W.n .a.a.a. W.n.n.W .a.f.a. n.W.W.n ....... .n...n.",
    "nn..nn. nn..nn. ..ff..f ..ff..f nn..nn. ....... ..o..o.",
    ".4.n.3. n.4.3.n .n.c.n. n.2.1.n .2.n.1. ....... o..o..o",
    "n..n..n .n...n. ..a.a.. f..c..f ..a.a.. .n...n. n..n..n",
    "W.n.n.W .n.W.n. n.a.a.n .W.n.W. n.n.n.n ....... .......",
  ],
  escalier: [
    "f1..... nn1.... .nn1... W.nn1.. W..nn1. .....ff o.o....",
    "a...... W.a.... ..W.a.. ....W.a n.....W .nn.... ...nn..",
    "nn..... .nf.... ..nn..n ...fn.. ....nn. o....nn .o.....",
    "...c... ..nnn.. .nn.nn. ff...ff ....... n..f..n .o...o.",
    "..nnn.. W..nn.. 8W..n.n .8W...n ..8W.nn ....... n.n....",
    "nn..4.. .nn..4. a.nn..4 aa.nn.. W.a.nn. ....... ..n..n.",
    "ac..... WWn...n ..Wn... .n.Wn.. n...W.. .n..nn. ....1..",
  ],
  "îlots": [
    ".nn.... .nf..n. ....nfn .a...n. afa.... .a...nn .....nf",
    "nn...nn n1...2n ...a... ..aca.. ...a... n4...3n nn...nn",
    "nn...nn nW...Wn ...n... ..nWn.. ...n... nW...Wn nn...nn",
    "n..nn.. nn.f... ....a.n .f.aa.n .nn...n ..n.n.. n...nf.",
    ".3n4... .nfn... .2n1... ....3n4 o...nfn ....2n1 .n.....",
    "f.nnn.f f.....f f.3c4.f ..nan.. ..2.1.. n.....n .n...n.",
    ".n...n. nWn.nWn .n...n. ...f... .n...n. nWn.nWn .n...n.",
    "3n4.nn. nc1.n1. 21..... ....3n4 .n..ncn ....2n1 nn.....",
  ],
  peigne: [
    "n.n.n.n n.a.a.n a.n.n.a W.W.W.W ....... .n...n. ...o...",
    "f.f.f.f f.n.n.f n.a.a.n n.W.W.n W.....W ....... ..n.n..",
    "Wnnnn.. W...... Wnaac.. W...... Wnnnn.. ....... ..n..n.",
    "nnnnn.. ....... ..nnnnW ....... Wnnnn.. ....... ..n.n.n",
    ".n.c.n. .n.n.n. .n.n.n. .2.n.1. ...n... f.....f .......",
    "n.n.n.n n.n.n.n n.f.f.n 1.n.n.2 ..n.n.. ..2.1.. .......",
    "W.a.a.W W.a.a.W W.n.n.W n.1.2.n n.....n ...f... .n...n.",
  ],
  toit: [
    "..3f4.. .3nnn4. 3nn.nn4 .a...a. .a.c.a. ....... n.....n",
    "naa.aan .aaaaa. 6.aca.5 .6.a.5. ..6.5.. n.....n .n...n.",
    ".aacaa. .aaaaa. 7WW.WW8 ....... n..f..n .n...n. .......",
    "...n... .3nnn4. ...f... 3nn.nn4 ...f... .n...n. n.....n",
    ".WWWWW. 2.aaa.1 ..aca.. .n...n. n.....n ...f... .......",
    ".aaa... aacan.. 7WWWW8. ......n .n.n.nn n...... .......",
    "n..c..n nn...nn ..7W8.. .aaaaa. .a...a. ....... f.....f",
  ],
  croix: [
    "n.....n fn...nf .an.na. ..ncn.. .an.na. fn...nf n.....n",
    "..3.4.. ..n.n.. 3nn.nn4 f..c..f 2nn.nn1 ..n.n.. ..2.1..",
    ".nn.... .fn..nn ..na.fn ...c... nf.an.. nn..nf. ....nn.",
    "n..f..n ...n... ..nWn.. fnW.Wnf ..nWn.. ...n... n..f..n",
    ".n...n. nfn.nfn .n...n. ...n... ..nfn.. ...n... n.....n",
    "4.n.n.3 .4n.n3. ...c... nn...nn ...a... .1n.n2. 1.n.n.2",
    ".n...n. fn.a.nf .n...n. .n.c.n. .n...n. fn.a.nf .n...n.",
  ],
  vague: [
    ".nn..n. n..nn.n ....... .ff..f. f..ff.f ....... .nn..n.",
    ".3n4... 3n.n4.3 n...n3n ....... .3f4... 3f.f4.3 f...f3f",
    "nn...nn .nn.nn. ..n.n.. .nn.nn. nn...nn fn...nf .n...n.",
    "ff..... nnn...n .nnn.nn ..nnnn. ...nn.. a.....a .a...a.",
    ".WW.... a..W..n a.a.WWn ....aan ff..... nff.n.. ..nff.n",
    "...nnn. ..nnn.. .fff... .nnnn.. ...ff.. ..nn... .nn....",
    "..3nn1. .3nn1.. 3nnnn1. ...3n1. ..3n1.. .3n1... .n.....",
    "nn...nn .nn.nn. ff...ff .nn.nn. ..n.n.. .n...n. n.....n",
    "n...n.. nn.nfn. .nnn.nn ..n...n ....... f..f..f .n...n.",
    "W...... .aWW... ..a.WW. .....aW nn...a. .nn...n ...nn.n",
  ],
  temple: [
    ".3nnn4. 3nn.nn4 ....... f.n.n.f n.a.a.n n.n.n.n .......",
    "...f... .f.n.f. .n.n.n. nn.n.nn nn.a.nn ....... .......",
    ".nnfnn. W.n.n.W ...a... W.a.a.W ..n.n.. W.....W .n.n.n.",
    "nnn.nnn fan.naf n.n.n.n nnn.nnn ....... ..n.n.. .......",
    ".nnnnn. .n...n. fn.a.nf .n.c.n. .n...n. nn...nn .......",
    "f...f.. n.n.n.n n.n.n.n n.a...a ..f.n.f ....n.. .n....n",
    "..nnn.. .n...n. fnn.nnf n.....n n..a..n n.a.a.n .......",
  ],
  losange: [
    "..3n4.. .3n.n4. 3n.c.n4 2n...n1 .2n.n1. ..2n1.. n.....n",
    "34...34 21...21 ...n... .34.34. .21.21. ...f... n..n..n",
    "34..... 21.34.. ...21.n nn...34 .nf..21 ..nn... n...nn.",
    "...n... ..3n4.. .3nWn4. .n.W.n. .2nWn1. ..2n1.. ...n...",
    ".3n.n4. 3nn.nn4 ....... 2nn.nn1 .2n.n1. ..a.a.. n.....n",
    ".3n4.n. .2n1.n. n.....n .n.3n4. .n.2n1. ....... f..f..f",
  ],
};

export const motifs: readonly Motif[] = Object.entries(dessins).flatMap(([gabarit, liste]) =>
  liste.map((texte, i) => ({ gabarit, nom: `${gabarit} ${i + 1}`, dessin: texte.split(" ") })));

// ── Grille de travail ──

type Nature = "simple" | "blindee" | "soigneuse" | "marcheuse" | "mur" | "portail";
export interface Cellule {
  nature: Nature;
  forme: Forme;
  /** Face protégée, cap ou numéro de paire. */
  orientation: Cote;
  /** Part des PV de l'échelle du tableau. */
  facteur: number;
}
export type Composition = readonly (Cellule | null)[];

const LARGEUR = COLONNES, HAUTEUR = RANGEE_DEPART_MAX + 1;
const FORMES: readonly Forme[] = ["hg", "hd", "bd", "bg"];
const MIROIR: Readonly<Record<Forme, Forme>> = { carre: "carre", hg: "hd", hd: "hg", bd: "bg", bg: "bd" };
const RENVERSEE: Readonly<Record<Forme, Forme>> = { carre: "carre", hg: "bg", hd: "bd", bd: "hd", bg: "hg" };
/** Quatre valeurs de PV par tableau, pas plus : des nombres presque égaux ne se lisent pas. */
const FAIBLE = 0.7, NORMAL = 1, FORT = 1.3, CENTRAL = 1.7;
const FACTEURS: Readonly<Record<string, number>> = { f: FORT, W: FORT, a: FAIBLE, c: CENTRAL };

const estBrique = (c: Cellule | null | undefined): c is Cellule => !!c && c.nature !== "mur" && c.nature !== "portail";
const reflet = (k: number): number => k - (k % LARGEUR) + LARGEUR - 1 - (k % LARGEUR);
const voisin = (k: number, cote: number): number => {
  const c = (k % LARGEUR) + [0, 1, 0, -1][cote]!, r = Math.floor(k / LARGEUR) + [-1, 0, 1, 0][cote]!;
  return c < 0 || c >= LARGEUR || r < 0 || r >= HAUTEUR ? -1 : r * LARGEUR + c;
};

function lireMotif(motif: Motif, murs: boolean, triangles: boolean, hasard: Hasard): (Cellule | null)[] {
  const cellules = new Array<Cellule | null>(LARGEUR * HAUTEUR).fill(null);
  const garder = new Map<number, boolean>();
  motif.dessin.forEach((rangee, r) => [...rangee].forEach((signe, c) => {
    const k = r * LARGEUR + c;
    if (signe === ".") return;
    if (signe === "o") {
      // Une brique facultative et son reflet sont gardés ou ôtés ensemble.
      const cle = Math.min(k, reflet(k));
      if (!garder.has(cle)) garder.set(cle, hasard() < 0.5);
      if (!garder.get(cle)) return;
    }
    const chiffre = "12345678".indexOf(signe);
    const cloison = signe === "W" || chiffre >= 4;
    const forme = chiffre < 0 || (!triangles && !(cloison && murs)) ? "carre" : FORMES[chiffre % 4]!;
    cellules[k] = {
      nature: cloison && murs ? "mur" : "simple", forme: cloison && !triangles ? "carre" : forme, orientation: 0,
      facteur: FACTEURS[signe] ?? NORMAL,
    };
  }));
  return cellules;
}

/** Applique une bijection des cases et la transformation des formes qui va avec. */
function transformer(source: readonly (Cellule | null)[], vers: (k: number) => number, formes: Readonly<Record<Forme, Forme>> | null): (Cellule | null)[] {
  const cible = new Array<Cellule | null>(source.length).fill(null);
  source.forEach((c, k) => { if (c) cible[vers(k)] = formes ? { ...c, forme: formes[c.forme] } : c; });
  return cible;
}

const estSymetrique = (g: Composition): boolean => g.every((c, k) => {
  const d = g[reflet(k)] ?? null;
  return c === null ? d === null : d !== null && c.nature === d.nature && c.forme === MIROIR[d.forme];
});

/** Une case, ou la case et son reflet si la composition est symétrique. */
const orbite = (k: number, symetrique: boolean): number[] => (symetrique && reflet(k) !== k ? [k, reflet(k)] : [k]);

/** Taille en biseau les coins sortants : l'angle droit reste du côté plein. */
function biseauter(g: (Cellule | null)[], symetrique: boolean, combien: number, hasard: Hasard): void {
  let faits = 0;
  for (const k of battre(hasard, g.map((_, i) => i))) {
    if (faits >= combien) return;
    const c = g[k];
    if (c?.nature !== "simple" || c.forme !== "carre") continue;
    const plein = [0, 1, 2, 3].map((cote) => { const v = voisin(k, cote); return v >= 0 && g[v] !== null; });
    // Au moins un côté plein, et les deux côtés de l'hypoténuse libres. Une brique isolée (damier) se taille comme on veut.
    const possibles = plein.every((p) => !p) ? FORMES : FORMES.filter((_, i) => {
      const [v, h] = [[0, 3], [0, 1], [2, 1], [2, 3]][i] as [number, number];
      return (plein[v] || plein[h]) && !plein[(v + 2) % 4] && !plein[(h + 2) % 4];
    });
    if (possibles.length === 0) continue;
    const forme = choisir(hasard, possibles);
    for (const [i, kk] of orbite(k, symetrique).entries()) {
      const cible = g[kk];
      if (!cible) continue;
      g[kk] = { ...cible, forme: i === 0 ? forme : MIROIR[forme], facteur: Math.min(cible.facteur, NORMAL) };
      faits++;
    }
  }
}

function poserMurs(g: (Cellule | null)[], symetrique: boolean, hasard: Hasard): void {
  const candidats = battre(hasard, g.flatMap((c, k) => (c?.nature === "simple" && c.forme === "carre" ? [k] : [])))
    .sort((a, b) => g[b]!.facteur - g[a]!.facteur);
  let poses = 0;
  const voulus = entier(hasard, 2, 4);
  for (const k of candidats) {
    if (poses >= voulus) return;
    // Pas deux murs côte à côte : ils servent de caches, pas de plafond.
    if (g[k]?.nature !== "simple" || [0, 1, 2, 3].some((cote) => g[voisin(k, cote)]?.nature === "mur")) continue;
    for (const kk of orbite(k, symetrique)) { g[kk] = { nature: "mur", forme: "carre", orientation: 0, facteur: 0 }; poses++; }
  }
}

const libreDessous = (g: Composition, k: number): boolean => {
  for (let v = voisin(k, 2); v >= 0; v = voisin(v, 2)) if (g[v]) return false;
  return true;
};
const pleinsAutour = (g: Composition, k: number, critere: (c: Cellule | null | undefined) => boolean): number =>
  [0, 1, 2, 3].filter((cote) => { const v = voisin(k, cote); return v >= 0 && critere(g[v]); }).length;

/** Une paire : une entrée visible du sol, une sortie dans un abri entouré de briques. */
function poserPortails(g: (Cellule | null)[], paire: 0 | 1, hasard: Hasard): boolean {
  const cases = g.map((_, k) => k);
  const entrees = cases.filter((k) => !g[k] && k >= 2 * LARGEUR && libreDessous(g, k) && pleinsAutour(g, k, (c) => c?.nature === "portail") === 0);
  const abri = (k: number): number => {
    const briques = pleinsAutour(g, k, estBrique);
    return (libreDessous(g, k) ? 0 : 2) + briques + 0.7 * pleinsAutour(g, k, (c) => c?.nature === "mur") + (g[k] ? -0.6 : 0) + hasard();
  };
  const sorties = cases
    .filter((k) => (!g[k] || (g[k]!.nature === "simple" && g[k]!.facteur <= NORMAL)) && pleinsAutour(g, k, estBrique) >= 2 && !libreDessous(g, k))
    .map((k) => ({ k, note: abri(k) })).sort((a, b) => b.note - a.note).slice(0, 4);
  if (entrees.length === 0 || sorties.length === 0) return false;
  const sortie = choisir(hasard, sorties).k;
  const loin = entrees.filter((k) => k !== sortie && Math.abs((k % LARGEUR) - (sortie % LARGEUR)) + Math.abs(Math.floor(k / LARGEUR) - Math.floor(sortie / LARGEUR)) >= 3);
  if (loin.length === 0) return false;
  const entree = choisir(hasard, loin);
  for (const k of [entree, sortie]) g[k] = { nature: "portail", forme: "carre", orientation: paire, facteur: 0 };
  return true;
}

function poserBlindees(g: (Cellule | null)[], symetrique: boolean, voulues: number, hasard: Hasard): void {
  const candidats = battre(hasard, g.flatMap((c, k) => (c?.nature === "simple" && c.forme === "carre" && c.facteur >= NORMAL ? [k] : [])))
    // Exposées d'abord : un blindage qu'on ne peut pas atteindre ne sert à rien.
    .sort((a, b) => pleinsAutour(g, a, (c) => !!c) - pleinsAutour(g, b, (c) => !!c) + g[b]!.facteur - g[a]!.facteur);
  let posees = 0;
  const faceCommune = hasard() < 0.6 ? 2 : (entier(hasard, 0, 3) as Cote);
  for (const k of candidats) {
    if (posees >= voulues) return;
    if (g[k]?.nature !== "simple") continue;
    for (const [i, kk] of orbite(k, symetrique).entries()) {
      const cible = g[kk];
      if (!estBrique(cible)) continue;
      const face = (i === 1 && faceCommune % 2 === 1 ? (faceCommune + 2) % 4 : faceCommune) as Cote;
      g[kk] = { ...cible, nature: "blindee", forme: "carre", orientation: face, facteur: FORT };
      posees++;
    }
  }
}

function poserSoigneuses(g: (Cellule | null)[], symetrique: boolean, voulues: number, hasard: Hasard): void {
  const note = (k: number): number => pleinsAutour(g, k, estBrique) + (libreDessous(g, k) ? 0 : 1) + (g[k]!.facteur < NORMAL ? 1 : 0);
  const candidats = battre(hasard, g.flatMap((c, k) => (c?.nature === "simple" && c.forme === "carre" ? [k] : [])))
    .sort((a, b) => note(b) - note(a));
  let posees = 0;
  for (const k of candidats) {
    if (posees >= voulues) return;
    if (g[k]?.nature !== "simple" || pleinsAutour(g, k, estBrique) < 2) continue;
    if (pleinsAutour(g, k, (c) => c?.nature === "soigneuse") > 0) continue;
    for (const kk of orbite(k, symetrique)) {
      const cible = g[kk];
      if (!estBrique(cible)) continue;
      g[kk] = { ...cible, nature: "soigneuse", facteur: FAIBLE };
      posees++;
    }
  }
}

/** Cases vides devant une marcheuse, jusqu'à la rangée 8 du plateau. */
function course(g: Composition, k: number, cap: number): number {
  let n = 0, c = k % LARGEUR, r = Math.floor(k / LARGEUR);
  for (;;) {
    c += [0, 1, 0, -1][cap]!; r += [-1, 0, 1, 0][cap]!;
    if (c < 0 || c >= LARGEUR || r < 0 || r > 8 || (r < HAUTEUR && g[r * LARGEUR + c])) return n;
    n++;
  }
}

function poserMarcheuses(g: (Cellule | null)[], symetrique: boolean, voulues: number, hasard: Hasard): void {
  const options: { k: number; cap: Cote; note: number }[] = [];
  g.forEach((c, k) => {
    if (c && (c.nature !== "simple" || c.forme !== "carre")) return;
    // Sur une case vide, seulement au-dessus du tiers bas : elle doit gêner, pas boucher le départ.
    if (!c && Math.floor(k / LARGEUR) > 4) return;
    for (const cap of [0, 1, 2, 3] as const) {
      const libre = course(g, k, cap);
      if (libre < 2 || (cap === 2 && Math.floor(k / LARGEUR) > 4)) continue;
      options.push({ k, cap, note: Math.min(libre, 4) + (c ? 1 : 0) + (cap === 2 ? 0.5 : 0) + 2.5 * hasard() });
    }
  });
  let posees = 0;
  for (const { k, cap } of options.sort((a, b) => b.note - a.note)) {
    if (posees >= voulues) return;
    const cible = g[k];
    if ((cible && cible.nature !== "simple") || course(g, k, cap) < 2) continue;
    const cases = orbite(k, symetrique);
    if (cases.some((kk) => g[kk] && g[kk]!.nature !== "simple")) continue;
    for (const [i, kk] of cases.entries()) {
      const capReel = (i === 1 && cap % 2 === 1 ? (cap + 2) % 4 : cap) as Cote;
      g[kk] = { nature: "marcheuse", forme: "carre", orientation: capReel, facteur: g[kk]?.facteur === FORT ? FORT : NORMAL };
      posees++;
    }
  }
}

/** Rompt la symétrie par une à trois cases : assez pour distinguer la gauche de la droite, pas pour brouiller. */
function rompre(g: (Cellule | null)[], hasard: Hasard): void {
  const simples = battre(hasard, g.flatMap((c, k) => (c?.nature === "simple" && k % LARGEUR !== 3 ? [k] : [])));
  for (const k of simples.slice(0, entier(hasard, 1, 3))) {
    const c = g[k]!;
    if (hasard() < 0.5) g[k] = null;
    else g[k] = { ...c, facteur: c.facteur >= FORT ? FAIBLE : CENTRAL };
  }
}

export interface Recette { readonly vedette: Nouveaute; readonly ingredients: ReadonlySet<Nouveaute> }

/**
 * Nouveautés d'un tableau : seule avec des briques simples au n° 1, avec des triangles aux n° 2 et 3,
 * combinée à partir du n° 4, toutes réunies à l'Épreuve.
 */
export function recette(monde: Monde, numero: number, hasard: Hasard): Recette {
  const vedette = NOUVEAUTES[monde - 1]!, anciennes = NOUVEAUTES.slice(0, monde - 1);
  const ingredients = new Set<Nouveaute>([vedette]);
  if (numero === 10) for (const n of anciennes) ingredients.add(n);
  else if (numero >= 4) {
    // Au moins une ancienne qui ne soit pas le triangle, dès que le monde en a une.
    const autres = battre(hasard, anciennes.filter((n) => n !== "triangle"));
    const combien = Math.min(anciennes.length, numero >= 7 ? 3 : 2);
    if (anciennes.length > 0) ingredients.add("triangle");
    for (const n of autres.slice(0, Math.max(1, combien - 1))) ingredients.add(n);
  } else if (numero >= 2 && monde > 1) ingredients.add("triangle");
  return { vedette, ingredients };
}

/** Compose un tableau sans PV chiffrés, ou null si le motif ne convient pas. */
export function composer(motif: Motif, { vedette, ingredients }: Recette, hasard: Hasard): Composition | null {
  const murs = ingredients.has("mur"), triangles = ingredients.has("triangle");
  let g = lireMotif(motif, murs, triangles, hasard);
  const cloisons = motif.dessin.join("").replace(/[^W5-8]/g, "").length;
  // Une boîte de murs traduite en briques épaisses deviendrait un pâté : la laisser aux tableaux qui ont des murs.
  if (!murs && cloisons > 6) return null;

  if (hasard() < 0.35) {
    const rangees = motif.dessin.map((r, i) => (/[^.]/.test(r) ? i : 0)), bas = Math.max(...rangees);
    g = transformer(g, (k) => (Math.floor(k / LARGEUR) <= bas ? (bas - Math.floor(k / LARGEUR)) * LARGEUR + (k % LARGEUR) : k), RENVERSEE);
  }
  if (hasard() < 0.5) g = transformer(g, reflet, MIROIR);
  if (g.slice(-LARGEUR).every((c) => !c) && hasard() < 0.5) g = [...new Array<null>(LARGEUR).fill(null), ...g.slice(0, -LARGEUR)];
  const symetrique = estSymetrique(g);

  if (triangles) {
    const presents = g.filter((c) => c && c.forme !== "carre").length, voulus = vedette === "triangle" ? 5 : 2;
    if (presents < voulus) biseauter(g, symetrique, voulus - presents + entier(hasard, 0, 2), hasard);
  }
  if (murs && cloisons < (vedette === "mur" ? 3 : 1)) poserMurs(g, symetrique, hasard);
  if (ingredients.has("portail")) {
    if (!poserPortails(g, 0, hasard)) return null;
    if (hasard() < (vedette === "portail" ? 0.35 : 0.15)) poserPortails(g, 1, hasard);
  }
  if (ingredients.has("marcheuse")) poserMarcheuses(g, symetrique, vedette === "marcheuse" ? entier(hasard, 2, 4) : 2, hasard);
  if (ingredients.has("blindee")) poserBlindees(g, symetrique, vedette === "blindee" ? entier(hasard, 3, 5) : 2, hasard);
  if (ingredients.has("soigneuse")) poserSoigneuses(g, symetrique, vedette === "soigneuse" ? entier(hasard, 2, 3) : entier(hasard, 1, 2), hasard);
  if (hasard() < 0.35) rompre(g, hasard);
  return admissible(g, ingredients) ? g : null;
}

/** Contrôles qui ne demandent aucune simulation. */
function admissible(g: Composition, ingredients: ReadonlySet<Nouveaute>): boolean {
  const briques = g.filter(estBrique).length;
  if (briques < 9 || briques > 25) return false;
  const presentes = nouveautesDe(chiffrer(g, 10));
  if (presentes.length !== ingredients.size || presentes.some((n) => !ingredients.has(n))) return false;
  for (let r = 0; r < HAUTEUR; r++) if (g.slice(r * LARGEUR, (r + 1) * LARGEUR).every((c) => c)) return false;

  // Toute brique doit pouvoir être atteinte : on traverse le vide et les briques, jamais les murs.
  const vus = new Set<number>(), aVoir = Array.from({ length: LARGEUR }, (_, c) => (HAUTEUR - 1) * LARGEUR + c);
  while (aVoir.length > 0) {
    const k = aVoir.pop()!, c = g[k];
    if (vus.has(k) || c?.nature === "mur") continue;
    vus.add(k);
    if (c?.nature === "portail") g.forEach((d, i) => { if (d?.nature === "portail" && d.orientation === c.orientation) aVoir.push(i); });
    for (let cote = 0; cote < 4; cote++) { const v = voisin(k, cote); if (v >= 0) aVoir.push(v); }
  }
  return g.every((c, k) => !estBrique(c) || vus.has(k));
}

/** Donne des PV à une composition. */
export function chiffrer(g: Composition, echelle: number): Piece[] {
  const pieces: Piece[] = [];
  g.forEach((c, k) => {
    if (!c) return;
    const base = { id: pieces.length + 1, colonne: k % LARGEUR, rangee: Math.floor(k / LARGEUR) };
    if (c.nature === "mur") { pieces.push({ ...base, type: "mur", forme: c.forme }); return; }
    if (c.nature === "portail") { pieces.push({ ...base, type: "portail", paire: c.orientation === 0 ? 0 : 1 }); return; }
    const pv = Math.max(1, Math.round(echelle * c.facteur)), brique = { ...base, pv, pvMax: pv };
    if (c.nature === "blindee") pieces.push({ ...brique, type: "blindee", forme: "carre", face: c.orientation });
    else if (c.nature === "marcheuse") pieces.push({ ...brique, type: "marcheuse", forme: c.forme, cap: c.orientation });
    else pieces.push({ ...brique, type: c.nature, forme: c.forme });
  });
  return pieces;
}

/** Type et forme de chaque case, sous forme comparable d'un entier par case. */
export type Silhouette = Uint8Array;
const NATURES = ["simple", "blindee", "soigneuse", "marcheuse", "mur", "portail"];

export function silhouette(pieces: readonly Piece[]): Silhouette {
  const s = new Uint8Array(LARGEUR * HAUTEUR);
  for (const p of pieces) {
    s[p.rangee * LARGEUR + p.colonne] = 1 + NATURES.indexOf(p.type) * 5 + (p.type === "portail" || p.type === "bonus" ? 0 : 1 + FORMES.indexOf(p.forme));
  }
  return s;
}

/** Part des cases occupées par l'un ou l'autre tableau dont le type ou la forme diffère. */
export function distance(a: Silhouette, b: Silhouette): number {
  let occupees = 0, differentes = 0;
  for (let k = 0; k < a.length; k++) {
    if (a[k] === 0 && b[k] === 0) continue;
    occupees++;
    if (a[k] !== b[k]) differentes++;
  }
  return occupees === 0 ? 0 : differentes / occupees;
}
