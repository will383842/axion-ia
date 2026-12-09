// Fiche corr-audit-sur-mesure : les audits sur mesure et les comparaisons n'affichent
// ni délai chiffré (hors durées de mission), ni montant de projet, ni « même équipe ».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DELAI_AU_DEVIS_FR } from "@/content/faits-reference";
import { AUDIT_DETAIL_CONFIGS } from "@/content/audit-detail-configs";
import { COMPARISONS } from "@/content/comparaisons";

const lire = (p: string): string => readFileSync(join(process.cwd(), p), "utf-8");

const FICHIERS = [
  "src/content/audit-detail-configs.ts",
  "src/components/services/audit/AuditMethodologyDialog.tsx",
  "src/components/services/audit/AuditWhyChooseUs.tsx",
  "src/components/sections/AuditConversionBlocks.tsx",
  "src/app/[locale]/audit/demande/page.tsx",
  "src/app/[locale]/comparaisons/[slug]/page.tsx",
];

describe("audits sur mesure et comparaisons : faits de référence", () => {
  it("la source du délai est « délai précisé au devis »", () => {
    expect(DELAI_AU_DEVIS_FR).toBe("délai précisé au devis");
  });

  it.each(FICHIERS)("%s : aucune phrase « même équipe »", (f) => {
    expect(lire(f)).not.toMatch(
      /m[êe]me [ée]quipe|same team|une seule [ée]quipe|one team, no handover/i,
    );
  });

  it("aucun « sous 30 jours », « sous 48 h » ou « 7 jours » dans les configurations d'audit", () => {
    const txt = JSON.stringify(AUDIT_DETAIL_CONFIGS);
    expect(txt).not.toMatch(
      /sous 30 jours|within 30 days|sous 48 h|within 48|7 jours|7 days|7 j max/i,
    );
  });

  it("les durées de mission (semaines) restent", () => {
    expect(JSON.stringify(AUDIT_DETAIL_CONFIGS["audit-strategique-pme"])).toMatch(/semaines/);
  });

  it("la comparaison ne porte plus de montant de projet « cabinet »", () => {
    const txt = JSON.stringify(COMPARISONS);
    expect(txt).not.toMatch(/5 à 50 k€|5-50 k€|€5-50k|projet de plus de 5 k€|above €5k|> 5 k€/);
  });

  it("la page comparaison n'annonce plus « 5 jours »", () => {
    expect(lire("src/app/[locale]/comparaisons/[slug]/page.tsx")).not.toMatch(
      /en 5 jours|in 5 days/,
    );
  });

  it("audit/demande : zone et publics ouverts", () => {
    const t = lire("src/app/[locale]/audit/demande/page.tsx");
    expect(t).not.toMatch(/France & international|PME → grands groupes|worldwide/);
    expect(t).toContain("ZONE_INTERVENTION_FR");
  });

  it("les titres des pages audit utilisent le nom de marque et « · »", () => {
    expect(lire("src/app/[locale]/audit/page.tsx")).toContain("· ${BRAND.name}");
    expect(lire("src/app/[locale]/audit/demande/page.tsx")).toContain("· ${BRAND.name}");
  });
});
