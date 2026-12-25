/**
 * Qualiopi — Données de certification pour le JSON-LD `Organization.hasCredential`.
 *
 * Pont entre la couche qualiopi (DB-sourcée, gated Phase B) et `buildOrganizationJsonLd`
 * (générique, dans `@/lib/seo`). Le layout importe CE helper (`@/components/qualiopi/`,
 * pas un marqueur d'isolation) puis passe le résultat au builder — ainsi
 * `seo.ts` et `layout.tsx` n'importent jamais le module qualiopi.
 *
 * Renvoie `null` hors Phase B (cf. `getQualiopiPublicIdentity`). La `description`
 * réutilise la mention obligatoire verbatim (`formatMentionMarqueQualiopi`) +
 * la validité si renseignée — SSOT unique de la mention légale.
 */

import { isQualiopiCertificationObtenue } from "@/server/qualiopi/config/flag";
import { getQualiopiPublicIdentity } from "@/server/qualiopi/config/public-identity";
import { formatMentionMarqueQualiopi } from "@/server/qualiopi/legal/legal-mentions";

export async function getQualiopiCredentialForJsonLd(): Promise<{
  number: string;
  description: string;
  issuer?: string;
} | null> {
  const id = await getQualiopiPublicIdentity();
  if (!id) {
    // F148 (D7) : le badge de fin d'article émettait un `hasCredential` dès que la certification
    // est déclarée obtenue (QUALIOPI_CERTIFICATION_OBTENUE), sans exiger le n° ni la Phase B.
    // Ce JSON-LD vit maintenant dans le seul nœud `#organization` du layout : même condition,
    // mention générique (sans n°) tant que l'identité publique complète n'est pas disponible.
    return isQualiopiCertificationObtenue()
      ? {
          number: "",
          description: "Certification Qualiopi au titre de la catégorie « Actions de formation ».",
        }
      : null;
  }

  let description = formatMentionMarqueQualiopi(id.categoriesCertifiees);
  if (id.qualiopiValidite) {
    description += ` Certification valable jusqu'au ${id.qualiopiValidite}.`;
  }

  return {
    number: id.qualiopiNumero,
    description,
    ...(id.qualiopiOrganisme ? { issuer: id.qualiopiOrganisme } : {}),
  };
}
