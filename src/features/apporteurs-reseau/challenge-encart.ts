/**
 * La phrase automatique de l'encart d'un challenge (espaces, console, e-mail d'annonce) : montant,
 * seuil, période, puis renvoi aux conditions du règlement. La prime n'y est jamais promise sans
 * condition. Le règlement publié, figé en base avec son empreinte, fait foi et n'est pas touché.
 *
 * ⚠️ `phrasesDeLEncart` de `challenge-regles.ts` porte encore l'ancienne phrase : les écrans
 * importent CELLE-CI (test `challenge-encart.spec.ts`).
 */
import {
  LIBELLE_PRODUIT,
  LIBELLE_PRODUIT_PLURIEL,
  jourEnLettres,
  montantEnLettres,
  nombreEnLettres,
  periodeEnLettres,
  type ProduitChallenge,
  phrasesDeLEncart as phrasesDOrigine,
} from "./challenge-regles";

const CLAUSE_NON_CUMUL =
  "Cette prime ne se cumule pas avec une autre prime de challenge sur la même période.";

const aPlat = (t: string) => t.replace(/’/g, "'").replace(/\s+/g, " ").toLowerCase();

/** Le règlement dit-il que les primes de challenges différents se cumulent ? */
export const reglementDitCumul = (reglement: string | undefined): boolean =>
  aPlat(reglement ?? "").includes("les primes de challenges différents se cumulent");

/** La phrase que le générateur écrit dans les règlements de la console (`challenge-reglement-genere.ts`). */
export const PHRASE_PLUSIEURS_CHALLENGES =
  "Une même Journée peut compter dans plusieurs challenges";

/** Le règlement porte-t-il cette phrase ? */
export const reglementDitPlusieursChallenges = (reglement: string | undefined): boolean =>
  aPlat(reglement ?? "").includes(aPlat(PHRASE_PLUSIEURS_CHALLENGES));

/**
 * Le règlement DU challenge porte-t-il cette clause, mot pour mot ? Sinon (autre formulation
 * comprise), l'encart ne la dit jamais : il n'ajoute rien au règlement publié.
 */
export function reglementDitNonCumul(reglement: string | undefined): boolean {
  return aPlat(reglement ?? "").includes(aPlat(CLAUSE_NON_CUMUL));
}

/** « à partir de 2 Journées IA : 150 € HT en tout » : un niveau par ligne, le montant est un total. */
export function lignesDesNiveaux(
  produit: ProduitChallenge,
  niveaux: ReadonlyArray<{ seuil: number; montantHtCents: number }>,
): string[] {
  return niveaux.map(
    (n) =>
      // Espaces insécables : le montant ne se coupe pas d'avec « € HT » sur un petit écran.
      `à partir de ${n.seuil} ${n.seuil === 1 ? LIBELLE_PRODUIT[produit] : LIBELLE_PRODUIT_PLURIEL[produit]}\u00a0: ${montantEnLettres(n.montantHtCents).replace(/ /g, "\u00a0")}\u00a0HT en tout`,
  );
}

/** Le « ; » entre deux niveaux ne commence jamais une ligne. */
export const SEPARATEUR_NIVEAUX = "\u00a0; ";

export const MENTION_SUSPENDU =
  "Ce challenge est suspendu. Les Journées facturées et payées en entier au plus tard le jour de la suspension comptent toujours pour la prime. Celles facturées ou payées après ne comptent pas pour cette prime. Vos commissions habituelles ne changent pas.";

export function phrasesDeLEncart(
  c: Parameters<typeof phrasesDOrigine>[0] & {
    nonCumulAuReglement?: boolean;
    niveaux?: ReadonlyArray<{ seuil: number; montantHtCents: number }>;
    suspendu?: boolean;
  },
): {
  principale: string;
  rassurance: string;
} {
  if (c.suspendu)
    return { principale: MENTION_SUSPENDU, rassurance: phrasesDOrigine(c).rassurance };
  const periode = periodeEnLettres(c.debutLe, c.finLe);
  const produit =
    c.seuil === 1
      ? `au moins une ${LIBELLE_PRODUIT[c.produit]} facturée ${periode} et payée en entier`
      : `au moins ${nombreEnLettres(c.seuil)} ${LIBELLE_PRODUIT_PLURIEL[c.produit]} facturées ${periode} et payées en entier`;
  const paiement = c.paiementJusquAu
    ? `, paiement reçu au plus tard le ${jourEnLettres(c.paiementJusquAu, true)}`
    : "";
  const nonCumul = c.nonCumulAuReglement ? ` ${CLAUSE_NON_CUMUL}` : "";
  const fin = `Elle est versée si toutes les conditions du règlement sont remplies. Lisez-le : lui seul fait foi.${nonCumul}`;
  if (c.niveaux && c.niveaux.length > 1) {
    return {
      principale: `Une prime à ${nombreEnLettres(c.niveaux.length)} niveaux est proposée pour les ${LIBELLE_PRODUIT_PLURIEL[c.produit]} facturées ${periode} et payées en entier${paiement}, à des entreprises qui vous sont attribuées selon votre contrat : ${lignesDesNiveaux(c.produit, c.niveaux).join(SEPARATEUR_NIVEAUX)}. Les niveaux ne s'additionnent pas. ${fin}`,
      rassurance: phrasesDOrigine(c).rassurance,
    };
  }
  return {
    principale: `Une prime de ${montantEnLettres(c.primeHtCents)} HT est proposée pour ${produit}${paiement}, à des entreprises qui vous sont attribuées selon votre contrat. ${fin}`,
    rassurance: phrasesDOrigine(c).rassurance,
  };
}
