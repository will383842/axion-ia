import { describe, expect, it } from "vitest";

import {
  lireEntrees,
  planifierJourneeIA,
  planifierNouvelle,
  THEMES,
  TITRE_GROUPE_THEME,
  type EntreesNouvelle,
} from "../nouvelle-pure";
import { decouperTitres, empreinteTitres, listeTropLongue } from "../titres-pure";

const MAINTENANT = new Date("2026-12-20T10:00:00Z");

const entrees = (extra: Record<string, unknown> = {}): EntreesNouvelle => {
  const r = lireEntrees(
    { theme: "offre:journee-ia", famille: ["guides"], nombre: "10", ...extra },
    MAINTENANT,
  );
  if (!r.ok) throw new Error(r.erreurs.join(" "));
  return r.entrees;
};

describe("decouperTitres", () => {
  it("retours chariot, espaces, lignes vides, puces et numéros de début", () => {
    expect(
      decouperTitres("- un  titre\r\n\r\n  • deux\n1. trois\n2) quatre\n10 questions à poser\n"),
    ).toEqual(["un titre", "deux", "trois", "quatre", "10 questions à poser"]);
  });
  it("ne retire pas un nombre qui fait partie du titre", () => {
    expect(decouperTitres("2027 : ce qui change")).toEqual(["2027 : ce qui change"]);
  });
  it("tolérance : 200 lignes, 200 caractères", () => {
    expect(listeTropLongue(Array.from({ length: 200 }, () => "a"))).toBeNull();
    expect(listeTropLongue(Array.from({ length: 201 }, () => "a"))).toBe(
      "Liste trop longue : 200 lignes au plus. Rien n'a été enregistré.",
    );
    expect(listeTropLongue(["a".repeat(201)])).toMatch(/Rien n'a été enregistré\./);
  });
  it("empreinte : courte, stable, sensible au contenu", () => {
    expect(empreinteTitres(["a", "b"])).toMatch(/^[0-9a-f]{16}$/);
    expect(empreinteTitres(["a", "b"])).toBe(empreinteTitres(["a", "b"]));
    expect(empreinteTitres(["a", "b"])).not.toBe(empreinteTitres(["ab"]));
  });
});

describe("thème Journée IA", () => {
  it("groupe « Offre », PME et TPE à parts égales, formation", () => {
    const t = THEMES.find((x) => x.id === "offre:journee-ia")!;
    expect(TITRE_GROUPE_THEME[t.groupe]).toBe("Offre");
    expect(t.label).toBe("Journée IA");
    expect(t.champs).toEqual({
      serviceSector: "interventions_formations",
      audienceMix: { "PME:entreprise_privee": 50, "TPE:entreprise_privee": 50 },
    });
  });

  it("une seule campagne de guides, autant d'articles que de titres", () => {
    const p = planifierJourneeIA(entrees({ rythme: "2" }), ["a", "b", "c"]);
    if (!p.ok) throw new Error(p.message);
    expect(p.input).toMatchObject({
      name: "Journée IA · Guides · décembre 2026",
      contentTypeWeights: { blog_from_title: 100 },
      villeScopeMode: "global_queue",
      customVilleSlugs: [],
      dailyArticles: 2,
      totalTargetCount: 3,
      estimatedCostUsd: 4.5,
      durationMode: "fixed",
      searchIntentMix: { informational: 70, commercial_investigation: 30 },
      listeTitres: { offre: "Journée IA", titres: ["a", "b", "c"] },
    });
  });

  it("Villes cochée : refus", () => {
    const p = planifierJourneeIA(entrees({ famille: ["guides", "villes"] }), ["a"]);
    expect(p).toEqual({
      ok: false,
      message: "La campagne Journée IA n'écrit que des guides : décochez Villes.",
    });
  });

  it("le formulaire court refuse ce thème (envoi forgé)", () => {
    const p = planifierNouvelle(entrees(), {
      maintenant: MAINTENANT,
      villes: [],
      plafondGenerationJour: 20,
      dejaUtiliseJour: 0,
      budgetJour: { valeur: 100, brideur: "t" },
      relectureObligatoire: true,
    });
    expect(p).toEqual({
      ok: false,
      message: "La campagne Journée IA se prépare avec sa liste de titres.",
    });
  });
});

describe("ETI retiré de ce qu'on propose", () => {
  it("ni thème, ni adresse ancienne acceptée", () => {
    expect(THEMES.some((t) => t.id === "public:eti")).toBe(false);
    expect(lireEntrees({ theme: "public:eti", famille: ["guides"] }, MAINTENANT)).toEqual({
      ok: false,
      erreurs: ["Choisissez un thème."],
    });
  });
});
