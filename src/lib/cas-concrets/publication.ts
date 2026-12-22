/**
 * Ce qui est PUBLIC. Seul point d'entrée des pages, du hub et du plan du site : aucun d'eux ne lit le catalogue
 * entier. Un cas est public si la clé « cas-concrets » vaut « nouvelle » ET s'il est dans une vague publiée.
 * SERVEUR SEULEMENT (lit le catalogue).
 */
import "server-only";

import { SOURCE_CATALOGUE, casParId, casParSlug, tousLesCas } from "./chargeur";
import { casConcretsAllumes } from "./cle";
import type { CasConcret } from "./types";
import { idsPublies, verifierVagues, type ReglesVagues } from "./vagues";
import {
  CAS_DERNIERE_VAGUE,
  CAS_EN_ATTENTE_SOURCE_OFFICIELLE,
  DROIT_VERIFIE,
  VAGUES,
  type Vague,
} from "./vagues-config";

export const REGLES: ReglesVagues = {
  derniereVague: CAS_DERNIERE_VAGUE,
  enAttente: CAS_EN_ATTENTE_SOURCE_OFFICIELLE,
  droitVerifie: DROIT_VERIFIE.map((d) => d.id),
};

export interface EtatPublication {
  allume: boolean;
  vagues: ReadonlyArray<Vague>;
}

const ETAT_REEL = (): EtatPublication => ({ allume: casConcretsAllumes(), vagues: VAGUES });

let memo: { cle: string; cas: ReadonlyArray<CasConcret> } | null = null;

/**
 * Cas publics, dans l'ordre des vagues. Clé éteinte : tableau vide.
 * Une configuration de vagues invalide LÈVE : on ne publie pas sur une configuration qui viole une règle.
 * `etat` sert aux tests (clé et vagues simulées) ; les pages n'en passent pas.
 */
export function casPublies(etat: EtatPublication = ETAT_REEL()): ReadonlyArray<CasConcret> {
  if (!etat.allume) return [];
  const cle = JSON.stringify(etat.vagues);
  if (memo?.cle === cle) return memo.cas;
  const defauts = verifierVagues(etat.vagues, tousLesCas(), REGLES);
  if (defauts.length > 0)
    throw new Error(`Vagues de cas concrets invalides :\n- ${defauts.join("\n- ")}`);
  const cas = idsPublies(etat.vagues).flatMap((id) => {
    const c = casParId(id);
    return c ? [c] : [];
  });
  memo = { cle, cas };
  return cas;
}

/** Le cas public de cette adresse, ou `null` (clé éteinte, adresse inconnue, cas hors vague publiée). */
export function casPublieParSlug(slug: string, etat?: EtatPublication): CasConcret | null {
  const c = casParSlug(slug);
  if (!c) return null;
  return casPublies(etat).some((p) => p.id === c.id) ? c : null;
}

export function estPublie(id: string, etat?: EtatPublication): boolean {
  return casPublies(etat).some((p) => p.id === id);
}

/**
 * Dates d'une page de cas : publication = date de sa vague ; modification = la plus récente entre cette date et la
 * copie du catalogue. Elles ne changent que si le contenu change (jamais à chaque mise en ligne).
 */
export function datesDuCas(
  id: string,
  etat: EtatPublication = ETAT_REEL(),
): { publication: string; modification: string } {
  const vague = etat.vagues.find((v) => v.cas.includes(id));
  const publication = vague?.date ?? SOURCE_CATALOGUE.copieLe;
  const modification =
    publication > SOURCE_CATALOGUE.copieLe ? publication : SOURCE_CATALOGUE.copieLe;
  return { publication, modification };
}

/** Date de dernière modification de l'ensemble publié (hub, plan du site). */
export function dateDernierePublication(etat: EtatPublication = ETAT_REEL()): string {
  const dates = etat.vagues.filter((v) => v.publiee).map((v) => v.date);
  return [SOURCE_CATALOGUE.copieLe, ...dates].sort().at(-1) ?? SOURCE_CATALOGUE.copieLe;
}
