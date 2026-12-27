/** Hasard reproductible : mêmes graines, mêmes tirages, sur tout appareil. */

/** Mélange des entiers 32 bits en un seul (étapes finales de MurmurHash3). */
export function melanger(...valeurs: readonly number[]): number {
  let h = 0x9e3779b9;
  for (const v of valeurs) {
    let k = Math.imul(v | 0, 0xcc9e2d51);
    k = (k << 15) | (k >>> 17);
    h ^= Math.imul(k, 0x1b873593);
    h = (h << 13) | (h >>> 19);
    h = (Math.imul(h, 5) + 0xe6546b64) | 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Empreinte 32 bits d'un texte (FNV-1a). */
export function hacherTexte(texte: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Suite de nombres dans [0, 1[ (mulberry32). */
export type Hasard = () => number;

export function creerHasard(graine: number): Hasard {
  let a = graine | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Entier de min à max compris. */
export function entier(hasard: Hasard, min: number, max: number): number {
  return min + Math.floor(hasard() * (max - min + 1));
}

export function choisir<T>(hasard: Hasard, liste: readonly T[]): T {
  if (liste.length === 0) throw new Error("Tirage dans une liste vide");
  return liste[Math.floor(hasard() * liste.length)]!;
}

/** Copie mélangée (Fisher-Yates). */
export function battre<T>(hasard: Hasard, liste: readonly T[]): T[] {
  const copie = [...liste];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1));
    const tampon = copie[i]!;
    copie[i] = copie[j]!;
    copie[j] = tampon;
  }
  return copie;
}
