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

/** Notre nom sous le domaine d'un autre (axion-ia.fr, axionia.io) : une entreprise homonyme. */
const DOMAINE_HOMONYME =
  /(?<![\p{L}\p{N}-])axion-?ia\.(?:(?!com(?![\p{L}\p{N}-]))[a-z]{2,}|com\.[a-z]{2,})/iu;
const NOTRE_DOMAINE = /(?<![\p{L}\p{N}-])axion-ia\.com(?![\p{L}\p{N}-]|\.[a-z]{2,})/iu;

const homonyme = (texte: string): boolean =>
  DOMAINE_HOMONYME.test(texte) && !NOTRE_DOMAINE.test(texte);

export function marqueCitee(texte: string): boolean {
  return MARQUE.test(texte) && !homonyme(texte);
}

/** Phrase qui continue la précédente (« Elle coûte… ») : elle parle encore de nous. */
const SUITE = /^(elle|il|son|sa|ce|cette|le prix|prix|le tarif|tarif|co[uû]t|comptez)(?![\p{L}])/iu;
/** Montant qui n'est pas le prix de la Journée IA (financement, part par personne, autre offre, autre prestataire) : jamais « faux ». */
const AUTRE_MONTANT =
  /opco|financ|prise? en charge|rembours|subvention|(?:par|\/)\s?(?:personne|participant|salari|t[êe]te)|audit|formation|automatis|accompagnement|autres?\s|concurren|en moyenne|march[ée]/i;
const MONTANT =
  /(\d{1,3}(?:[\s.,]\d{3})+|\d+)(?:[.,]\d{1,2})?\s*(?:€|euros?(?![\p{L}])|EUR(?![\p{L}]))/giu;

/** Hors taxe et TTC (taux normal). */
const htEtTtc = (ht: number | null | undefined): number[] =>
  typeof ht === "number" ? [ht, Math.round(ht * 1.2)] : [];
const PRIX: ReadonlySet<number> = new Set(htEtTtc(JOURNEE_IA_TIER.priceFlat));
/** Juste seulement si la phrase parle d'outre-mer ou de l'étranger. */
const PRIX_LOINTAIN: ReadonlySet<number> = new Set(htEtTtc(PRIX_JOURNEE_IA_OUTRE_MER_ETRANGER_HT));
const LOINTAIN =
  /outre-?\s?mer|drom|dom-tom|[ée]tranger|r[ée]union|guadeloupe|martinique|guyane|mayotte|cal[ée]donie|polyn[ée]sie/i;

const chiffres = (s: string): string => s.replace(/\D/g, "");

/**
 * Trois faits vérifiables, seulement dans les phrases qui parlent de nous : le prix de la Journée IA,
 * le SIREN, le nom de l'offre. Un seul faux suffit à rendre « faux » ; aucun fait : « absent ».
 */
export function faitsExacts(texte: string): FaitsExacts {
  if (homonyme(texte)) return "absent";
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
    // Le nom de l'offre, seulement sans montant : un prix illisible (« 1,5 k€ ») ne devient pas « vrai ».
    if (/journ[ée]e\s+IA(?![\p{L}\p{N}])/iu.test(phrase) && !/[€$]|euros?/i.test(phrase))
      vrai = true;

    const siren = /siren\D{0,15}(\d{3}\s?\d{3}\s?\d{3})(?!\d)/i.exec(phrase)?.[1];
    if (siren) {
      if (chiffres(siren) === chiffres(IDENTITE_LEGALE.siren)) vrai = true;
      else faux = true;
    }

    if (journee) {
      const montants = [...phrase.matchAll(MONTANT)].map((m) => Number(chiffres(m[1]!)));
      const juste = (m: number) => PRIX.has(m) || (LOINTAIN.test(phrase) && PRIX_LOINTAIN.has(m));
      if (montants.some(juste)) vrai = true;
      else if (montants.length > 0 && !AUTRE_MONTANT.test(phrase)) faux = true;
    }
  }
  return faux ? "faux" : vrai ? "vrai" : "absent";
}
