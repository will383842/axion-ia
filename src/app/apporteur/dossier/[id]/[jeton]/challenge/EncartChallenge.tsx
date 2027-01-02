// L'encart de l'espace de l'apporteur : LA RÈGLE d'un challenge publié, et rien d'autre.
//
// Un challenge est une invitation libre : aucun nombre personnel, aucune barre, aucun « où vous
// en êtes », aucune date de fin mise en avant, aucun compte à rebours, aucun classement. Composant
// SERVEUR, zéro JavaScript client. La vue ne contient que la règle publiée ; un challenge réservé
// n'est lu que pour qui y a une période, avec ses dates. Interrupteur éteint, aucun challenge publié en cours, ou table illisible :
// il ne rend rien (jamais d'erreur dans l'espace ; la panne est signalée au suivi des erreurs).
//
// Dès le 20 du mois, l'annonce du challenge du MOIS SUIVANT s'AJOUTE à l'encart en cours (elle ne
// le remplace jamais) : même retenue, ni compte à rebours, ni barre, ni date de fin mise en avant,
// ni formule de pression ou d'urgence.

import { jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import {
  lireAnnonceChallenge,
  lireEncartChallenge,
  type VueEncartChallenge,
} from "@/features/apporteurs-reseau/challenge-donnees";
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-encart";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";

/** Une lecture de challenge : la vue, ou la panne (comptée dans le suivi des erreurs). */
type Lecture = { vue: VueEncartChallenge | null; panne: boolean; majEnCours?: true };

async function lire(
  contexte: string,
  lecture: (aujourdhui: string, apporteurId: string) => Promise<VueEncartChallenge | null>,
  apporteurId: string,
): Promise<Lecture> {
  if (!challengesEspaceActifs()) return { vue: null, panne: false };
  try {
    return { vue: await lecture(jourParis(new Date()), apporteurId), panne: false };
  } catch (err) {
    signalerErreurReseau(contexte, err);
    // La période de la personne ne se lit pas : « Mise à jour en cours ».
    return {
      vue: null,
      panne: true,
      ...(err instanceof Error && err.name === "PeriodeIllisible"
        ? { majEnCours: true as const }
        : {}),
    };
  }
}

const lireEnCours = (apporteurId: string) =>
  lire("challenge : lecture du challenge en cours", lireEncartChallenge, apporteurId);
const lireAVenir = (apporteurId: string) =>
  lire("challenge : lecture de l'annonce", lireAnnonceChallenge, apporteurId);

/**
 * Les challenges en cours de CETTE personne, tolérant : éteint ou rien de publié = vue nulle ; lecture en
 * panne = vue nulle et `panne`, l'écran écrit alors « Mise à jour en cours » (jamais « aucun challenge »).
 */
export async function lireEncartPourEspace(apporteurId: string): Promise<Lecture> {
  return lireEnCours(apporteurId);
}

/** Ce que l'onglet Challenge affiche : le challenge en cours, puis ce qui est à venir (date : selon la durée, niveaux allumés). */
export interface AfficheEspace {
  enCours: VueEncartChallenge | null;
  aVenir: VueEncartChallenge | null;
  /** Une des deux lectures a échoué : l'écran ne doit jamais dire « Aucun challenge ». */
  indisponible?: true;
  /** La panne : l'écran écrit « Mise à jour en cours ». */
  majEnCours?: true;
}

/**
 * Lecture pour l'onglet Challenge, même tolérance : éteint = `null`. Chaque lecture échoue seule (l'une ne
 * masque pas l'autre).
 */
export async function lireAffichePourEspace(apporteurId: string): Promise<AfficheEspace | null> {
  if (!challengesEspaceActifs()) return null;
  const [enCours, aVenir] = await Promise.all([lireEnCours(apporteurId), lireAVenir(apporteurId)]);
  return {
    enCours: enCours.vue,
    aVenir: aVenir.vue,
    ...(enCours.panne || aVenir.panne ? { indisponible: true as const } : {}),
    ...(enCours.majEnCours || aVenir.majEnCours ? { majEnCours: true as const } : {}),
  };
}

/** Composant SYNCHRONE : la vue vient de `lireEncartPourEspace`. Un encart par challenge en cours. */
export function EncartChallenge({
  vue,
  id,
  jeton,
}: {
  vue: VueEncartChallenge | null;
  id: string;
  jeton: string;
}) {
  if (!vue) return null;
  return [vue, ...(vue.autres ?? [])].map((v, i) => {
    const p = phrasesDeLEncart(v);
    const idTitre = i === 0 ? "titre-challenge" : `titre-challenge-${i + 1}`;
    return (
      <section
        key={v.id}
        aria-labelledby={idTitre}
        className="border-border bg-paper mt-5 rounded-2xl border p-5 text-[17px] leading-relaxed"
      >
        <h2 id={idTitre} className="font-serif text-[22px] font-medium">
          {v.titre}
        </h2>
        <p className="text-fg-soft mt-2">{p.principale}</p>
        <p className="text-fg-soft mt-2">{p.rassurance}</p>
        <a
          href={`/apporteur/dossier/${id}/${jeton}/challenge/reglement/${v.id}`}
          className="text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center gap-2 font-bold underline underline-offset-4"
        >
          Lire le règlement →
        </a>
      </section>
    );
  });
}

/**
 * Les challenges à venir de CETTE personne, même tolérance que l'encart : éteint, hors fenêtre
 * d'annonce (le 20 du mois précédent ; selon la durée, niveaux allumés) ou rien de publié = vue nulle.
 */
export async function lireAnnoncePourEspace(apporteurId: string): Promise<Lecture> {
  return lireAVenir(apporteurId);
}

/**
 * Composant SYNCHRONE : la vue vient de `lireAnnoncePourEspace`. L'annonce d'un challenge à venir
 * S'AJOUTE à l'encart en cours : la règle et le lien vers son règlement, rien d'autre. Aucun
 * compte à rebours, aucune barre, aucune date de fin mise en avant, aucune pression.
 */
export function AnnonceChallenge({
  vue,
  id,
  jeton,
}: {
  vue: VueEncartChallenge | null;
  id: string;
  jeton: string;
}) {
  if (!vue) return null;
  return (
    <>
      {[vue, ...(vue.suivants ?? [])].map((v, i) => {
        const p = phrasesDeLEncart(v);
        const idTitre = i === 0 ? "titre-annonce-challenge" : `titre-annonce-challenge-${i}`;
        return (
          <section
            key={v.id}
            aria-labelledby={idTitre}
            className="border-border bg-paper mt-5 rounded-2xl border p-5 text-[17px] leading-relaxed"
          >
            <h2 id={idTitre} className="font-serif text-[22px] font-medium">
              À venir : {v.titre}
            </h2>
            <p className="text-fg-soft mt-2">{p.principale}</p>
            <p className="text-fg-soft mt-2">{p.rassurance}</p>
            <a
              href={`/apporteur/dossier/${id}/${jeton}/challenge/reglement/${v.id}`}
              className="text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center gap-2 font-bold underline underline-offset-4"
            >
              Lire le règlement →
            </a>
          </section>
        );
      })}
    </>
  );
}

/** Petit lien vers la liste des règlements passés (titre et période seulement). */
export function LienReglementsPasses({ id, jeton }: { id: string; jeton: string }) {
  if (!challengesEspaceActifs()) return null;
  return (
    <a
      href={`/apporteur/dossier/${id}/${jeton}/challenge/reglements`}
      className="text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center gap-2 text-[17px] font-bold underline underline-offset-4"
    >
      Règlements des challenges passés →
    </a>
  );
}
