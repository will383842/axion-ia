// Expéditeurs d'administration, d'OPCO, d'URSSAF et de banque : fonction PURE, sur le domaine de l'adresse.
// L'étiquette est calculée à l'affichage : la base n'admet pas de catégorie de plus sans migration.

const DOMAINES: readonly string[] = [
  // Administrations et organismes sociaux (`gouv.fr` couvre les impôts et les ministères).
  "gouv.fr",
  "urssaf.fr",
  "net-entreprises.fr",
  "service-public.fr",
  "inpi.fr",
  "insee.fr",
  "infogreffe.fr",
  "francetravail.fr",
  "ameli.fr",
  "msa.fr",
  "cnil.fr",
  "caissedesdepots.fr",
  "bpifrance.fr",
  "agefiph.fr",
  "cngtc.fr",
  // Certification.
  "francecompetences.fr",
  "afnor.org",
  "bureauveritas.com",
  "certifopac.fr",
  // OPCO.
  "opco-atlas.fr",
  "akto.fr",
  "opcoep.fr",
  "lopcommerce.com",
  "ocapiat.fr",
  "afdas.com",
  "constructys.fr",
  "opco2i.fr",
  "uniformation.fr",
  "opcomobilites.fr",
  "opco-sante.fr",
  // Banques.
  "bnpparibas.com",
  "bnpparibas.net",
  "societegenerale.fr",
  "sg.fr",
  "credit-agricole.fr",
  "creditmutuel.fr",
  "cic.fr",
  "lcl.fr",
  "banquepopulaire.fr",
  "caisse-epargne.fr",
  "caisse-epargne.com",
  "labanquepostale.fr",
  "banque-france.fr",
  "hsbc.fr",
  "qonto.com",
  "shine.fr",
  "revolut.com",
];

/** Services qui envoient des codes : pour le masquage SEULEMENT, ils ne changent ni rangement ni étiquette. */
const SERVICES: readonly string[] = [
  // Banques hors de la liste des administrations : masquage seulement, aucune étiquette.
  "boursorama.com",
  "boursobank.com",
  "fortuneo.fr",
  "hellobank.fr",
  "bred.fr",
  "credit-cooperatif.coop",
  "ing.fr",
  "n26.com",
  "wise.com",
  "google.com",
  "microsoft.com",
  "apple.com",
  "amazon.com",
  "amazon.fr",
  "paypal.com",
  "paypal.fr",
  "stripe.com",
  "github.com",
  "ovh.com",
  "ovhcloud.com",
  "cloudflare.com",
  "linkedin.com",
  "facebookmail.com",
  "zoho.com",
  "zoho.eu",
  "docusign.net",
  "docusign.com",
  "yousign.com",
  "yousign.app",
];

const duDomaine = (hote: string, liste: readonly string[]): boolean =>
  liste.some((d) => hote === d || hote.endsWith(`.${d}`));

export function estServiceConnu(adresse: string): boolean {
  return duDomaine(adresse.slice(adresse.lastIndexOf("@") + 1).toLowerCase(), SERVICES);
}

/** Les greffes des tribunaux ont chacun leur domaine (« greffe-tc-<ville>.fr »). */
const GREFFE = /(?:^|\.)greffe-[a-z0-9-]+\.fr$/;

export function estAdministration(adresse: string): boolean {
  const arobase = adresse.lastIndexOf("@");
  if (arobase < 0) return false;
  const hote = adresse.slice(arobase + 1).toLowerCase();
  if (GREFFE.test(hote)) return true;
  return duDomaine(hote, DOMAINES);
}
