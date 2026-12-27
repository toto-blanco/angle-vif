/** Grilles en texte lisible (format décrit dans le contrat, GrilleTexte). */
import { COLONNES, RANGEE_DEPART_MAX } from "../constantes.ts";
import type { Cote, Forme, GrilleTexte, Piece } from "../contrat.d.ts";

const LETTRES: Readonly<Record<string, Forme>> = { a: "hg", b: "hd", c: "bd", d: "bg" };
const SIGNES = "^>v<";
const MOTIF = /^(?:(#)([abcd]?)|P([12])|([BSM]?)([1-9]\d*)([abcd]?)([\^>v<]?)|(\+))$/;

export function lireGrille(grille: GrilleTexte): readonly Piece[] {
  const rangees = grille.split("/");
  if (rangees.length > RANGEE_DEPART_MAX + 1) {
    throw new Error(`Grille : ${rangees.length} rangées, ${RANGEE_DEPART_MAX + 1} au plus`);
  }
  const pieces: Piece[] = [];
  const portails = [0, 0];
  rangees.forEach((texte, rangee) => {
    const cases = texte.trim().split(/\s+/);
    if (cases.length !== COLONNES) {
      throw new Error(`Grille, rangée ${rangee + 1} : ${cases.length} cases au lieu de ${COLONNES}`);
    }
    cases.forEach((mot, colonne) => {
      if (mot === ".") return;
      const refuser = (raison: string): never => {
        throw new Error(`Grille, rangée ${rangee + 1}, colonne ${colonne + 1}, « ${mot} » : ${raison}`);
      };
      const m = MOTIF.exec(mot);
      if (!m) return refuser("pièce inconnue");
      const id = pieces.length + 1;
      const [, mur, formeMur, paire, type, chiffres, lettre, signe, bonus] = m;
      if (bonus) {
        pieces.push({ type: "bonus", id, colonne, rangee });
        return;
      }
      if (paire) {
        const numero = paire === "1" ? 0 : 1;
        portails[numero]!++;
        pieces.push({ type: "portail", id, colonne, rangee, paire: numero });
        return;
      }
      if (mur) {
        pieces.push({ type: "mur", id, colonne, rangee, forme: LETTRES[formeMur ?? ""] ?? "carre" });
        return;
      }
      const pv = Number(chiffres), forme = LETTRES[lettre ?? ""] ?? "carre";
      const cote = signe ? (SIGNES.indexOf(signe) as Cote) : null;
      if ((type === "B" || type === "M") !== (cote !== null)) return refuser(cote === null ? "direction absente" : "direction en trop");
      if (type === "B") {
        if (forme !== "carre") return refuser("une blindée est carrée");
        pieces.push({ type: "blindee", id, colonne, rangee, pv, pvMax: pv, forme, face: cote! });
      } else if (type === "M") {
        pieces.push({ type: "marcheuse", id, colonne, rangee, pv, pvMax: pv, forme, cap: cote! });
      } else {
        pieces.push({ type: type === "S" ? "soigneuse" : "simple", id, colonne, rangee, pv, pvMax: pv, forme });
      }
    });
  });
  portails.forEach((nombre, i) => {
    if (nombre !== 0 && nombre !== 2) throw new Error(`Grille : ${nombre} portail(s) P${i + 1} au lieu de 2`);
  });
  return pieces;
}

export function ecrireGrille(pieces: readonly Piece[]): GrilleTexte {
  let derniere = 0;
  for (const p of pieces) derniere = Math.max(derniere, p.rangee);
  const cases = Array.from({ length: derniere + 1 }, () => new Array<string>(COLONNES).fill("."));
  for (const p of pieces) {
    const lettre = p.type === "portail" || p.type === "bonus" ? "" : { carre: "", hg: "a", hd: "b", bd: "c", bg: "d" }[p.forme];
    let mot: string;
    switch (p.type) {
      case "mur": mot = `#${lettre}`; break;
      case "portail": mot = `P${p.paire + 1}`; break;
      case "bonus": mot = "+"; break;
      case "simple": mot = `${p.pv}${lettre}`; break;
      case "soigneuse": mot = `S${p.pv}${lettre}`; break;
      case "blindee": mot = `B${p.pv}${SIGNES[p.face]}`; break;
      case "marcheuse": mot = `M${p.pv}${lettre}${SIGNES[p.cap]}`; break;
    }
    cases[p.rangee]![p.colonne] = mot;
  }
  return cases.map((r) => r.join(" ")).join("/");
}
