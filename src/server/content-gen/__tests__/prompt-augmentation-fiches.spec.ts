// @vitest-environment node
/**
 * Fiches de public et de secteur dans le bloc 1 de l'augmentation de prompt, derrière
 * `CONTENU_GUIDE_CONVICTION_V1` (allumé en production ; le bloc n'est pas limité au profil
 * commercial) : interrupteur éteint = sortie identique à l'actuelle ; allumé = la fiche du public
 * et UNE seule fiche de secteur, présentes une seule fois. La fiche de secteur ne contient aucun
 * prix. La fiche de public n'est pas encore transmise par le worker (`targetPublic` non passé).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildPh3PromptAugmentation, type Ph3AugmentationInput } from "../prompt-augmentation";
import { getSectorPainContext, serializePainContextForPrompt } from "../kb/sector-pain-matrix";
import { TACHES_PAR_SECTEUR } from "../kb/taches-secteurs";
import { PUBLICS } from "../kb/publics";

const BASE: Ph3AugmentationInput = {
  contentType: "pain_point_solution",
  targetSearchIntent: "commercial_investigation",
  targetSecteur: "juridique",
  vertical: "audits",
};
const AVEC_PUBLIC: Ph3AugmentationInput = { ...BASE, targetPublic: "dirigeant-eti" };

const sauve = {
  q: process.env.QUALITY_PROFILES_ENABLED,
  g: process.env.CONTENU_GUIDE_CONVICTION_V1,
};
beforeEach(() => {
  process.env.QUALITY_PROFILES_ENABLED = "true";
  delete process.env.CONTENU_GUIDE_CONVICTION_V1;
});
afterEach(() => {
  for (const [k, v] of [
    ["QUALITY_PROFILES_ENABLED", sauve.q],
    ["CONTENU_GUIDE_CONVICTION_V1", sauve.g],
  ] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe("guide de conviction éteint : sortie identique à l'actuelle", () => {
  const attendu = `\n\n${serializePainContextForPrompt(getSectorPainContext("juridique", "audits")!)}`;

  it("la sortie est exactement le contexte douleur d'avant", () => {
    expect(buildPh3PromptAugmentation(BASE)).toBe(attendu);
  });

  it("un public visé ne change rien tant que l'interrupteur est éteint", () => {
    expect(buildPh3PromptAugmentation(AVEC_PUBLIC)).toBe(attendu);
  });

  it.each(["", "false", "TRUE", "1", "oui"])("la valeur « %s » n'allume pas", (v) => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = v;
    expect(buildPh3PromptAugmentation(AVEC_PUBLIC)).toBe(attendu);
  });

  it("F147 : les fiches ne dépendent plus de QUALITY_PROFILES_ENABLED, seulement du guide", () => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
    delete process.env.QUALITY_PROFILES_ENABLED;
    expect(buildPh3PromptAugmentation(AVEC_PUBLIC)).toContain("=== PUBLIC VISÉ");
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "false";
    expect(buildPh3PromptAugmentation(AVEC_PUBLIC)).toBe("");
  });
});

describe("guide de conviction allumé : fiches présentes une seule fois", () => {
  beforeEach(() => {
    process.env.CONTENU_GUIDE_CONVICTION_V1 = "true";
  });

  it("ajoute la fiche du public visé, une seule fois, après le contexte existant", () => {
    const s = buildPh3PromptAugmentation(AVEC_PUBLIC);
    expect(s.startsWith(buildPromptEteint())).toBe(true);
    expect(s.match(/=== PUBLIC VISÉ/g)).toHaveLength(1);
    expect(s).toContain("Dirigeant d'ETI");
  });

  it("ajoute UNE seule fiche de secteur : les tâches du secteur visé, jamais celles des autres", () => {
    const s = buildPh3PromptAugmentation(AVEC_PUBLIC);
    expect(s.match(/=== SECTEUR VISÉ/g)).toHaveLength(1);
    expect(s).toContain(TACHES_PAR_SECTEUR.juridique[0]);
    expect(s).not.toContain(TACHES_PAR_SECTEUR.sante_medecine[0]);
    expect(s).not.toContain(TACHES_PAR_SECTEUR.btp_immobilier[0]);
  });

  it("n'embarque jamais les 32 fiches de public", () => {
    const s = buildPh3PromptAugmentation(AVEC_PUBLIC);
    const presentes = PUBLICS.filter((p) => s.includes(p.libelle));
    expect(presentes.map((p) => p.id)).toEqual(["dirigeant-eti"]);
  });

  it("sans public visé, seule la fiche de secteur s'ajoute", () => {
    const s = buildPh3PromptAugmentation(BASE);
    expect(s).not.toContain("=== PUBLIC VISÉ");
    expect(s.match(/=== SECTEUR VISÉ/g)).toHaveLength(1);
  });

  it("un identifiant de public inconnu n'ajoute aucune fiche de public", () => {
    const s = buildPh3PromptAugmentation({ ...BASE, targetPublic: "inconnu" });
    expect(s).not.toContain("=== PUBLIC VISÉ");
  });

  it("un secteur de ville se rattache à sa page : une seule fiche de secteur", () => {
    const s = buildPh3PromptAugmentation({ ...AVEC_PUBLIC, targetSecteur: "tourisme" });
    expect(s.match(/=== SECTEUR VISÉ/g)).toHaveLength(1);
    expect(s).toContain("Restauration & hôtellerie");
  });

  it("un secteur sans page n'ajoute aucune fiche de secteur", () => {
    const s = buildPh3PromptAugmentation({ ...AVEC_PUBLIC, targetSecteur: "viticulture" });
    expect(s).not.toContain("=== SECTEUR VISÉ");
    expect(s.match(/=== PUBLIC VISÉ/g)).toHaveLength(1);
  });

  it("deux appels successifs rendent le même texte (pas d'accumulation)", () => {
    expect(buildPh3PromptAugmentation(AVEC_PUBLIC)).toBe(buildPh3PromptAugmentation(AVEC_PUBLIC));
  });
});

function buildPromptEteint(): string {
  return `\n\n${serializePainContextForPrompt(getSectorPainContext("juridique", "audits")!)}`;
}
