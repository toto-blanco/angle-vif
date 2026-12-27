/** Accès au téléphone, avec repli dans un navigateur. Ce que Android offre, et rien de plus. */
import type { Magasin } from "./partie/sauvegarde.ts";

export const magasin: Magasin = {
  lire: (cle) => (window.Android ? window.Android.lire(cle) : localStorage.getItem(cle)),
  ecrire: (cle, valeur) => {
    if (window.Android) window.Android.ecrire(cle, valeur);
    else localStorage.setItem(cle, valeur);
  },
};

function brut(ms: number): void {
  if (window.Android) window.Android.vibrer(ms);
  else if (navigator.vibrate) navigator.vibrate(ms);
}

/** Écart minimal entre deux vibrations de casse : au-delà, le moteur du téléphone bourdonne en continu. */
const ECART_CASSE = 110;

export class Vibrations {
  actives = true;
  private derniere = 0;

  lacher(): void { this.une(14); }
  casse(): void {
    const maintenant = performance.now();
    if (maintenant - this.derniere < ECART_CASSE) return;
    this.derniere = maintenant;
    this.une(12);
  }
  danger(): void {
    this.une(24);
    setTimeout(() => this.une(24), 130);
  }
  defaite(): void { this.une(200); }
  victoire(): void { this.une(40); }

  private une(ms: number): void {
    if (this.actives) brut(ms);
  }
}
