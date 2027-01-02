/**
 * Challenges d'apporteurs — « amélioration pour tous » d'un challenge publié (lot 5-D5). Règles PURES.
 *
 * Une règle publiée ne se reprend pas : on ajoute des marches ou une fenêtre d'entrants, on complète
 * le règlement. Pour tout nombre de Journées, le montant d'après vaut au moins celui d'avant.
 */
import { paliersLisibles, rangsVisesPar, type Palier } from "./challenge-paliers";
import {
  attenteApresRapport,
  clauseNonLue,
  estPrimeCompriseLue,
  lireConditionDePrix,
  lirePrimeComprise,
  prixCiteSansEtreLu,
  reglementExclutLAutoAchat,
  reglementExclutVentesAxion,
} from "./challenge-regles";
import { formulesInterdites } from "./challenge-textes-interdits";

export interface DemandeAmelioration {
  /** TOUTES les marches après l'amélioration (montants en tout, en centimes HT). */
  paliers: ReadonlyArray<{ seuil: number; montantHtCents: number }>;
  /** Paragraphe AJOUTÉ à la fin du règlement publié. */
  complement: string;
  entrantsDepuis?: string | null;
  entrantsJusquAu?: string | null;
}

export interface RegleAvant {
  paliers: readonly Palier[];
  reglement: string;
  finLe: string;
  entrantsDepuis: string | null;
  entrantsJusquAu: string | null;
  dureeIndividuelleJours: number | null;
}

export type ResultatAmelioration =
  | {
      ok: true;
      paliers: readonly Palier[];
      reglement: string;
      entrantsDepuis: string | null;
      entrantsJusquAu: string | null;
    }
  | { ok: false; erreur: string };

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const non = (erreur: string) => ({ ok: false as const, erreur });

/** Les conditions lues par le calcul : un complément ne peut en changer aucune. */
const conditions = (r: string) =>
  JSON.stringify([
    lireConditionDePrix(r),
    reglementExclutLAutoAchat(r),
    reglementExclutVentesAxion(r),
    attenteApresRapport(r),
  ]);

/** `marcheEngagee` : la plus haute marche déjà validée ou versée (0 si aucune). */
export function verifierAmelioration(
  avant: RegleAvant,
  demande: DemandeAmelioration,
  marcheEngagee: number,
): ResultatAmelioration {
  const paliers = paliersLisibles(demande.paliers.map((p, i) => ({ ...p, marche: i + 1 })));
  if (!paliers) return non("Les marches doivent monter, en Journées comme en montant.");
  const perdue = avant.paliers.some(
    (a) => !paliers.some((p) => p.seuil <= a.seuil && p.montantHtCents >= a.montantHtCents),
  );
  if (perdue) return non("Aucune baisse : chaque marche publiée reste au moins aussi favorable.");
  const touchee = avant.paliers
    .filter((a) => a.marche <= marcheEngagee)
    .some((a) => {
      const p = paliers[a.marche - 1];
      return !p || p.seuil !== a.seuil || p.montantHtCents !== a.montantHtCents;
    });
  if (touchee) return non("Une marche déjà versée ne change pas : ajoutez une marche de plus.");

  const depuis = demande.entrantsDepuis ?? avant.entrantsDepuis;
  const jusquAu = demande.entrantsJusquAu ?? avant.entrantsJusquAu;
  const fenetreChangee = depuis !== avant.entrantsDepuis || jusquAu !== avant.entrantsJusquAu;
  if (fenetreChangee) {
    if (avant.dureeIndividuelleJours)
      return non("Les bornes d'un challenge à durée individuelle ne se changent pas ici.");
    if (!depuis || !jusquAu || !JOUR.test(depuis) || !JOUR.test(jusquAu) || jusquAu < avant.finLe)
      return non("Les entrants demandent une date de début et une date de fin après le challenge.");
    if (
      (avant.entrantsDepuis && depuis > avant.entrantsDepuis) ||
      (avant.entrantsJusquAu && jusquAu < avant.entrantsJusquAu)
    )
      return non("La fenêtre des entrants ne se réduit jamais.");
  }

  const complement = demande.complement.trim();
  if (!complement) return non("Écrivez le paragraphe ajouté au règlement.");
  if (formulesInterdites(complement).length > 0)
    return non("Le complément contient une formule de pression ou interdite.");
  if (
    clauseNonLue(complement) ||
    prixCiteSansEtreLu(
      complement,
      paliers.map((p) => p.montantHtCents),
    )
  )
    return non("Le complément cite un montant qui n'est celui d'aucune marche, ou une condition.");
  const reglement = `${avant.reglement}\n\n${complement}`;
  if (reglement.length > 20_000) return non("Le règlement est trop long (20 000 caractères).");
  if (conditions(reglement) !== conditions(avant.reglement))
    return non("Le complément ne doit ajouter aucune condition de prix, de rapport ou d'achat.");
  const memes =
    paliers.length === avant.paliers.length &&
    paliers.every(
      (p, i) =>
        p.seuil === avant.paliers[i]!.seuil &&
        p.montantHtCents === avant.paliers[i]!.montantHtCents,
    );
  if (memes && !fenetreChangee) return non("Rien n'est amélioré.");
  return { ok: true, paliers, reglement, entrantsDepuis: depuis, entrantsJusquAu: jusquAu };
}

export const MESSAGE_PRIME_COMPRISE_MANQUANTE =
  "Ajoutez les deux phrases sur la prime du mois : sans elles, les deux primes s'additionnent.";
export const MESSAGE_PRIME_COMPRISE_ILLISIBLE =
  "Les phrases sur la prime du mois ne se lisent pas, ou ne désignent pas un seul challenge de ce mois, avec la même date de paiement. Corrigez-les : rien n'a changé.";

type RegleEtNiveaux = {
  reglement: string;
  paliers: ReadonlyArray<Pick<Palier, "marche" | "seuil">>;
};

/** La lecture complète d'une règle : les deux phrases ET des seuils visés qui sont ses niveaux. */
function priseEnCompte(r: RegleEtNiveaux): string | null {
  const l = lirePrimeComprise(r.reglement);
  return estPrimeCompriseLue(l) && rangsVisesPar(l.seuilsVises, r.paliers)
    ? JSON.stringify(l)
    : null;
}

/**
 * Garde de « Améliorer pour tous » sur un challenge de démarrage : aucun niveau ajouté quand un challenge
 * du mois recouvre sa période sans que le règlement dise que les deux primes ne s'additionnent pas, et
 * aucun complément qui change une réponse déjà lue. Rend le message du refus, ou `null`.
 */
export function gardePrimeComprise(o: {
  niveau: string | null;
  avant: RegleEtNiveaux;
  apres: RegleEtNiveaux;
  /** Un challenge mensuel publié recouvre la période de celui-ci. */
  moisRecouvrant: boolean;
}): string | null {
  if (o.niveau !== "demarrage") return null;
  const avant = priseEnCompte(o.avant);
  const apres = priseEnCompte(o.apres);
  if (avant !== null && apres !== avant) return MESSAGE_PRIME_COMPRISE_MANQUANTE;
  const ajoute = o.apres.paliers.some((p) => !o.avant.paliers.some((a) => a.seuil === p.seuil));
  return ajoute && o.moisRecouvrant && apres === null ? MESSAGE_PRIME_COMPRISE_MANQUANTE : null;
}
