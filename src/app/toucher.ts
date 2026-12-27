/**
 * Règle générale des boutons : un toucher ne presse que le bouton sur lequel le doigt s'est posé.
 * Android et Chromium cherchent la cible d'un « clic » au moment du lever : sans cette garde, un doigt posé sur le plateau
 * pour accélérer presserait le bouton d'un panneau apparu entre-temps sous lui.
 */
const boutonDe = (cible: EventTarget | null): Element | null => (cible instanceof Element ? cible.closest("button") : null);

/** À installer avant tout autre écouteur. « presse » est appelée pour chaque clic accepté sur un bouton. */
export function garderLesBoutons(presse: () => void): void {
  /** Bouton (ou rien) sous chaque pointeur au moment où il s'est posé. */
  const poses = new Map<number, Element | null>();
  /** Celui du dernier pointeur levé : c'est lui qui produit le clic suivant. undefined : clic sans pointeur (clavier, lecteur d'écran). */
  let leve: Element | null | undefined;

  document.addEventListener("pointerdown", (e) => {
    poses.set(e.pointerId, boutonDe(e.target));
    leve = undefined;
  }, true);
  document.addEventListener("pointerup", (e) => {
    leve = poses.get(e.pointerId) ?? null;
    poses.delete(e.pointerId);
  }, true);
  document.addEventListener("pointercancel", (e) => void poses.delete(e.pointerId), true);
  document.addEventListener("click", (e) => {
    const bouton = boutonDe(e.target);
    const origine = leve;
    leve = undefined;
    if (!bouton) return;
    if (origine !== undefined && origine !== bouton) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    presse();
  }, true);
}
