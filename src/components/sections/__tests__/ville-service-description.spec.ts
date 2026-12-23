import { describe, expect, it } from "vitest";
import { VILLES } from "@/content/villes";
import { LONGUEUR_MAX_DESCRIPTION, descriptionVilleService } from "../ville-service-description";

const SERVICES = [
  ["Audit IA", "audit"],
  ["Interventions IA", "interventions"],
  ["Implémentation IA", "implementation"],
  ["Accompagnement un-à-un", "unAUn"],
  ["Sites web augmentés", "sitesWeb"],
] as const;

describe("descriptionVilleService", () => {
  const hero = "Un début commun à toutes les villes. ".repeat(8);

  it("préfixe par le service et la ville, avant la coupe à 157", () => {
    const d = descriptionVilleService({
      serviceName: "Audit IA",
      villeName: "Lyon",
      departement: "Rhône",
      hero,
      isFr: true,
    });
    expect(d.startsWith("Audit IA à Lyon (Rhône) : ")).toBe(true);
    expect(d.length).toBeLessThanOrEqual(LONGUEUR_MAX_DESCRIPTION + 1);
    expect(d.endsWith("…")).toBe(true);
  });

  it("ne coupe pas un texte court", () => {
    const d = descriptionVilleService({
      serviceName: "AI audit",
      villeName: "Nice",
      hero: "Short.",
      isFr: false,
    });
    expect(d).toBe("AI audit in Nice: Short.");
  });

  it("deux villes au hero identique donnent des descriptions différentes", () => {
    const a = descriptionVilleService({
      serviceName: "Audit IA",
      villeName: "Lyon",
      hero,
      isFr: true,
    });
    const b = descriptionVilleService({
      serviceName: "Audit IA",
      villeName: "Nice",
      hero,
      isFr: true,
    });
    expect(a).not.toBe(b);
  });

  it("descriptions uniques sur toutes les villes, par service et par langue", () => {
    for (const [nom, cle] of SERVICES) {
      for (const isFr of [true, false]) {
        const vues = new Map<string, string>();
        for (const v of VILLES) {
          const svc = (
            v.copy?.services as
              Record<string, { fr: { hero: string }; en: { hero: string } }> | undefined
          )?.[cle];
          if (!svc) continue;
          const d = descriptionVilleService({
            serviceName: nom,
            villeName: v.nameFr,
            departement: v.departementLabel ?? v.departement,
            hero: isFr ? svc.fr.hero : svc.en.hero,
            isFr,
          });
          expect(
            vues.has(d),
            `${v.slug} duplique ${vues.get(d)} (${cle}, ${isFr ? "fr" : "en"})`,
          ).toBe(false);
          vues.set(d, v.slug);
        }
      }
    }
  });
});
