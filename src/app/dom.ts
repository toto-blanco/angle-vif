/** Fabrique d'éléments, sans bibliothèque. Le texte passe toujours par textContent ; « svg » est réservé à nos dessins. */
export interface Attributs {
  readonly classe?: string;
  readonly texte?: string;
  readonly svg?: string;
  readonly clic?: () => void;
  readonly attributs?: Readonly<Record<string, string>>;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  balise: K, a: Attributs = {}, ...enfants: readonly (Node | string | null)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(balise);
  if (a.classe) e.className = a.classe;
  if (a.svg) e.innerHTML = a.svg;
  if (a.texte !== undefined) e.append(a.texte);
  if (a.clic) e.addEventListener("click", a.clic);
  for (const [nom, valeur] of Object.entries(a.attributs ?? {})) e.setAttribute(nom, valeur);
  if (balise === "button" && !a.attributs?.["type"]) e.setAttribute("type", "button");
  for (const enfant of enfants) if (enfant !== null) e.append(enfant);
  return e;
}

export function trouver(id: string): HTMLElement {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Élément absent : #${id}`);
  return e;
}

/** Bouton plein (action principale) ou en contour. Le coin coupé est la signature du jeu. */
export function bouton(texte: string, clic: () => void, genre: "plein" | "contour" | "discret" = "contour", precision?: string): HTMLButtonElement {
  return h("button", { classe: `bouton ${genre}`, clic }, h("span", { classe: "libelle", texte }), precision ? h("span", { classe: "precision", texte: precision }) : null);
}
