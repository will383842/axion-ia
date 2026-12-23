import { describe, expect, it } from "vitest";
import { detecterInterdits, type OptionsInterdits } from "../interdits-publication";
import { MOTIFS_DOCTRINE } from "../interdits-publication-doctrine";

const STRICT: OptionsInterdits = { actualite: false, financementPublicAutorise: false };
const codes = (t: string) => detecterInterdits(t, STRICT).map((d) => d.code);

describe("doctrine en code — cas bloqués", () => {
  it.each([
    ["mention-ia", "Texte généré par IA."],
    ["mention-ia", "Une page générée par IA."],
    ["mention-ia", "Contenu généré par l'IA"],
    ["mention-ia", "Contenu GÉNÉRÉE PAR L’IA"],
    ["mention-ia", "rédigé par une IA"],
    ["mention-ia", "Rédigé par l’IA"],
    ["depuis-2023", "Experts depuis 2023."],
    ["depuis-2023", "Notre équipe, DEPUIS 2023"],
    ["mention-ia", "Cet article a été généré par IA."],
    ["mention-ia", "Ce contenu est rédigé par une IA, relu par Williams."],
    ["mention-ia", "Texte principal. (généré par IA)"],
    ["siren-espace", "SIREN 912 345 678"],
    ["siren-espace", "SIRET : 912 345 678 00012."],
    ["siren-espace", "SIREN 912.345.678"],
    ["siren-espace", "SIRET 912 345 678\u00a000012"],
  ] as const)("%s : %s", (code, texte) => {
    expect(codes(texte)).toContain(code);
  });
});

describe("doctrine en code — faux positifs évités", () => {
  it.each([
    "Chez Axion-IA.com, nous formons.",
    "Voir https://axion-ia.com/formations/ia",
    "Écrire à contact@axion-ia.com",
    "www.axion-ia.com",
    "/images/axion-ia-logo.png",
    "axion-ia_logo.svg",
    "Depuis 2024, ou en 2023 seulement.",
    "L'année 2023 fut riche.",
    "Budget de 123 456 789 € pour l'État.",
    "Un prix de 1 234 567 euros.",
    "Population : 123 456 789 habitants en 2023 et 1 123 456 789.",
    "Généré par un script, rédigé par Williams.",
    "Relisez toujours un devis rédigé par une IA.",
    "Un contenu généré par IA doit être signalé.",
    "Depuis 2023, la détection des deepfakes progresse.",
    "800 000 000 utilisateurs",
    "200 000 000 dollars",
    "450 000 000 d'euros",
    "450 000 000 de citoyens",
  ])("ne bloque pas : %s", (texte) => {
    const c = codes(texte);
    for (const k of ["mention-ia", "depuis-2023", "siren-espace"]) {
      expect(c).not.toContain(k);
    }
  });
});

describe("doctrine en code — « depuis 2023 » : même verdict, coût linéaire", () => {
  it.each([
    ["contexte avant", "Nous formons les équipes depuis 2023.", true],
    ["contexte après", "Depuis 2023, notre équipe forme.", true],
    ["le point de « axion-ia.com » ne coupe pas la phrase", "Axion-IA.com, depuis 2023.", true],
    ["contexte dans la phrase d'avant", "Nous formons. Depuis 2023, tout change.", false],
    ["contexte dans la phrase d'après", "Depuis 2023, tout change. Nous formons.", false],
  ])("%s", (_nom, texte, attendu) => {
    expect(codes(texte).includes("depuis-2023")).toBe(attendu);
  });

  // La production tourne sous Node 22, où ce motif prenait plusieurs secondes sur ce texte (coût
  // quadratique). Node 24 (CI) masque le défaut : d'où la seconde garde, sur la forme du motif.
  it("un long texte sans ponctuation est lu en moins de 500 ms", () => {
    const texte = "mot ".repeat(10_000);
    const t0 = performance.now();
    expect(codes(texte)).toEqual([]);
    expect(performance.now() - t0).toBeLessThan(500);
  });

  it("le motif cherche « depuis 2023 » avant de relire la phrase en arrière", () => {
    const motif = MOTIFS_DOCTRINE.find((m) => m.code === "depuis-2023");
    expect(motif?.re.source.startsWith("(?<![a-z0-9])depuis 2023")).toBe(true);
  });
});
