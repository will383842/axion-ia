/**
 * Challenges d'apporteurs — les niveaux à MONTRER (espace, console, page publique, e-mail d'annonce).
 * Module sans `server-only` : atteint par le WORKER. Aucun calcul de prime ici.
 *
 * « a_taire » = ne rien montrer : les niveaux ne se lisent pas (le constat ne crée alors aucune prime), ou
 * la règle est propre à chacun et la phrase commune (« facturées entre le … et le … ») serait fausse.
 */
import { prisma } from "@/lib/prisma";

import { lirePaliers, niveauDe, type NiveauChallenge } from "./challenge-paliers";
import { accordDuReglement, lireConditionDePrix } from "./challenge-regles";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";

export interface NiveauMontre {
  seuil: number;
  montantHtCents: number;
}

export interface ChallengeAMontrer {
  id: string;
  version?: number | null;
  niveau?: string | null;
  seuil: number;
  primeHtCents: number;
}

/** Période de chacun, ou Journées d'une autre personne : ces challenges ont leurs propres écrans. */
const REGLE_PROPRE_A_CHACUN: readonly NiveauChallenge[] = [
  "demarrage",
  "cooptation",
  "entrants_decembre",
];

/** Vrai : ni affiche, ni page publique, ni e-mail d'annonce, la phrase commune serait fausse. */
export const regleProprePourChacun = (c: { niveau?: string | null }): boolean =>
  REGLE_PROPRE_A_CHACUN.includes(niveauDe(c));

/** Colonnes en plus à lire, réglage allumé seulement. */
export const colonnesNiveaux = () =>
  challengesPaliersActifs() ? { version: true, niveau: true } : {};

/**
 * Réglage des niveaux ÉTEINT (retour arrière) : le genre et le nombre de niveaux se lisent quand même. Un
 * challenge à plusieurs niveaux, à règle propre à chacun, à prix minimum ou à accord demandé serait annoncé avec
 * une règle fausse (l'affiche dit qu'une Journée à prix réduit compte) : il est tu.
 * Les autres se montrent comme avant.
 */
async function taireMemeEteint(id: string): Promise<"a_taire" | undefined> {
  try {
    const c = await prisma.challengeApporteur.findUnique({
      where: { id },
      select: { niveau: true, reglement: true },
    });
    if (c?.niveau && REGLE_PROPRE_A_CHACUN.includes(niveauDe(c))) return "a_taire";
    if (
      c?.reglement &&
      (lireConditionDePrix(c.reglement).etat !== "aucune" ||
        accordDuReglement(c.reglement) !== "aucun")
    )
      return "a_taire";
    return (await prisma.challengePalier.count({ where: { challengeId: id } })) > 1
      ? "a_taire"
      : undefined;
  } catch {
    // Illisible (base sans ces tables, panne) : comme avant ce correctif, sans rien casser.
    return undefined;
  }
}

/**
 * Au moins deux niveaux, du plus bas au plus haut ; `undefined` = un seul seuil (ou réglage éteint) ;
 * « a_taire » = ne rien montrer. Un challenge d'avant les niveaux, sans aucun palier, garde son seuil.
 */
export async function lireNiveauxMontres(
  c: ChallengeAMontrer,
  /** L'appelant écrit la période de la personne : « Premiers pas » peut alors se montrer. */
  periodeDeChacun = false,
): Promise<readonly NiveauMontre[] | "a_taire" | undefined> {
  if (!challengesPaliersActifs()) return taireMemeEteint(c.id);
  const genre = niveauDe(c);
  if (regleProprePourChacun(c) && !(periodeDeChacun && genre === "demarrage")) return "a_taire";
  const version = c.version ?? null;
  const niveau = c.niveau ?? null;
  const lus = await lirePaliers([
    { id: c.id, version, niveau, seuil: c.seuil, primeHtCents: c.primeHtCents },
  ]);
  const paliers = lus.get(c.id);
  if (paliers)
    return paliers.length > 1
      ? paliers.map((p) => ({ seuil: p.seuil, montantHtCents: p.montantHtCents }))
      : undefined;
  const ancien = version === null && niveau === null;
  if (ancien && (await prisma.challengePalier.count({ where: { challengeId: c.id } })) === 0)
    return undefined;
  return "a_taire";
}
