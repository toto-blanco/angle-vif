/**
 * Sons synthétisés : aucun fichier. Le contexte naît au premier toucher et s'endort en pause.
 * Vingt billes peuvent frapper dans la même image : les notes sont espacées, leur nombre borné, et leur volume baisse
 * quand elles se pressent.
 */
import type { Evenement } from "../contrat.d.ts";

/** Pentatonique : quel que soit l'ordre des contacts, deux notes voisines s'accordent. */
const GAMME: readonly number[] = [0, 3, 5, 7, 10];
const BASE = 220;
const NOTES_MAX = 14;
const VOIX_MAX = 8;
const ECART_MIN = 0.034;

type Timbre = "brique" | "blindee" | "soigneuse" | "marcheuse" | "blindage" | "mur";
interface Voix { readonly onde: OscillatorType; readonly octave: number; readonly duree: number; readonly gain: number; readonly coupure: number }
const TIMBRES: Readonly<Record<Timbre, Voix>> = {
  brique: { onde: "triangle", octave: 1, duree: 0.2, gain: 0.2, coupure: 3200 },
  blindee: { onde: "square", octave: 1, duree: 0.12, gain: 0.06, coupure: 2400 },
  soigneuse: { onde: "sine", octave: 1.5, duree: 0.28, gain: 0.17, coupure: 5000 },
  marcheuse: { onde: "sawtooth", octave: 0.5, duree: 0.16, gain: 0.09, coupure: 1500 },
  blindage: { onde: "square", octave: 0.5, duree: 0.05, gain: 0.05, coupure: 900 },
  mur: { onde: "triangle", octave: 0.5, duree: 0.05, gain: 0.07, coupure: 700 },
};

export class Sons {
  actifs = true;
  private ctx: AudioContext | null = null;
  private sortie: GainNode | null = null;
  private bruit: AudioBuffer | null = null;
  private rang = 0;
  private derniereNote = 0;
  private derniereCasse = 0;
  private voix = 0;

  /** À appeler depuis un geste : c'est la condition des navigateurs pour laisser sortir du son. */
  reveiller(): void {
    if (!this.actifs) return;
    if (!this.ctx) this.installer();
    if (this.ctx?.state === "suspended") void this.ctx.resume();
  }
  endormir(): void {
    if (this.ctx?.state === "running") void this.ctx.suspend();
  }

  private installer(): void {
    const ctx = new AudioContext({ latencyHint: "interactive" });
    const sortie = ctx.createGain();
    sortie.gain.value = 1.15;
    const limiteur = ctx.createDynamicsCompressor();
    limiteur.threshold.value = -16;
    limiteur.ratio.value = 8;
    limiteur.attack.value = 0.002;
    limiteur.release.value = 0.12;
    // Une petite pièce autour des sons : écho court et sourd, fabriqué une fois.
    const piece = ctx.createConvolver();
    piece.buffer = this.reverberation(ctx);
    const retour = ctx.createGain();
    retour.gain.value = 0.2;
    sortie.connect(limiteur);
    sortie.connect(piece).connect(retour).connect(limiteur);
    limiteur.connect(ctx.destination);
    const bruit = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
    const d = bruit.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.ctx = ctx;
    this.sortie = sortie;
    this.bruit = bruit;
  }

  private reverberation(ctx: AudioContext): AudioBuffer {
    const n = Math.floor(ctx.sampleRate * 0.7);
    const tampon = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let canal = 0; canal < 2; canal++) {
      const d = tampon.getChannelData(canal);
      let doux = 0;
      for (let i = 0; i < n; i++) {
        doux += (Math.random() * 2 - 1 - doux) * 0.35;
        d[i] = doux * (1 - i / n) ** 3.2;
      }
    }
    return tampon;
  }

  private pret(): boolean {
    return this.actifs && this.ctx !== null && this.ctx.state === "running";
  }

  private note(frequence: number, v: Voix, volume = 1, retard = 0): void {
    const ctx = this.ctx!;
    if (this.voix >= VOIX_MAX) return;
    const t = ctx.currentTime + retard;
    const osc = ctx.createOscillator();
    const filtre = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = v.onde;
    osc.frequency.value = frequence;
    filtre.type = "lowpass";
    filtre.frequency.setValueAtTime(v.coupure, t);
    filtre.frequency.exponentialRampToValueAtTime(Math.max(200, v.coupure * 0.3), t + v.duree);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(v.gain * volume, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + v.duree);
    osc.connect(filtre).connect(gain).connect(this.sortie!);
    this.voix++;
    osc.onended = () => { this.voix--; };
    osc.start(t);
    osc.stop(t + v.duree + 0.02);
  }

  private souffle(duree: number, volume: number, de: number, a: number, retard = 0, type: BiquadFilterType = "bandpass"): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + retard;
    const source = ctx.createBufferSource();
    const filtre = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = this.bruit;
    filtre.type = type;
    filtre.Q.value = 0.9;
    filtre.frequency.setValueAtTime(de, t);
    filtre.frequency.exponentialRampToValueAtTime(a, t + duree);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + duree);
    source.connect(filtre).connect(gain).connect(this.sortie!);
    source.start(t);
    source.stop(t + duree);
  }

  debutVolee(): void {
    this.rang = 0;
    if (this.pret()) this.souffle(0.16, 0.1, 500, 2600);
  }

  /** La hauteur monte vite puis de plus en plus lentement : une longue volée ne finit pas dans l'aigu. */
  private hauteur(): number {
    const degre = Math.min(NOTES_MAX, Math.floor(Math.sqrt(this.rang) * 1.55));
    return BASE * 2 ** (Math.floor(degre / GAMME.length) + GAMME[degre % GAMME.length]! / 12);
  }

  contact(e: Evenement & { type: "contact" }, type: "simple" | "blindee" | "soigneuse" | "marcheuse" | "mur" | null): void {
    if (!this.pret() || e.cible === "bord") return;
    if (e.cible === "brique") this.rang++;
    const maintenant = this.ctx!.currentTime;
    if (e.cible === "brique" && e.pv === 0) this.casse(maintenant);
    const ecart = maintenant - this.derniereNote;
    if (ecart < ECART_MIN) return;
    this.derniereNote = maintenant;
    const timbre: Timbre = e.cible === "mur" ? "mur" : e.cible === "blindage" ? "blindage" : type === "simple" || type === "mur" || type === null ? "brique" : type;
    const v = TIMBRES[timbre];
    const fixe = timbre === "mur" || timbre === "blindage";
    this.note((fixe ? BASE * 1.5 : this.hauteur()) * v.octave, v, Math.min(1, 0.45 + ecart * 6));
  }

  /** Verre fin : quelques partiels inharmoniques et un souffle aigu. */
  private casse(maintenant: number): void {
    if (maintenant - this.derniereCasse < 0.06) return;
    this.derniereCasse = maintenant;
    this.souffle(0.12, 0.08, 4600, 2600, 0, "highpass");
    const f = 1500 + Math.random() * 500;
    for (const [rapport, volume] of [[1, 0.5], [1.52, 0.35], [2.31, 0.22]] as const) {
      this.note(f * rapport, { onde: "sine", octave: 1, duree: 0.22, gain: 0.12, coupure: 9000 }, volume);
    }
  }

  /** Deux notes claires qui montent. Rares (un bonus par vague) : jamais étouffées par les contacts. */
  bonus(): void {
    if (!this.pret()) return;
    const v: Voix = { onde: "sine", octave: 1, duree: 0.2, gain: 0.16, coupure: 7000 };
    this.voix = Math.min(this.voix, VOIX_MAX - 2);
    this.note(880, v);
    this.note(1318.5, v, 1, 0.07);
  }

  portail(): void {
    if (!this.pret() || this.ctx!.currentTime - this.derniereNote < ECART_MIN) return;
    this.derniereNote = this.ctx!.currentTime;
    this.souffle(0.12, 0.05, 900, 3200);
  }
  etape(type: "soins" | "rotations" | "deplacements" | "descente"): void {
    if (!this.pret()) return;
    const doux: Voix = { onde: "sine", octave: 1, duree: 0.24, gain: 0.12, coupure: 4000 };
    if (type === "soins") { this.note(523, doux); this.note(784, doux, 0.8, 0.08); }
    else if (type === "rotations") { this.souffle(0.05, 0.1, 1800, 900); this.note(196, { ...doux, onde: "triangle", duree: 0.09 }); }
    else this.note(type === "descente" ? 98 : 131, { ...doux, onde: "triangle", duree: 0.2, gain: 0.2, coupure: 600 });
  }
  victoire(): void {
    if (!this.pret()) return;
    const voix: Voix = { onde: "triangle", octave: 1, duree: 0.6, gain: 0.17, coupure: 4200 };
    [0, 7, 12, 15, 19].forEach((demi, i) => this.note(330 * 2 ** (demi / 12), voix, 0.9, i * 0.07));
  }
  /** L'enseigne se coupe : la note descend avec la tension. */
  defaite(): void {
    if (!this.pret()) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filtre = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(196, t);
    osc.frequency.exponentialRampToValueAtTime(49, t + 0.6);
    filtre.type = "lowpass";
    filtre.frequency.setValueAtTime(1200, t);
    filtre.frequency.exponentialRampToValueAtTime(120, t + 0.6);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.65);
    osc.connect(filtre).connect(gain).connect(this.sortie!);
    osc.start(t);
    osc.stop(t + 0.7);
    this.souffle(0.05, 0.14, 1500, 500);
  }
  danger(): void {
    if (!this.pret()) return;
    const v: Voix = { onde: "triangle", octave: 1, duree: 0.14, gain: 0.16, coupure: 1400 };
    this.note(233, v);
    this.note(220, v, 1, 0.13);
  }
  bouton(): void {
    if (this.pret()) this.note(660, { onde: "sine", octave: 1, duree: 0.05, gain: 0.07, coupure: 3000 });
  }
}
