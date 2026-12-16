// Les offres réelles d'Axion-IA.com, décrites en `Service` dans le catalogue de l'Organization.
//
// UNE SEULE SOURCE : les noms et descriptions viennent de `@/content/pricing` (les mêmes
// paliers que /tarifs, la réservation et llms.txt). Rien n'est écrit à la main ici, sauf le
// rattachement d'un palier à sa page publique.
//
// AUCUN PRIX : depuis l'interrupteur R7, le montant n'est public que pour la Journée IA, et
// celle-ci est citée par l'`@id` de son nœud Service (émis en entier par l'accueil et la
// landing, `seo/journee-ia-service.ts`), jamais redéfinie ici. Un palier dont le montant est
// masqué (`prixPublicMasque`) ou « sur devis » n'émet aucune `Offer` chiffrée. Si un montant
// redevient public, il est lu avec `prixAffichable` au moment de l'émission.

import {
  AUDIT_TIERS,
  IMPLEMENTATION_TIERS,
  INTERVENTION_TIERS,
  UN_A_UN_RECURRING_TIER,
  type PricingTier,
} from "@/content/pricing";

/** Un palier de `pricing.ts` et la page publique qui le présente. */
interface OffreOrganisation {
  readonly palier: PricingTier;
  readonly chemin: `/${string}`;
  /** Préfixe de famille, pour que « Mission PME » ne reste pas un nom sans contexte. */
  readonly famille: string;
}

function palier(liste: ReadonlyArray<PricingTier>, id: string): PricingTier {
  const p = liste.find((t) => t.id === id);
  if (!p) throw new Error(`[organisation-offres] palier introuvable dans pricing.ts : "${id}"`);
  return p;
}

export const OFFRES_ORGANISATION: ReadonlyArray<OffreOrganisation> = [
  { palier: palier(AUDIT_TIERS, "audit-flash"), chemin: "/audit", famille: "Audit IA" },
  { palier: palier(AUDIT_TIERS, "audit-cible"), chemin: "/audit", famille: "Audit IA" },
  { palier: palier(AUDIT_TIERS, "audit-strategique-pme"), chemin: "/audit", famille: "Audit IA" },
  { palier: palier(AUDIT_TIERS, "audit-strategique-eti"), chemin: "/audit", famille: "Audit IA" },
  {
    palier: palier(INTERVENTION_TIERS, "intervention-4h"),
    chemin: "/formations",
    famille: "Formation IA",
  },
  { palier: UN_A_UN_RECURRING_TIER, chemin: "/un-a-un", famille: "Accompagnement individuel" },
  {
    palier: palier(IMPLEMENTATION_TIERS, "impl-poc"),
    chemin: "/implementation",
    famille: "Mise en place de l'IA",
  },
  {
    palier: palier(IMPLEMENTATION_TIERS, "impl-mission-pme"),
    chemin: "/implementation",
    famille: "Mise en place de l'IA",
  },
  {
    palier: palier(IMPLEMENTATION_TIERS, "impl-mission-eti"),
    chemin: "/implementation",
    famille: "Mise en place de l'IA",
  },
];

/**
 * Les `Offer` du catalogue (hors Journée IA, citée par `@id`). Chaque `itemOffered` est un
 * `Service` sans prix, fourni par l'Organization (`@id`) et couvrant la France.
 */
export function buildOffresOrganisation(
  siteUrl: string,
  organizationId: string,
  premierePosition: number,
) {
  return OFFRES_ORGANISATION.map(({ palier: p, chemin, famille }, i) => {
    const motFamille = famille.toLowerCase().split(" ")[0] ?? "";
    const nom = p.labelFr.toLowerCase().startsWith(motFamille)
      ? p.labelFr
      : `${famille} · ${p.labelFr}`;
    return {
      "@type": "Offer",
      position: premierePosition + i,
      itemOffered: {
        "@type": "Service",
        name: nom,
        ...(p.descriptionFr ? { description: p.descriptionFr } : {}),
        url: `${siteUrl}/fr${chemin}`,
        provider: { "@id": organizationId },
        areaServed: { "@type": "Country", name: "France" },
      },
    };
  });
}
