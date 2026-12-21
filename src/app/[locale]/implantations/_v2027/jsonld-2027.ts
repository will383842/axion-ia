/**
 * JSON-LD des pages Implantations v2027. Hub : Service (France) + WebPage + BreadcrumbList (constructeurs existants) +
 * ItemList des régions + FAQPage (FAQ du hub, mot pour mot, par `Faq`). Région : mêmes nœuds + FAQPage (N13, à
 * confirmer par PC 3). Ville : Service (`areaServed` City + `sameAs` Wikidata), WebPage, BreadcrumbList ; PAS de
 * FAQPage (D7). Région d'outre-mer : aucune `Offer` ni prix (décision du 17/12/2026).
 */
import { SITE_URL, buildItemListJsonLd } from "@/lib/seo";
import {
  buildJourneeIaHubJsonLd,
  buildJourneeIaRegionJsonLd,
  buildJourneeIaVilleJsonLd,
} from "@/lib/seo/ville-service-jsonld";
import { DESCRIPTION_SERVICE_JOURNEE_IA, remplacerJetons } from "@/content/journee-ia-commun";
import {
  FORMULE_TARIF_OUTRE_MER,
  TITRE_HUB,
  descriptionRegion,
  descriptionVille,
  enRegion,
  estOutreMer,
  titreRegion,
  titreVille,
  wikidataVilleUrl,
  type RegionLocale,
  type VilleLocale,
} from "@/content/villes/journee-ia-locale";

import { CHEMIN_IMPLANTATIONS, DATE_MAJ_ISO, HUB } from "./contenu-2027";

const PUBLIE_HUB = "2026-05-08";
const PUBLIE_VILLES = "2026-05-26";

/** Le hub n'écrit aucun délai de remise du rapport : la phrase du Service (texte partagé) est ramenée à « ensuite ». */
const sansDelaiDeRemise = <T>(noeud: T): T =>
  JSON.parse(JSON.stringify(noeud).replace(/remis sous \d+ jours ouvrés/g, "remis ensuite")) as T;

export function jsonLdHub(regions: ReadonlyArray<RegionLocale>) {
  return [
    ...buildJourneeIaHubJsonLd({
      path: CHEMIN_IMPLANTATIONS,
      titre: TITRE_HUB,
      description: remplacerJetons(HUB.descriptionMeta),
      filAriane: [
        { name: "Accueil", href: "/" },
        { name: "Implantations", href: CHEMIN_IMPLANTATIONS },
      ],
      speakable: ["#hero-heading", "[data-en-bref]"],
      datePublished: PUBLIE_HUB,
      dateModified: DATE_MAJ_ISO,
    }).map(sansDelaiDeRemise),
    buildItemListJsonLd({
      locale: "fr",
      path: CHEMIN_IMPLANTATIONS,
      name: "La Journée IA, région par région",
      items: regions.map((r, i) => ({
        position: i + 1,
        name: `La Journée IA ${enRegion(r)}`,
        url: `${SITE_URL}/fr${CHEMIN_IMPLANTATIONS}/${r.slug}`,
      })),
    }),
  ];
}

export function jsonLdRegion(region: RegionLocale) {
  const path = `${CHEMIN_IMPLANTATIONS}/${region.slug}`;
  return buildJourneeIaRegionJsonLd({
    path,
    titre: titreRegion(region),
    description: descriptionRegion(region),
    region,
    filAriane: [
      { name: "Accueil", href: "/" },
      { name: "Implantations", href: CHEMIN_IMPLANTATIONS },
      { name: region.nameFr, href: path },
    ],
    speakable: ["#hero-heading", "[data-en-bref]"],
    datePublished: PUBLIE_HUB,
    dateModified: DATE_MAJ_ISO,
  });
}

export function jsonLdVille(ville: VilleLocale, region: RegionLocale) {
  const path = `${CHEMIN_IMPLANTATIONS}/${region.slug}/${ville.slug}`;
  const noeuds = buildJourneeIaVilleJsonLd({
    path,
    titre: titreVille(ville),
    description: descriptionVille(ville),
    ville,
    region,
    wikidataUrl: wikidataVilleUrl(ville.nameFr),
    filAriane: [
      { name: "Accueil", href: "/" },
      { name: "Implantations", href: CHEMIN_IMPLANTATIONS },
      { name: region.nameFr, href: `${CHEMIN_IMPLANTATIONS}/${region.slug}` },
      { name: ville.nameFr, href: path },
    ],
    speakable: ["#hero-heading", "[data-en-bref]"],
    datePublished: PUBLIE_VILLES,
    dateModified: DATE_MAJ_ISO,
  });
  if (!estOutreMer(region.slug)) return noeuds;
  // Ville d'une région d'outre-mer : le Service ne porte ni `Offer` ni montant (comme le Service d'une région).
  return noeuds.map((n) => {
    if (n["@type"] !== "Service") return n;
    const { offers: _offers, ...reste } = n;
    return {
      ...reste,
      description: remplacerJetons(
        DESCRIPTION_SERVICE_JOURNEE_IA.replace("{{PRIX}}.", FORMULE_TARIF_OUTRE_MER),
      ),
    };
  });
}
