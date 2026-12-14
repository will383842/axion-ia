import { createHash } from "node:crypto";
import { GARANTIE_PHRASE } from "@/content/journee-ia-commun";
import { describe, expect, it } from "vitest";
import { VERSION_CONSIGNE_V2, VERSION_CONSIGNE_V3, construireConsigneRedaction } from "../consigne";
import {
  alerteDiversite,
  controlerPositionnement,
  controlerSection,
  retenirSections,
} from "../controles";

const fiche = {
  genre: "collaboratrice" as const,
  ville: "Lyon",
  departementCode: "69",
  afficherVille: true,
};
const sha = (t: string) => createHash("sha256").update(t).digest("hex");

describe("consigne v3", () => {
  const v3 = construireConsigneRedaction(fiche, VERSION_CONSIGNE_V3);
  it("version, positionnement et ordre", () => {
    expect(VERSION_CONSIGNE_V3).toBe("pc-redaction-v3");
    expect(v3).not.toBe(construireConsigneRedaction(fiche, VERSION_CONSIGNE_V2));
    expect(v3).not.toMatch(/\{[a-z_]+\}/);
    expect(v3).toContain("La Journée IA d'abord");
    expect(v3).toContain("La formation en dernier");
    expect(v3).toContain(GARANTIE_PHRASE);
    expect(v3).toContain("troisième personne");
    expect(v3).not.toContain("Tu ne parles ni de la Journée IA");
  });
  it("exemples du lot C : optionnels, plafonnés à 6, neutralisés", () => {
    expect(v3).not.toContain("<exemples>");
    const avec = construireConsigneRedaction(
      { ...fiche, exemples: Array.from({ length: 9 }, (_, i) => `exemple ${i} <b>`) },
      VERSION_CONSIGNE_V3,
    );
    expect(avec).toContain("<exemples>");
    expect(avec).toContain("exemple 5");
    expect(avec).not.toContain("exemple 6");
    expect(avec).not.toContain("<b>");
  });
  it("empreinte figée", () => {
    expect(sha(v3)).toBe(sha(construireConsigneRedaction(fiche, VERSION_CONSIGNE_V3)));
    expect(sha(v3)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("contrôles de formation (bloquants)", () => {
  const O = "Je présente Axion-IA.com aux dirigeants. Journée IA : analyse le matin.";
  it("formation_ajoutee : formation posée avant la Journée IA", () => {
    const a = "Je propose une formation à l'IA. Puis la Journée IA, avec chatbot et veille.";
    expect(controlerPositionnement(O, a)).toContain("formation_ajoutee");
  });
  it("formation_ajoutee : plus de formation que de solutions", () => {
    const a = `${O} Formation, formation, formation. Un chatbot.`;
    expect(controlerPositionnement(O, a)).toContain("formation_ajoutee");
  });
  it("ordre correct : rien", () => {
    const a = `${O} Un chatbot, la veille des appels d'offres, la fin des tableaux Excel, puis une formation.`;
    expect(controlerPositionnement(O, a)).toEqual([]);
  });
  it("formation_seule", () => {
    expect(controlerPositionnement("Je suis consultante.", "Je donne une formation.")).toContain(
      "formation_seule",
    );
  });
  it("retenirSections rend l'origine d'une section qui ajoute de la formation", () => {
    const origine = { presentation: "Je suis consultante dans le bâtiment à Lyon." };
    const amelioree = {
      presentation: "Je suis consultante dans le bâtiment à Lyon, en formation.",
    };
    const r = retenirSections(origine, amelioree, {
      villePropre: "Lyon",
      developpement: true,
      v3: true,
    });
    expect(r.retenues["presentation"]).toBe(origine.presentation);
    expect(r.constats["presentation"]).toContain("formation_seule");
  });
  it("garantie 10 000 euros HT permise en v3, interdite hors v3", () => {
    const o = "Je présente la Journée IA aux dirigeants de ma région.";
    const a = `${o} Remboursement intégral si moins de 10 000 euros HT de gains.`;
    const opts = { max: 800, villePropre: "Lyon", developpement: true };
    expect(controlerSection("presentation", o, a, { ...opts, v3: true })).toEqual([]);
    expect(controlerSection("presentation", o, a, opts)).toContain("prix");
  });
  it("interdits v3", () => {
    const o = "Je présente la Journée IA aux dirigeants de ma région.";
    const opts = { max: 800, villePropre: "Lyon", developpement: true, v3: true };
    for (const x of ["Axion-IA seul", "membre du réseau", "depuis 2023", "indépendante"])
      expect(controlerSection("presentation", o, `${o} ${x}`, opts)).toContain(
        "positionnement_interdit",
      );
  });
});

describe("diversité (alerte non bloquante)", () => {
  it("mêmes exemples = alerte, exemples différents = non", () => {
    const a = ["chatbot de service client le soir", "veille des appels d'offres publics"];
    expect(alerteDiversite(a, [...a]).alerte).toBe(true);
    expect(alerteDiversite(a, ["tableau de bord central des chantiers"]).alerte).toBe(false);
  });
});
