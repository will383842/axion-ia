// Vue d'une demande gardée (lot L6) : tout ce que la carte affiche, calculé ici, sans base ni horloge
// (`maintenant` est un paramètre). L'état vient de `etatGardeDepuisLigne` (dépôt de la garde).
import {
  etatGardeDepuisLigne,
  type EtatGarde,
  type LigneGarde,
} from "@/server/equipe/demandes/garde-repository";

import { hhmm, jjmm, jourRelatif, numeroJourParis } from "./format";

export const JOURS_RESERVATION = 60;

/** Ce que la lecture rend pour une demande du régime garde (jamais pour un autre régime). */
export interface GardeEspace extends LigneGarde {
  /** Fin du blocage de déclaration, si la demande a été reprise. */
  declarableLe: Date | null;
}

export interface VueCarteGarde {
  etat: EtatGarde;
  /** « 18 h 00 » (même jour) ou « demain 11 h 00 ». Seulement en état GARDEE. */
  limite: string | null;
  /** « 2 h 15 » ; `null` hors état GARDEE ou si l'heure est passée. */
  restant: string | null;
  /** 0 à 100 : part de la garde encore devant nous (jauge qui se vide). */
  pourcentRestant: number;
  /** Point courant de la frise (0 à 3), `null` si la frise ne s'applique pas. */
  pointFrise: number | null;
  /** Les deux boutons ne s'affichent qu'en GARDEE, avant l'heure, et pour l'apporteur (pas en console). */
  boutons: boolean;
  reserveeJusqua: Date | null;
}

function duree(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

export function dansJours(d: Date, jours: number): Date {
  return new Date(d.getTime() + jours * 86_400_000);
}

export function vueCarteGarde(
  g: GardeEspace,
  creeAt: Date,
  maintenant: Date,
  peutAgir: boolean,
): VueCarteGarde {
  const etat = etatGardeDepuisLigne(g);
  const fin = g.gardeJusquAt;
  const enCours = etat === "GARDEE" && fin !== null && fin.getTime() > maintenant.getTime();
  let limite: string | null = null;
  let restant: string | null = null;
  let pourcentRestant = 0;
  if (enCours && fin) {
    limite =
      numeroJourParis(fin) === numeroJourParis(maintenant)
        ? hhmm(fin)
        : `${jourRelatif(fin, maintenant)} ${hhmm(fin)}`;
    restant = duree((fin.getTime() - maintenant.getTime()) / 60_000);
    const total = Math.max(1, fin.getTime() - creeAt.getTime());
    pourcentRestant = Math.min(
      100,
      Math.max(0, ((fin.getTime() - maintenant.getTime()) / total) * 100),
    );
  }
  let pointFrise: number | null = null;
  if (etat === "GARDEE") pointFrise = 1;
  else if (etat === "RESERVEE" || etat === "RESERVEE_MESSAGE" || etat === "NOUS_ESSAYONS_AUSSI")
    pointFrise = 2;
  return {
    etat,
    limite,
    restant,
    pourcentRestant: Math.round(pourcentRestant),
    pointFrise,
    boutons: enCours && peutAgir,
    reserveeJusqua: pointFrise === 2 ? dansJours(creeAt, JOURS_RESERVATION) : null,
  };
}

/** Pour la ligne « À faire maintenant » de l'accueil et le texte « Et si je ne clique pas ? ». */
export function dateCourte(d: Date): string {
  return `${jjmm(d)}/${new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric" }).format(d)}`;
}
