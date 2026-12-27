/**
 * Volée simulée par événements (architecture, § 4). Les billes suivent le même chemin tant qu'aucune brique n'y
 * disparaît : ce chemin est une chaîne de nœuds partagés, chacun mémorisant son prochain contact.
 * Un seul code avec trace (l'application) ou sans (les joueurs simulés), sur des tableaux réutilisés.
 */
import {
  COLONNES, CONTACTS_SANS_DEGAT_MAX, DUREE_MAX, ESPACEMENT, RANGEES, RAYON, RAYON_PORTAIL, SOL,
} from "../constantes.ts";
import type { CibleContact, Evenement } from "../contrat.d.ts";
import { BLINDEE, MUR, NB_CASES, PORTAIL, SIMPLE, VIDE, type Plateau } from "./plateau.ts";

const EPS = 1e-9;
const X_MIN = RAYON, X_MAX = COLONNES - RAYON, PLAFOND = RAYON;
/** Côté de la zone interdite au centre d'une bille autour d'une case. */
const COTE_ZONE = 1 + 2 * RAYON;
const CLE_FIN = Math.round(DUREE_MAX * 1e9);
const BILLES_MAX = 64;

// Hypoténuse, par numéro de forme : la zone vérifie MX·(x − X) + MY·(y − Y) ≤ LIMITE.
const MX = [0, 1, -1, -1, 1];
const MY = [0, 1, 1, -1, -1];
const LIMITE = [0, 1, 0, -1, 0].map((h) => h + RAYON * Math.sqrt(2));

// Faces actives d'un contact, en champ de bits ; les quatre premières suivent l'ordre des côtés du contrat.
const HAUT = 1, DROITE = 2, BAS = 4, GAUCHE = 8, HYPOTENUSE = 16;
const estUneSeuleFace = (faces: number): boolean => (faces & (faces - 1)) === 0;

// Nature du prochain contact d'un nœud.
const INCONNU = 0, PIECE = 1, BORD = 2, PASSAGE = 3, AU_SOL = 4;

// ── Nœuds : position, direction, distance depuis le tir, puis prochain contact mémorisé ──
let capacite = 4096;
let nX = new Float64Array(capacite), nY = new Float64Array(capacite);
let nDx = new Float64Array(capacite), nDy = new Float64Array(capacite);
let nDistance = new Float64Array(capacite);
/** Disque à ignorer en sortant d'un portail (−1 : aucun). */
let nIgnore = new Int32Array(capacite);
let cType = new Uint8Array(capacite);
let cS = new Float64Array(capacite);
/** Case touchée, ou portail d'entrée. */
let cCase = new Int32Array(capacite);
let cBlinde = new Uint8Array(capacite);
/** −1 si une seule pièce est concernée ; sinon, nombre de briques cassées au moment du calcul. */
let cSerie = new Int32Array(capacite);
let cEnfant = new Int32Array(capacite);
let nbNoeuds = 0;

function agrandir(): void {
  capacite *= 2;
  const f = (a: Float64Array): Float64Array<ArrayBuffer> => { const b = new Float64Array(capacite); b.set(a); return b; };
  const n = (a: Int32Array): Int32Array<ArrayBuffer> => { const b = new Int32Array(capacite); b.set(a); return b; };
  const o = (a: Uint8Array): Uint8Array<ArrayBuffer> => { const b = new Uint8Array(capacite); b.set(a); return b; };
  nX = f(nX); nY = f(nY); nDx = f(nDx); nDy = f(nDy); nDistance = f(nDistance); nIgnore = n(nIgnore);
  cType = o(cType); cS = f(cS); cCase = n(cCase); cBlinde = o(cBlinde); cSerie = n(cSerie); cEnfant = n(cEnfant);
}

function creerNoeud(x: number, y: number, dx: number, dy: number, distance: number, ignore: number): number {
  if (nbNoeuds === capacite) agrandir();
  const n = nbNoeuds++;
  nX[n] = x; nY[n] = y; nDx[n] = dx; nDy[n] = dy; nDistance[n] = distance;
  nIgnore[n] = ignore;
  cType[n] = INCONNU;
  return n;
}

// ── État de la volée en cours ──
const masque = new Int32Array(RANGEES + 1);
/** Case de l'autre portail de la paire. */
const jumeau = new Int32Array(NB_CASES);
let cassees = 0;

/** Préparer la recherche de contacts : cases occupées par rangée, portails reliés. */
export function preparer(p: Plateau): void {
  nbNoeuds = 0;
  cassees = 0;
  let premier0 = -1, premier1 = -1;
  for (let r = 0, k = 0; r <= RANGEES; r++) {
    let m = 0;
    for (let c = 0; c < COLONNES; c++, k++) {
      const code = p.code[k]!;
      if (code === VIDE) continue;
      m |= 1 << c;
      if ((code & 7) !== PORTAIL) continue;
      const autre = code >> 6 === 0 ? premier0 : premier1;
      if (autre >= 0) { jumeau[k] = autre; jumeau[autre] = k; }
      else if (code >> 6 === 0) premier0 = k;
      else premier1 = k;
    }
    masque[r] = m;
  }
}

// Contacts à égalité pendant une recherche.
const eS = new Float64Array(16);
const eCase = new Int32Array(16);
const eFaces = new Int32Array(16);

/**
 * Calcule et mémorise le prochain contact du nœud n, et crée le nœud qui le suit.
 * Une pièce arrête la bille au bord d'une zone élargie du rayon ; les coins restent vifs.
 */
function chercher(p: Plateau, n: number): void {
  const x = nX[n]!, y = nY[n]!, dx = nDx[n]!, dy = nDy[n]!, ignore = nIgnore[n]!;
  let nb = 0;
  let mieux = Infinity;

  // Bords. Le sol termine le trajet : inutile de l'associer aux parois.
  let sBordX = Infinity, sBordY = Infinity;
  if (dx > 0) sBordX = (X_MAX - x) / dx;
  else if (dx < 0) sBordX = (X_MIN - x) / dx;
  if (dy < 0) sBordY = (PLAFOND - y) / dy;
  else if (dy > 0) sBordY = (SOL - y) / dy;
  if (sBordX < 0) sBordX = 0;
  if (sBordY < 0) sBordY = 0;
  mieux = sBordX < sBordY ? sBordX : sBordY;

  // Rangées, dans le sens du mouvement.
  let portail = -1;
  let sens: number, r: number, derniere: number;
  if (dy < 0) {
    sens = -1;
    r = Math.min(RANGEES, Math.floor(y + RAYON + EPS));
    derniere = -1;
  } else if (dy > 0) {
    sens = 1;
    r = Math.max(0, Math.ceil(y - 1 - RAYON - EPS));
    derniere = RANGEES + 1;
  } else {
    sens = 1;
    r = Math.max(0, Math.floor(y - RAYON));
    derniere = Math.min(RANGEES, Math.floor(y + RAYON)) + 1;
  }
  for (; r !== derniere; r += sens) {
    let sEntree = 0, sSortie = mieux;
    if (dy < 0) {
      sEntree = (r + 1 + RAYON - y) / dy;
      sSortie = (r - RAYON - y) / dy;
    } else if (dy > 0) {
      sEntree = (r - RAYON - y) / dy;
      sSortie = (r + 1 + RAYON - y) / dy;
    }
    if (sEntree > mieux + EPS) break;
    const m = masque[r]!;
    if (m === 0) continue;
    if (sEntree < 0) sEntree = 0;
    if (sSortie > mieux) sSortie = mieux;
    const xa = x + sEntree * dx, xb = x + sSortie * dx;
    const c1 = Math.max(0, Math.ceil((xa < xb ? xa : xb) - 1 - RAYON - EPS));
    const c2 = Math.min(COLONNES - 1, Math.floor((xa < xb ? xb : xa) + RAYON + EPS));
    for (let c = c1; c <= c2; c++) {
      if ((m & (1 << c)) === 0) continue;
      const k = r * COLONNES + c, code = p.code[k]!;

      if ((code & 7) === PORTAIL) {
        if (k === ignore) continue;
        const ex = c + 0.5 - x, ey = r + 0.5 - y;
        const b = ex * dx + ey * dy;
        if (b <= 0) continue;
        const a = dx * dx + dy * dy;
        const discriminant = b * b - a * (ex * ex + ey * ey - RAYON_PORTAIL * RAYON_PORTAIL);
        if (discriminant <= EPS) continue;
        const s = (b - Math.sqrt(discriminant)) / a;
        if (s >= -EPS && s < mieux) {
          mieux = s < 0 ? 0 : s;
          portail = k;
          nb = 0;
        }
        continue;
      }

      // Zone de la pièce : plus grande borne d'entrée, plus petite borne de sortie.
      const u = x - (c - RAYON), v = y - (r - RAYON);
      let entree = -Infinity, sortie = Infinity, faces = 0;
      if (dx > 0) { entree = -u / dx; sortie = (COTE_ZONE - u) / dx; faces = GAUCHE; }
      else if (dx < 0) { entree = (COTE_ZONE - u) / dx; sortie = -u / dx; faces = DROITE; }
      else if (!(u > EPS && u < COTE_ZONE - EPS)) continue;
      if (dy !== 0) {
        const e = dy > 0 ? -v / dy : (COTE_ZONE - v) / dy;
        const s = dy > 0 ? (COTE_ZONE - v) / dy : -v / dy;
        const face = dy > 0 ? HAUT : BAS;
        if (e > entree + EPS) { entree = e; faces = face; }
        else if (e >= entree - EPS) { if (e > entree) entree = e; faces |= face; }
        if (s < sortie) sortie = s;
      } else if (!(v > EPS && v < COTE_ZONE - EPS)) continue;
      const forme = (code >> 3) & 7;
      if (forme !== 0) {
        const mx = MX[forme]!, my = MY[forme]!;
        const a = mx * dx + my * dy;
        const ecart = mx * (x - c) + my * (y - r) - LIMITE[forme]!;
        if (a < 0) {
          const e = -ecart / a;
          if (e > entree + EPS) { entree = e; faces = HYPOTENUSE; }
          else if (e >= entree - EPS) { if (e > entree) entree = e; faces |= HYPOTENUSE; }
        } else if (a > 0) {
          const s = -ecart / a;
          if (s < sortie) sortie = s;
        } else if (ecart >= -EPS) continue;
      }
      if (entree < -EPS || entree >= sortie - EPS) continue;
      if (entree < 0) entree = 0;
      if (entree > mieux + EPS) continue;
      if (entree < mieux - EPS) nb = 0;
      if (entree < mieux) { mieux = entree; portail = -1; }
      eS[nb] = entree; eCase[nb] = k; eFaces[nb] = faces; nb++;
    }
  }

  cS[n] = mieux;
  cSerie[n] = -1;
  const distance = nDistance[n]! + mieux;
  let px = x + mieux * dx, py = y + mieux * dy;

  if (portail >= 0) {
    const sortie = jumeau[portail]!;
    const colonne = portail % COLONNES, colonneSortie = sortie % COLONNES;
    cType[n] = PASSAGE;
    cCase[n] = portail;
    px += colonneSortie - colonne;
    py += (sortie - colonneSortie - portail + colonne) / COLONNES;
    const enfant = creerNoeud(px, py, dx, dy, distance, sortie);
    cEnfant[n] = enfant;
    return;
  }

  const bordX = sBordX <= mieux + EPS, bordY = sBordY <= mieux + EPS;
  if (bordY && dy > 0) {
    cType[n] = AU_SOL;
    cEnfant[n] = creerNoeud(px < X_MIN ? X_MIN : px > X_MAX ? X_MAX : px, SOL, dx, dy, distance, -1);
    return;
  }
  // Position exacte sur les bords : pas de dérive au fil des rebonds.
  if (bordX) px = dx > 0 ? X_MAX : X_MIN;
  if (bordY) py = PLAFOND;

  // Écarter les contacts dépassés de plus d'EPS par un contact trouvé ensuite.
  let garde = 0;
  for (let i = 0; i < nb; i++) {
    if (eS[i]! > mieux + EPS) continue;
    eCase[garde] = eCase[i]!; eFaces[garde] = eFaces[i]!; garde++;
  }
  nb = garde;

  let rx = dx, ry = dy;
  if (nb === 0) {
    if (bordX) rx = -rx;
    if (bordY) ry = -ry;
    cType[n] = BORD;
    cCase[n] = -1;
    cBlinde[n] = 0;
    const enfant = creerNoeud(px, py, rx, ry, distance, -1);
    cEnfant[n] = enfant;
    return;
  }

  if (nb === 1 && !bordX && !bordY) {
    const faces = eFaces[0]!;
    if (faces === GAUCHE || faces === DROITE) rx = -dx;
    else if (faces === HAUT || faces === BAS) ry = -dy;
    else if (faces === HYPOTENUSE) {
      // hg et bd : (−dy, −dx) ; hd et bg : (dy, dx).
      const signe = MX[(p.code[eCase[0]!]! >> 3) & 7] === MY[(p.code[eCase[0]!]! >> 3) & 7] ? -1 : 1;
      rx = signe * dy;
      ry = signe * dx;
    } else { rx = -dx; ry = -dy; }
  } else {
    // Ordre des pièces : la plus basse, puis la plus à gauche ; les bords en dernier.
    for (let i = 1; i < nb; i++) {
      const k = eCase[i]!, f = eFaces[i]!;
      const rang = rangDeContact(k);
      let j = i - 1;
      while (j >= 0 && rangDeContact(eCase[j]!) > rang) { eCase[j + 1] = eCase[j]!; eFaces[j + 1] = eFaces[j]!; j--; }
      eCase[j + 1] = k; eFaces[j + 1] = f;
    }
    let stable = false;
    for (let passage = 0; passage < 4 && !stable; passage++) {
      stable = true;
      for (let i = 0; i < nb; i++) {
        const faces = eFaces[i]!;
        if (!estUneSeuleFace(faces) || !entrePar(p, eCase[i]!, faces, rx, ry)) continue;
        stable = false;
        if (faces === GAUCHE || faces === DROITE) rx = -rx;
        else if (faces === HAUT || faces === BAS) ry = -ry;
        else {
          const forme = (p.code[eCase[i]!]! >> 3) & 7, signe = MX[forme] === MY[forme] ? -1 : 1;
          const ancien = rx;
          rx = signe * ry;
          ry = signe * ancien;
        }
      }
      if (bordX && rx * dx > 0) { rx = -rx; stable = false; }
      if (bordY && ry < 0) { ry = -ry; stable = false; }
    }
    if (!stable) { rx = -dx; ry = -dy; }
    for (let i = 0; i < nb; i++) {
      const faces = eFaces[i]!;
      if (estUneSeuleFace(faces)) continue;
      let toutes = true;
      for (let face = 1; face <= HYPOTENUSE; face <<= 1) {
        if ((faces & face) !== 0 && !entrePar(p, eCase[i]!, face, rx, ry)) toutes = false;
      }
      if (toutes) { rx = -dx; ry = -dy; }
    }
  }

  const touchee = eCase[0]!, code = p.code[touchee]!;
  cType[n] = PIECE;
  cCase[n] = touchee;
  cBlinde[n] = (code & 7) === BLINDEE && faceTouchee(eFaces[0]!, rx, ry, code >> 6) === code >> 6 ? 1 : 0;
  if (nb > 1) cSerie[n] = cassees;
  const enfant = creerNoeud(px, py, rx, ry, distance, -1);
  cEnfant[n] = enfant;
}

/** Plus petit = prioritaire : rangée la plus basse, puis colonne la plus à gauche. */
function rangDeContact(k: number): number {
  const colonne = k % COLONNES;
  return colonne * 2 - k;
}

/** La direction (dx, dy) entre-t-elle dans la pièce par cette face ? */
function entrePar(p: Plateau, k: number, face: number, dx: number, dy: number): boolean {
  if (face === HAUT) return dy > 0;
  if (face === BAS) return dy < 0;
  if (face === GAUCHE) return dx > 0;
  if (face === DROITE) return dx < 0;
  const forme = (p.code[k]! >> 3) & 7;
  return MX[forme]! * dx + MY[forme]! * dy < 0;
}

/** Côté (0 à 3) d'une pièce carrée le plus proche de la direction du rebond ; à égalité, la face blindée. */
function faceTouchee(faces: number, dx: number, dy: number, blindage: number): number {
  let meilleure = -1, produitMax = -Infinity;
  for (let cote = 0; cote < 4; cote++) {
    if ((faces & (1 << cote)) === 0) continue;
    const produit = cote === 0 ? -dy : cote === 1 ? dx : cote === 2 ? dy : -dx;
    if (produit > produitMax || (produit === produitMax && cote === blindage)) {
      produitMax = produit;
      meilleure = cote;
    }
  }
  return meilleure;
}

// ── Déroulé ──

export interface BilanVolee {
  degats: number;
  coupsSurBlindage: number;
  /** Prochain point de tir. */
  tirX: number;
  duree: number;
  piegees: number;
  /** Briques encore debout. */
  briques: number;
  victoire: boolean;
}

/** Résultat de la dernière volée simulée. Objet réutilisé : lire avant la volée suivante. */
export const bilan: BilanVolee = {
  degats: 0, coupsSurBlindage: 0, tirX: 0, duree: 0, piegees: 0, briques: 0, victoire: false,
};

export interface Trace {
  readonly trajets: number[][];
  readonly evenements: Evenement[];
}

const cle = new Float64Array(BILLES_MAX);
const noeud = new Int32Array(BILLES_MAX);
const sansDegat = new Int32Array(BILLES_MAX);
const tombe = new Uint8Array(BILLES_MAX);
const chuteX = new Float64Array(BILLES_MAX);
const chuteY = new Float64Array(BILLES_MAX);
const chuteT = new Float64Array(BILLES_MAX);

/**
 * Joue une volée sur p, qui est modifié : PV retirés, briques cassées effacées. Résultat dans « bilan ».
 * sansFin = mode infini : casser la dernière brique n'arrête pas la volée.
 */
export function simulerVolee(
  p: Plateau, tirX: number, dx: number, dy: number, billes: number, sansFin: boolean, trace: Trace | null,
): void {
  preparer(p);
  let briques = 0;
  for (let k = 0; k < NB_CASES; k++) if ((p.code[k]! & 7) >= SIMPLE) briques++;
  let degats = 0, coupsSurBlindage = 0, piegees = 0, duree = 0, prochainTir = tirX;
  let auSol = false, victoire = false, echeancePassee = false;

  const racine = creerNoeud(tirX, SOL, dx, dy, 0, -1);
  chercher(p, racine);
  for (let b = 0; b < billes; b++) {
    noeud[b] = racine;
    sansDegat[b] = 0;
    tombe[b] = 0;
    cle[b] = Math.round((b * ESPACEMENT + cS[racine]!) * 1e9);
    if (trace) trace.trajets.push([b * ESPACEMENT, tirX, SOL]);
  }

  const lacher = (b: number, t: number, x: number, y: number, motif: "contacts" | "duree"): void => {
    tombe[b] = 1;
    piegees++;
    chuteX[b] = x; chuteY[b] = y; chuteT[b] = t;
    cle[b] = Math.round((t + SOL - y) * 1e9);
    if (trace) trace.evenements.push({ type: "chute", t, bille: b, x, y, motif });
  };

  const atterrir = (b: number, t: number, x: number): void => {
    cle[b] = Infinity;
    if (t > duree) duree = t;
    if (trace) {
      trace.trajets[b]!.push(t, x, SOL);
      trace.evenements.push({ type: "sol", t, bille: b, x, premiere: !auSol });
    }
    if (!auSol) { auSol = true; prochainTir = x; }
  };

  while (!victoire) {
    let b = -1, c = Infinity;
    for (let i = 0; i < billes; i++) if (cle[i]! < c) { c = cle[i]!; b = i; }
    if (b < 0) break;

    if (c > CLE_FIN && !echeancePassee) {
      // Fin du temps : toutes les billes encore en vol tombent de là où elles sont.
      echeancePassee = true;
      for (let i = 0; i < billes; i++) {
        if (cle[i] === Infinity || tombe[i] === 1) continue;
        const n = noeud[i]!, s = DUREE_MAX - i * ESPACEMENT - nDistance[n]!;
        const x = nX[n]! + s * nDx[n]!, y = nY[n]! + s * nDy[n]!;
        if (trace) trace.trajets[i]!.push(DUREE_MAX, x, y);
        lacher(i, DUREE_MAX, x, y, "duree");
      }
      continue;
    }
    if (tombe[b] === 1) {
      atterrir(b, chuteT[b]! + SOL - chuteY[b]!, chuteX[b]!);
      continue;
    }

    const n = noeud[b]!;
    if (cType[n] === PIECE && (cSerie[n]! < 0 ? p.code[cCase[n]!] === VIDE : cSerie[n] !== cassees)) chercher(p, n);
    // Une autre bille a pu recalculer ce nœud entre-temps : ne jouer que si l'instant est toujours le bon.
    const attendue = Math.round((b * ESPACEMENT + nDistance[n]! + cS[n]!) * 1e9);
    if (attendue !== c) { cle[b] = attendue; continue; }

    const type = cType[n]!, enfant = cEnfant[n]!;
    const t = b * ESPACEMENT + nDistance[enfant]!;
    if (type === AU_SOL) { atterrir(b, t, nX[enfant]!); continue; }

    let blesse = false;
    if (type === PASSAGE) {
      if (trace) {
        trace.trajets[b]!.push(t, nX[n]! + cS[n]! * nDx[n]!, nY[n]! + cS[n]! * nDy[n]!, t, nX[enfant]!, nY[enfant]!);
        trace.evenements.push({
          type: "portail", t, bille: b, entree: p.id[cCase[n]!]!, sortie: p.id[jumeau[cCase[n]!]!]!,
        });
      }
    } else {
      const k = cCase[n]!;
      let cible: CibleContact = "bord", piece: number | null = null, pv = 0;
      if (type === PIECE) {
        piece = p.id[k]!;
        if ((p.code[k]! & 7) === MUR) cible = "mur";
        else if (cBlinde[n] === 1) { cible = "blindage"; pv = p.pv[k]!; coupsSurBlindage++; }
        else {
          cible = "brique";
          blesse = true;
          degats++;
          pv = p.pv[k]! - 1;
          p.pv[k] = pv;
          if (pv === 0) {
            p.code[k] = VIDE; p.pvMax[k] = 0; p.id[k] = 0;
            const colonne = k % COLONNES;
            masque[(k - colonne) / COLONNES]! &= ~(1 << colonne);
            cassees++;
            briques--;
          }
        }
      }
      if (trace) {
        const x = nX[enfant]!, y = nY[enfant]!;
        trace.trajets[b]!.push(t, x, y);
        trace.evenements.push({ type: "contact", t, bille: b, x, y, dx: nDx[enfant]!, dy: nDy[enfant]!, cible, piece, pv });
      }
      if (blesse && briques === 0 && !sansFin) {
        victoire = true;
        duree = t;
        if (trace) finirEnVol(trace, billes, b, t);
        break;
      }
    }

    noeud[b] = enfant;
    sansDegat[b] = blesse ? 0 : sansDegat[b]! + 1;
    if (sansDegat[b]! >= CONTACTS_SANS_DEGAT_MAX) {
      lacher(b, t, nX[enfant]!, nY[enfant]!, "contacts");
      continue;
    }
    if (cType[enfant] === INCONNU) chercher(p, enfant);
    cle[b] = Math.round((b * ESPACEMENT + nDistance[enfant]! + cS[enfant]!) * 1e9);
  }

  bilan.degats = degats;
  bilan.coupsSurBlindage = coupsSurBlindage;
  bilan.tirX = prochainTir;
  bilan.duree = duree;
  bilan.piegees = piegees;
  bilan.briques = briques;
  bilan.victoire = victoire;
}

/** Victoire : chaque trajet s'arrête en vol à l'instant t. */
function finirEnVol(trace: Trace, billes: number, gagnante: number, t: number): void {
  for (let i = 0; i < billes; i++) {
    if (i === gagnante || cle[i] === Infinity || i * ESPACEMENT >= t) continue;
    if (tombe[i] === 1) {
      trace.trajets[i]!.push(t, chuteX[i]!, chuteY[i]! + t - chuteT[i]!);
      continue;
    }
    const n = noeud[i]!, s = t - i * ESPACEMENT - nDistance[n]!;
    trace.trajets[i]!.push(t, nX[n]! + s * nDx[n]!, nY[n]! + s * nDy[n]!);
  }
  trace.evenements.push({ type: "victoire", t });
}

// ── Aperçu ──

export interface ContactApercu { x: number; y: number; cible: CibleContact; piece: number | null }

/** Trajet de la première bille seule, jusqu'à « nombre » rebonds. p est modifié : lui passer une copie. */
export function tracerPremiereBille(
  p: Plateau, tirX: number, dx: number, dy: number, nombre: number,
): { trajet: number[]; contacts: ContactApercu[] } {
  preparer(p);
  const trajet = [0, tirX, SOL];
  const contacts: ContactApercu[] = [];
  let n = creerNoeud(tirX, SOL, dx, dy, 0, -1);
  for (let sansCoup = 1; ; sansCoup++) {
    chercher(p, n);
    const enfant = cEnfant[n]!, type = cType[n]!, t = nDistance[enfant]!;
    const x = nX[enfant]!, y = nY[enfant]!;
    if (type === PASSAGE) trajet.push(t, nX[n]! + cS[n]! * nDx[n]!, nY[n]! + cS[n]! * nDy[n]!);
    trajet.push(t, x, y);
    if (type === AU_SOL) break;
    if (type === PASSAGE) {
      // Même règle qu'en volée : une bille qui tourne entre deux portails finit par tomber.
      if (sansCoup >= CONTACTS_SANS_DEGAT_MAX) { trajet.push(t + SOL - y, x, SOL); break; }
    } else {
      const k = cCase[n]!;
      const code = type === PIECE ? p.code[k]! : 0;
      const cible = type === BORD ? "bord" : (code & 7) === MUR ? "mur" : cBlinde[n] === 1 ? "blindage" : "brique";
      contacts.push({ x, y, cible, piece: type === PIECE ? p.id[k]! : null });
      if (contacts.length === nombre) break;
      if (cible === "brique") {
        sansCoup = 0;
        if (--p.pv[k]! === 0) {
          p.code[k] = VIDE;
          const colonne = k % COLONNES;
          masque[(k - colonne) / COLONNES]! &= ~(1 << colonne);
        }
      }
    }
    n = enfant;
  }
  return { trajet, contacts };
}
