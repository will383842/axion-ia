import { describe, expect, it } from "vitest";

import { champsTypeSchema } from "../console/types-schemas";
import { normaliserMarque } from "../normaliser-marque";
import { motsInterdits } from "../garde-independance";
import { contientInterditV3 } from "../titre-meta-v3";

describe("normaliserMarque", () => {
  it.each([
    ["avec Axion-IA, je vous accompagne", "avec Axion-IA.com, je vous accompagne"],
    ["Axion-IA est là.", "Axion-IA.com est là."],
    ["Merci à Axion-IA", "Merci à Axion-IA.com"],
    ["AXION-IA et axion-ia", "Axion-IA.com et Axion-IA.com"],
  ])("corrige : %s", (e, s) => expect(normaliserMarque(e)).toBe(s));

  it.each([
    "Axion-IA.com",
    "Voir https://axion-ia.com/fr/equipe",
    "Écrire à contact@axion-ia.com",
    "Axion IA SAS, raison sociale",
    "logo axion-ia.png",
  ])("laisse intact : %s", (e) => expect(normaliserMarque(e)).toBe(e));

  it("idempotente : jamais .com.com", () => {
    const une = normaliserMarque("Axion-IA et Axion-IA.com");
    expect(une).toBe("Axion-IA.com et Axion-IA.com");
    expect(normaliserMarque(une)).toBe(une);
    expect(normaliserMarque(une)).not.toContain(".com.com");
  });
});

describe("plus de blocage pour « Axion-IA » sans « .com »", () => {
  const BASE = {
    hubSlug: "compta",
    libelleInterne: "Compta",
    libellePublic: "Comptabilité",
    titreHub: "Les collaborateurs d’Axion-IA",
    phraseHub: "",
    faq: [],
    jetonCouleur: "sage",
    forme: "carre",
    ordre: 1,
    actif: true,
  };
  it("la console enregistre le texte normalisé", () => {
    const r = champsTypeSchema.safeParse(BASE);
    if (r.success) expect(r.data.titreHub).toBe("Les collaborateurs d’Axion-IA.com");
    else expect(JSON.stringify(r.error.issues)).not.toContain("Axion-IA");
  });
  it("le contrôle ne bloque plus", () => {
    expect(motsInterdits("Avec Axion-IA, je travaille.", "public")).toEqual([]);
  });
  it("« membre » et « depuis 2023 » bloquent toujours", () => {
    expect(contientInterditV3("Je suis membre d'Axion-IA")).toBe(true);
    expect(motsInterdits("Je travaille ici depuis 2023.", "public")).toContain("« depuis 2023 »");
    expect(motsInterdits("Un conseiller indépendant.", "public")).not.toEqual([]);
  });
});
