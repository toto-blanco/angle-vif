/**
 * Seconde écriture de la volée, faite pour être évidente et non rapide : chaque bille a son propre trajet, chaque
 * recherche teste toutes les pièces, et rien n'est mémorisé d'un événement à l'autre.
 */
import {
  COLONNES, CONTACTS_SANS_DEGAT_MAX, DUREE_MAX, ESPACEMENT, RAYON, RAYON_PORTAIL, SOL,
} from "../../src/constantes.ts";
import type { EtatPartie, Portail } from "../../src/contrat.d.ts";
import { DX, DY } from "../../src/moteur/angles.ts";

const EPS = 1e-9;

interface Face { nx: number; ny: number; c: number; cote: number }
interface Obstacle { id: number; colonne: number; rangee: number; pv: number; blindage: number; mur: boolean; faces: Face[] }
interface Contact { s: number; obstacle: Obstacle | null; faces: Face[] }
interface Bille { x: number; y: number; dx: number; dy: number; t: number; ignore: number; sansDegat: number; chute: boolean; fini: boolean }

export interface ResultatBrut { degats: number; coups: number; tirX: number; duree: number; piegees: number; victoire: boolean; pv: Map<number, number>; journal: string[] }

function zone(X: number, Y: number, forme: string): Face[] {
  const faces: Face[] = [
    { nx: 0, ny: -1, c: -(Y - RAYON), cote: 0 }, { nx: 1, ny: 0, c: X + 1 + RAYON, cote: 1 },
    { nx: 0, ny: 1, c: Y + 1 + RAYON, cote: 2 }, { nx: -1, ny: 0, c: -(X - RAYON), cote: 3 },
  ];
  const oblique = { hg: [1, 1, 1], hd: [-1, 1, 0], bd: [-1, -1, -1], bg: [1, -1, 0] }[forme];
  if (oblique) {
    const [mx, my, h] = oblique as [number, number, number];
    faces.push({ nx: mx / Math.SQRT2, ny: my / Math.SQRT2, c: (mx * X + my * Y + h) / Math.SQRT2 + RAYON, cote: 4 });
  }
  return faces;
}

function contactAvec(b: Bille, faces: Face[]): { s: number; faces: Face[] } | null {
  let entree = -Infinity, sortie = Infinity;
  const entrees: { s: number; face: Face }[] = [];
  for (const face of faces) {
    const vitesse = b.dx * face.nx + b.dy * face.ny, ecart = b.x * face.nx + b.y * face.ny - face.c;
    if (Math.abs(vitesse) < 1e-12) {
      if (ecart >= -EPS) return null;
    } else if (vitesse < 0) {
      entrees.push({ s: -ecart / vitesse, face });
      entree = Math.max(entree, -ecart / vitesse);
    } else sortie = Math.min(sortie, -ecart / vitesse);
  }
  if (entree < -EPS || entree >= sortie - EPS) return null;
  return { s: Math.max(0, entree), faces: entrees.filter((e) => e.s >= entree - EPS).map((e) => e.face) };
}

export function voleeBrute(etat: EtatPartie, angle: number): ResultatBrut {
  const obstacles = new Set<Obstacle>();
  const portails: Portail[] = [];
  for (const p of etat.pieces) {
    if (p.type === "bonus") continue; // traversé sans effet sur le trajet
    if (p.type === "portail") { portails.push(p); continue; }
    obstacles.add({
      id: p.id, colonne: p.colonne, rangee: p.rangee, pv: p.type === "mur" ? 0 : p.pv, mur: p.type === "mur",
      blindage: p.type === "blindee" ? p.face : -1, faces: zone(p.colonne, p.rangee, p.forme),
    });
  }
  const bords: Face[] = [{ nx: 1, ny: 0, c: RAYON, cote: 1 }, { nx: -1, ny: 0, c: -(COLONNES - RAYON), cote: 3 }, { nx: 0, ny: 1, c: RAYON, cote: 2 }];
  const billes: Bille[] = Array.from({ length: etat.billes }, (_, i) => ({
    x: etat.tirX, y: SOL, dx: DX[angle]!, dy: DY[angle]!, t: i * ESPACEMENT, ignore: -1, sansDegat: 0, chute: false, fini: false,
  }));
  const r: ResultatBrut = { degats: 0, coups: 0, tirX: etat.tirX, duree: 0, piegees: 0, victoire: false, pv: new Map(), journal: [] };
  let premiere = true, echeance = false;

  const suivant = (b: Bille): { s: number; genre: "sol" | "portail" | "contact"; contacts: Contact[]; portail?: Portail } => {
    if (b.chute) return { s: SOL - b.y, genre: "sol", contacts: [] };
    const contacts: Contact[] = [];
    for (const bord of bords) {
      const vitesse = b.dx * bord.nx + b.dy * bord.ny;
      if (vitesse < 0) contacts.push({ s: Math.max(0, -(b.x * bord.nx + b.y * bord.ny - bord.c) / vitesse), obstacle: null, faces: [bord] });
    }
    for (const o of obstacles) {
      const c = contactAvec(b, o.faces);
      if (c) contacts.push({ s: c.s, obstacle: o, faces: c.faces });
    }
    const sSol = b.dy > 0 ? (SOL - b.y) / b.dy : Infinity;
    let s = Math.min(sSol, ...contacts.map((c) => c.s));
    let portail: Portail | undefined;
    for (const p of portails) {
      if (p.id === b.ignore) continue;
      const ex = p.colonne + 0.5 - b.x, ey = p.rangee + 0.5 - b.y, avance = ex * b.dx + ey * b.dy;
      const d2 = b.dx * b.dx + b.dy * b.dy, delta = avance * avance - d2 * (ex * ex + ey * ey - RAYON_PORTAIL ** 2);
      if (avance <= 0 || delta <= EPS) continue;
      const racine = (avance - Math.sqrt(delta)) / d2;
      if (racine < s) { s = racine; portail = p; }
    }
    if (portail) return { s, genre: "portail", contacts: [], portail };
    if (sSol <= s + EPS) return { s, genre: "sol", contacts: [] };
    return { s, genre: "contact", contacts: contacts.filter((c) => c.s <= s + EPS) };
  };

  const scalaire = (f: Face, dx: number, dy: number): number => f.nx * dx + f.ny * dy;

  for (;;) {
    let choix = -1, cleMin = Infinity, evenement: ReturnType<typeof suivant> | null = null;
    billes.forEach((b, i) => {
      if (b.fini) return;
      const e = suivant(b), cle = Math.round((b.t + e.s) * 1e9);
      if (cle < cleMin) { cleMin = cle; choix = i; evenement = e; }
    });
    if (choix < 0) break;
    if (cleMin > DUREE_MAX * 1e9 && !echeance) {
      echeance = true;
      for (const b of billes) {
        if (b.fini || b.chute) continue;
        const s = DUREE_MAX - b.t;
        b.x += s * b.dx; b.y += s * b.dy; b.t = DUREE_MAX; b.chute = true;
        r.piegees++;
      }
      continue;
    }
    const b = billes[choix]!, e = evenement! as ReturnType<typeof suivant>;
    b.t += e.s;
    if (e.genre === "sol") {
      if (!b.chute) b.x += e.s * b.dx;
      b.fini = true;
      r.duree = Math.max(r.duree, b.t);
      if (premiere) { premiere = false; r.tirX = b.x; }
      r.journal.push(`${choix} sol`);
      continue;
    }
    b.x += e.s * b.dx; b.y += e.s * b.dy;
    let degat = false;
    if (e.genre === "portail") {
      const autre = portails.find((p) => p.paire === e.portail!.paire && p !== e.portail)!;
      b.x += autre.colonne - e.portail!.colonne; b.y += autre.rangee - e.portail!.rangee;
      b.ignore = autre.id;
      r.journal.push(`${choix} portail ${e.portail!.id}`);
    } else {
      b.ignore = -1;
      const contacts = [...e.contacts].sort((p, q) => {
        if (!p.obstacle || !q.obstacle) return (p.obstacle ? 0 : 1) - (q.obstacle ? 0 : 1);
        return q.obstacle.rangee - p.obstacle.rangee || p.obstacle.colonne - q.obstacle.colonne;
      });
      let dx = b.dx, dy = b.dy, reflechi = true;
      for (let passage = 1; reflechi; passage++) {
        reflechi = false;
        for (const c of contacts) {
          const f = c.faces[0]!;
          if (c.faces.length > 1 || scalaire(f, dx, dy) >= -1e-12) continue;
          reflechi = true;
          // Symétrie exacte pour les faces droites, arrondie pour l'hypoténuse.
          const p = scalaire(f, dx, dy);
          if (f.cote === 4) { const mx = Math.sign(f.nx), my = Math.sign(f.ny), q = mx * dx + my * dy; dx -= q * mx; dy -= q * my; }
          else { dx -= 2 * p * f.nx; dy -= 2 * p * f.ny; }
        }
        if (reflechi && passage === 4) { dx = -b.dx; dy = -b.dy; break; }
      }
      for (const c of contacts) {
        if (c.faces.length > 1 && c.faces.every((f) => scalaire(f, dx, dy) < 0)) { dx = -b.dx; dy = -b.dy; }
      }
      const { obstacle, faces } = contacts[0]!;
      if (obstacle && !obstacle.mur) {
        const produits = faces.map((f) => scalaire(f, dx, dy)), max = Math.max(...produits);
        const blinde = faces.some((f, i) => f.cote === obstacle.blindage && produits[i]! >= max - 1e-12);
        if (blinde) r.coups++;
        else {
          degat = true;
          r.degats++;
          if (--obstacle.pv === 0) obstacles.delete(obstacle);
        }
      }
      r.journal.push(`${choix} ${obstacle?.id ?? "bord"}`);
      b.dx = dx; b.dy = dy;
      if (degat && !etat.infini && ![...obstacles].some((o) => !o.mur)) {
        r.victoire = true;
        r.duree = b.t;
        break;
      }
    }
    b.sansDegat = degat ? 0 : b.sansDegat + 1;
    if (b.sansDegat >= CONTACTS_SANS_DEGAT_MAX) { b.chute = true; r.piegees++; }
  }
  for (const o of obstacles) if (!o.mur) r.pv.set(o.id, o.pv);
  return r;
}
