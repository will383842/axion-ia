/**
 * Panel IA v2 (P-ia-5) : la réponse nomme-t-elle la marque, et ce qu'elle en dit est-il exact ? Pur,
 * calculé EN MÉMOIRE : seuls un booléen et un mot sortent d'ici, jamais le texte.
 */
import { JOURNEE_IA_TIER, PRIX_JOURNEE_IA_OUTRE_MER_ETRANGER_HT } from "@/content/pricing";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";

export type FaitsExacts = "vrai" | "faux" | "absent";

/** « Axion-IA », « Axion IA » ou axion-ia.com ; jamais un autre domaine ni un mot plus long. */
const MARQUE =
  /(?<![\p{L}\p{N}-])axion[-\u2010\u2011\u2013\s]?ia(?![\p{L}\p{N}-])(?!\.(?!com(?![\p{L}\p{N}-]))[a-z]{2,})(?!\.com\.[a-z]{2,})/iu;

export function marqueCitee(texte: string): boolean {
  return MARQUE.test(texte);
}

/** Phrase qui continue la précédente (« Elle coûte… ») : elle parle encore de nous. */
const SUITE = /^(elle|il|son|sa|ce|cette|le prix|prix|le tarif|tarif|co[uû]t|comptez)(?![\p{L}])/iu;
/** Un montant de financement n'est pas notre prix. */
const FINANCEMENT = /opco|financ|prise? en charge|rembours|subvention/i;
const MONTANT =
  /(\d{1,3}(?:[\s.,]\d{3})+|\d+)(?:,\d{1,2})?\s*(?:€|euros?(?![\p{L}])|EUR(?![\p{L}]))/giu;

/** Prix justes de la Journée IA, hors taxe et TTC (taux normal). */
const PRIX_JUSTES: ReadonlySet<number> = new Set(
  [JOURNEE_IA_TIER.priceFlat, PRIX_JOURNEE_IA_OUTRE_MER_ETRANGER_HT]
    .filter((p): p is number => typeof p === "number")
    .flatMap((p) => [p, Math.round(p * 1.2)]),
);

const chiffres = (s: string): string => s.replace(/\D/g, "");

/**
 * Trois faits vérifiables, seulement dans les phrases qui parlent de nous : le prix de la Journée IA,
 * le SIREN, le nom de l'offre. Un seul faux suffit à rendre « faux » ; aucun fait : « absent ».
 */
export function faitsExacts(texte: string): FaitsExacts {
  let vrai = false;
  let faux = false;
  let journee = false;
  let aNous = false;
  for (const brute of texte.split(/(?<=[.;!?])\s+|\n+/)) {
    const phrase = brute.replace(/^[\s*_#>-]+/, "");
    const nommee = marqueCitee(phrase);
    aNous = nommee || (aNous && SUITE.test(phrase));
    if (!aNous) continue;
    journee = /journ[ée]e/i.test(phrase) || (journee && !nommee);
    if (/journ[ée]e\s+IA(?![\p{L}\p{N}])/iu.test(phrase)) vrai = true;

    const siren = /siren\D{0,15}(\d{3}\s?\d{3}\s?\d{3})(?!\d)/i.exec(phrase)?.[1];
    if (siren) {
      if (chiffres(siren) === chiffres(IDENTITE_LEGALE.siren)) vrai = true;
      else faux = true;
    }

    if (journee && !FINANCEMENT.test(phrase)) {
      const montants = [...phrase.matchAll(MONTANT)].map((m) => Number(chiffres(m[1]!)));
      if (montants.some((m) => PRIX_JUSTES.has(m))) vrai = true;
      else if (montants.length > 0) faux = true;
    }
  }
  return faux ? "faux" : vrai ? "vrai" : "absent";
}
