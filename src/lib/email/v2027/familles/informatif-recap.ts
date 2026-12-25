/**
 * Récapitulatif de la famille « informatif » (lot E8) : seul `roi-report` porte un bloc, l'estimation chiffrée
 * du simulateur de gains (valeur annuelle, fourchette, heures, équivalent temps plein).
 *
 * Module PUR. Il LIT les nombres que l'outil a calculés et posés dans la charge ; il ne calcule, n'arrondit,
 * ne réordonne ni ne complète RIEN. Il ne fait que les METTRE EN FORME avec la même fonction d'affichage que le
 * corps du gabarit (`Intl.NumberFormat`, euros sans décimales, `fr-FR` / `en-GB`), pour que le bloc et le corps
 * disent exactement la même chose. Un nombre absent, non fini ou négatif ne produit aucune ligne : « NaN »,
 * « undefined » ou « 0 € » inventé ne peuvent pas atteindre le destinataire. Sans la valeur annuelle, aucun bloc.
 */

export interface LigneRecapInformatif {
  readonly cle: string;
  readonly valeur: string;
}

export interface RecapInformatif {
  readonly titre: string;
  readonly lignes: readonly LigneRecapInformatif[];
}

type Payload = Readonly<Record<string, unknown>>;

const L = {
  fr: {
    titre: "Votre estimation",
    valeur: "Valeur annuelle du temps récupérable",
    fourchette: "Fourchette réaliste",
    de: (bas: string, haut: string) => `de ${bas} à ${haut}`,
    heures: "Heures par an",
    fte: "Équivalent temps plein",
  },
  en: {
    titre: "Your estimate",
    valeur: "Annual value of the time you can recover",
    fourchette: "Realistic range",
    de: (bas: string, haut: string) => `${bas} to ${haut}`,
    heures: "Hours a year",
    fte: "Full-time equivalent",
  },
} as const;

/** Nombre exploitable : fini et positif ou nul. Tout le reste (NaN, Infinity, chaîne, absent) est écarté. */
function nombre(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
}

function euros(valeur: number, locale: "fr" | "en"): string {
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(valeur);
}

function nombreAffiche(valeur: number, locale: "fr" | "en"): string {
  return new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB").format(valeur);
}

/** Récapitulatif d'un nom d'envoi de la famille, ou `null` s'il n'y a rien de sûr à montrer. */
export function recapInformatif(
  nom: string,
  payload: Payload,
  locale: "fr" | "en",
): RecapInformatif | null {
  if (nom !== "roi-report") return null;
  const t = L[locale];
  const annuel = nombre(payload["savedEurPerYear"]);
  if (annuel === null) return null;
  const lignes: LigneRecapInformatif[] = [{ cle: t.valeur, valeur: euros(annuel, locale) }];
  const bas = nombre(payload["savedEurLow"]);
  const haut = nombre(payload["savedEurHigh"]);
  if (bas !== null && haut !== null) {
    lignes.push({ cle: t.fourchette, valeur: t.de(euros(bas, locale), euros(haut, locale)) });
  }
  const heures = nombre(payload["savedHoursPerYear"]);
  if (heures !== null) lignes.push({ cle: t.heures, valeur: nombreAffiche(heures, locale) });
  const fte = nombre(payload["fteRecovered"]);
  if (fte !== null) lignes.push({ cle: t.fte, valeur: nombreAffiche(fte, locale) });
  return { titre: t.titre, lignes };
}
