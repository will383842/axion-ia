import { describe, expect, it } from "vitest";
import { VILLES } from "@/content/villes";
import {
  LONGUEUR_MAX_DESCRIPTION,
  LONGUEUR_MAX_DESCRIPTION_FR,
  descriptionVilleService,
} from "../ville-service-description";

const SERVICES = [
  ["Audit IA", "audit", "audit"],
  ["Formation IA en entreprise", "interventions", "interventions"],
  ["Implémentation IA opérationnelle", "implementation", "implementation"],
  ["Accompagnement IA 1-to-1 dirigeant", "unAUn", "un-a-un"],
  ["Création de site web & SaaS augmentés par l'IA", "sitesWeb", "sites-web-augmentes"],
] as const;

describe("descriptionVilleService", () => {
  const hero = "Un début commun à toutes les villes. ".repeat(8);

  it("garde les phrases entières qui tiennent, sans « … » ni titre répété", () => {
    const d = descriptionVilleService({
      service: "audit",
      serviceName: "Audit IA",
      villeName: "Lyon",
      departement: "Rhône",
      hero,
      isFr: true,
    });
    expect(d.startsWith("À Lyon (Rhône) : Un début commun à toutes les villes.")).toBe(true);
    expect(d.startsWith("Audit IA à Lyon")).toBe(false);
    expect(d.length).toBeLessThanOrEqual(LONGUEUR_MAX_DESCRIPTION_FR);
    expect(d.endsWith("villes.")).toBe(true);
  });

  it("ne coupe pas « Axion-IA.com » et n'ajoute pas de préfixe si la ville est déjà dite", () => {
    const d = descriptionVilleService({
      service: "implementation",
      serviceName: "Implémentation IA opérationnelle",
      villeName: "Lyon",
      hero: "Axion-IA.com met l’IA en place à Lyon. " + "x".repeat(200) + ".",
      isFr: true,
    });
    expect(d).toBe("Axion-IA.com met l’IA en place à Lyon.");
  });

  it("première phrase trop longue : phrase de repli entière, propre à la ville", () => {
    const d = descriptionVilleService({
      service: "sites-web-augmentes",
      serviceName: "Création de site web & SaaS augmentés par l'IA",
      villeName: "Le Mans",
      departement: "Sarthe",
      hero: "x".repeat(200) + ".",
      isFr: true,
    });
    expect(d.startsWith("Au Mans (Sarthe), ")).toBe(true);
    expect(d.endsWith(".")).toBe(true);
    expect(d.length).toBeLessThanOrEqual(LONGUEUR_MAX_DESCRIPTION_FR);
  });

  it("l'anglais garde l'ancienne règle", () => {
    const d = descriptionVilleService({
      service: "audit",
      serviceName: "AI audit",
      villeName: "Nice",
      hero,
      isFr: false,
    });
    expect(d.startsWith("AI audit in Nice: ")).toBe(true);
    expect(d.length).toBe(LONGUEUR_MAX_DESCRIPTION + 1);
  });

  it("deux villes au hero identique donnent des descriptions différentes", () => {
    const commun = { service: "audit", serviceName: "Audit IA", hero, isFr: true } as const;
    const a = descriptionVilleService({ ...commun, villeName: "Lyon" });
    const b = descriptionVilleService({ ...commun, villeName: "Nice" });
    expect(a).not.toBe(b);
  });

  it("chaque ville : description entière, sous 155, qui ne commence pas par le titre", () => {
    for (const [nom, cle, service] of SERVICES) {
      for (const v of VILLES) {
        const svc = (v.copy?.services as Record<string, { fr: { hero: string } }> | undefined)?.[
          cle
        ];
        if (!svc) continue;
        const d = descriptionVilleService({
          service,
          serviceName: nom,
          villeName: v.nameFr,
          departement: v.departementLabel ?? v.departement,
          hero: svc.fr.hero,
          isFr: true,
        });
        const ou = `${v.slug} (${cle}) : ${d}`;
        expect(d.length, ou).toBeLessThanOrEqual(LONGUEUR_MAX_DESCRIPTION_FR);
        expect(d, ou).toMatch(/[.!?]$/);
        expect(d, ou).not.toContain("…");
        expect(d.startsWith(`${nom} à ${v.nameFr}`), ou).toBe(false);
      }
    }
  });

  it("descriptions uniques sur toutes les villes, par service et par langue", () => {
    for (const [nom, cle, service] of SERVICES) {
      for (const isFr of [true, false]) {
        const vues = new Map<string, string>();
        for (const v of VILLES) {
          const svc = (
            v.copy?.services as
              Record<string, { fr: { hero: string }; en: { hero: string } }> | undefined
          )?.[cle];
          if (!svc) continue;
          const d = descriptionVilleService({
            service,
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
