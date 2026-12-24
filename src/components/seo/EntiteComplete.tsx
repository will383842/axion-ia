/**
 * Forme COMPLÈTE de l'entité (Organization, WebSite, navigation) : accueil et /a-propos
 * seulement. Le layout sert partout ailleurs la forme compacte, sous les mêmes `@id` (H7b L4).
 */
import { JsonLdGraph } from "@/components/marketing/JsonLdGraph";
import { getQualiopiCredentialForJsonLd } from "@/components/qualiopi/organization-credential";
import { SERVICES, serviceOfficial } from "@/content/services";
import { env } from "@/env";
import type { Locale } from "@/i18n/routing";
import { SITE_URL, buildOrganizationJsonLd, buildWebsiteJsonLd } from "@/lib/seo";
import { buildSiteNavigationJsonLd } from "@/lib/seo/extended-schemas";

export async function EntiteComplete({ locale }: { locale: Locale }) {
  const input: Parameters<typeof buildOrganizationJsonLd>[0] = { locale };
  if (env.COMPANY_VAT_NUMBER) input.vatID = env.COMPANY_VAT_NUMBER;
  if (env.COMPANY_REGISTRATION_NUMBER) input.registrationNumber = env.COMPANY_REGISTRATION_NUMBER;
  // Certification Qualiopi lue en base ; `null` au build stub : le champ est alors omis.
  const qualiopi = await getQualiopiCredentialForJsonLd();
  if (qualiopi) input.qualiopiCertification = qualiopi;

  // Navigation primaire, dérivée de `SERVICES` : la Journée IA ouvre la liste, les tarifs la ferment.
  const fr = locale === "fr";
  const navigation = buildSiteNavigationJsonLd([
    { name: "La Journée IA", url: `${SITE_URL}/${locale}/journee-ia`, position: 1 },
    ...SERVICES.map((s, i) => ({
      name: serviceOfficial(s, fr),
      url: `${SITE_URL}/${locale}${s.href}`,
      position: i + 2,
    })),
    {
      name: fr ? "Tarifs" : "Pricing",
      url: `${SITE_URL}/${locale}/tarifs`,
      position: SERVICES.length + 2,
    },
  ]);

  return (
    <JsonLdGraph
      schemas={[buildOrganizationJsonLd(input), buildWebsiteJsonLd({ locale }), navigation]}
    />
  );
}
