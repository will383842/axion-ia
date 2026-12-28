/**
 * Espace client (ADR 0086, lot L8) : présence et satisfaction moyennes d'UNE entreprise sur UNE session. PUR.
 *
 * Qui est compté : les inscriptions que l'entreprise peut voir (clause unique du périmètre, jamais recopiée),
 * encore dans le dispositif, dont le stagiaire n'est pas effacé, hors banc d'essai. Le seuil porte ensuite sur
 * les valeurs MESURÉES, pour chaque chiffre à part.
 *
 * Les bornes s'appliquent AVANT l'enregistrement : la valeur exacte d'un résultat parfait n'existe nulle part.
 */
import {
  BORNES_PRESENCE_PCT,
  BORNES_SATISFACTION_DIXIEMES,
  moyenneAgregee,
} from "@/server/qualiopi/espace-client/agregats";
import {
  inscriptionEstVisible,
  SELECT_INSCRIPTION,
  type PerimetreClient,
} from "@/server/qualiopi/espace-client/perimetre-espace-client";
import { estInscriptionActive } from "@/server/qualiopi/inscriptions/inscriptions-actives";

import type { Prisma } from "../../../../prisma/generated/client";

/** Ni commentaire, ni réponse question par question. Le tri du type et de l'origine se refait plus bas. */
export const SELECT_INSCRIPTION_MESUREE = {
  ...SELECT_INSCRIPTION,
  statut: true,
  estTestInterne: true,
  tauxPresencePct: true,
  questionnaires: {
    where: { type: "satisfaction_chaud" },
    select: {
      type: true,
      envoyeAt: true,
      reponduAt: true,
      origineReponse: true,
      noteGlobale: true,
    },
  },
} satisfies Prisma.EnrollmentSelect;

export type InscriptionMesuree = Prisma.EnrollmentGetPayload<{
  select: typeof SELECT_INSCRIPTION_MESUREE;
}>;

export interface Entreprise {
  /** La fiche principale : celle qui n'est absorbée par aucune autre. */
  readonly clientId: string;
  readonly perimetre: PerimetreClient;
  readonly ficheDeTest: boolean;
}

export interface LigneAPublier {
  readonly clientId: string;
  readonly presencePct: number | null;
  readonly presenceEffectif: number | null;
  readonly satisfactionDixiemes: number | null;
  readonly satisfactionEffectif: number | null;
}

/** Les inscriptions qui comptent pour cette entreprise. */
export const inscriptionsRetenues = (
  { perimetre, ficheDeTest }: Entreprise,
  inscriptions: readonly InscriptionMesuree[],
): InscriptionMesuree[] =>
  inscriptions.filter(
    (i) =>
      inscriptionEstVisible(perimetre, i) &&
      estInscriptionActive(i.statut) &&
      i.trainee.deletedAt === null &&
      (ficheDeTest || !i.estTestInterne),
  );

const questionnaireAChaud = (i: InscriptionMesuree) =>
  i.questionnaires.find((q) => q.type === "satisfaction_chaud");

/** La note du stagiaire lui-même. Une réponse saisie par l'organisme, ou d'origine inconnue, n'en est pas une. */
function noteDuStagiaire(i: InscriptionMesuree): number | null {
  const q = questionnaireAChaud(i);
  if (!q || q.reponduAt === null || q.origineReponse !== "stagiaire") return null;
  return q.noteGlobale;
}

function mesurer(
  valeurs: readonly (number | null)[],
  [min, max]: readonly [number, number],
): readonly [valeur: number | null, effectif: number | null] {
  const agregat = moyenneAgregee(valeurs);
  if (!agregat.publiable) return [null, null];
  const { moyenne } = agregat;
  // L'écran écrit « ou plus » à la borne : seule une moyenne qui l'atteint vraiment y est posée.
  const valeur =
    moyenne >= max
      ? max
      : moyenne <= min
        ? min
        : Math.min(max - 1, Math.max(min + 1, Math.round(moyenne)));
  return [valeur, valeurs.filter((v) => v !== null).length];
}

/** La ligne à figer, ou `null` si l'entreprise ne voit aucune inscription de la session. */
export function calculerRestitution(
  entreprise: Entreprise,
  inscriptions: readonly InscriptionMesuree[],
): LigneAPublier | null {
  if (!inscriptions.some((i) => inscriptionEstVisible(entreprise.perimetre, i))) return null;
  const retenues = inscriptionsRetenues(entreprise, inscriptions);
  const [presencePct, presenceEffectif] = mesurer(
    retenues.map((i) => i.tauxPresencePct),
    BORNES_PRESENCE_PCT,
  );
  // En dixièmes AVANT la moyenne : aucun arrondi binaire ne déplace un demi-dixième.
  const [satisfactionDixiemes, satisfactionEffectif] = mesurer(
    retenues.map((i) => {
      const note = noteDuStagiaire(i);
      return note === null ? null : note * 10;
    }),
    BORNES_SATISFACTION_DIXIEMES,
  );
  return {
    clientId: entreprise.clientId,
    presencePct,
    presenceEffectif,
    satisfactionDixiemes,
    satisfactionEffectif,
  };
}

// ── Les délais ───────────────────────────────────────────────────────────────

const JOUR_MS = 86_400_000;
/** Depuis le plus tardif de la fin de session et du passage à « réalisée ». */
export const DELAI_JOURS = 30;
/** Un questionnaire sans réponse doit être parti depuis ce délai : les relances sont alors passées. */
export const DELAI_REPONSE_JOURS = 14;
/** Au-delà, on publie même si un questionnaire n'est jamais parti. */
export const LIMITE_JOURS = 90;

const joursEntre = (de: Date, a: Date): number => (a.getTime() - de.getTime()) / JOUR_MS;

/**
 * Depuis quand le délai court, en jours. `null` : la date du passage à « réalisée » manque. Rien ne prouve
 * alors le délai, et une publication ne se reprend pas : on attend.
 */
export function joursDepuisLaFin(
  dateFin: Date,
  realiseeLe: Date | null,
  maintenant: Date,
): number | null {
  if (realiseeLe === null) return null;
  return joursEntre(realiseeLe > dateFin ? realiseeLe : dateFin, maintenant);
}

/** Chacun a-t-il eu le temps de répondre ? */
export function collecteClose(
  jours: number,
  retenues: readonly InscriptionMesuree[],
  maintenant: Date,
): boolean {
  if (jours < DELAI_JOURS) return false;
  if (jours >= LIMITE_JOURS) return true;
  return retenues.every((i) => {
    const q = questionnaireAChaud(i);
    if (!q) return false;
    if (q.reponduAt !== null) return true;
    return q.envoyeAt !== null && joursEntre(q.envoyeAt, maintenant) >= DELAI_REPONSE_JOURS;
  });
}
