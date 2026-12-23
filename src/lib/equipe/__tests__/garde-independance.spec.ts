import { describe, expect, it } from "vitest";
import { motsInterdits } from "../garde-independance";

describe("garde-independance", () => {
  it("refuse « Vous devez »", () => {
    expect(motsInterdits("Vous devez envoyer votre photo.", "prive")).not.toEqual([]);
    expect(motsInterdits("Vous devez envoyer votre photo.", "public")).not.toEqual([]);
  });
  it("refuse « objectif » en public", () => {
    expect(motsInterdits("Aucun objectif ne vous est assigné.", "public")).toContain(
      "« objectif »",
    );
  });
  it("accepte « apporteur d'affaires indépendant » en privé, le refuse en public", () => {
    expect(motsInterdits("Je suis apporteur d'affaires indépendant.", "prive")).toEqual([]);
    expect(motsInterdits("Je suis apporteur d'affaires indépendant.", "public")).not.toEqual([]);
  });
  it("Grenoble (siège) : accepté quelle que soit la ville de la fiche", () => {
    expect(motsInterdits("Je suis à Grenoble.", "public", { villePropre: "Grenoble" })).toEqual([]);
    expect(motsInterdits("Je suis à Grenoble.", "public")).toEqual([]);
    expect(motsInterdits("Je suis à Grenoble.", "public", { portee: "dur" })).toEqual([]);
    expect(motsInterdits("Je suis à Grenoble.", "public", { villePropre: "Lyon" })).toEqual([]);
  });
  it("normalise l'apostrophe typographique", () => {
    expect(motsInterdits("apporteur d’affaires", "public")).not.toEqual([]);
  });
});

describe("garde-independance : interdits du lot 10", () => {
  it.each([
    ["Je travaille ici depuis 2023.", "« depuis 2023 »"],
    ["Aucun gain garanti.", "« Aucun gain garanti »"],
    ["aucun gain garanti pour vous", "« Aucun gain garanti »"],
    ["Ce texte est généré par une IA.", "« généré / rédigé par une IA »"],
    ["Page rédigée par IA.", "« généré / rédigé par une IA »"],
    ["Texte généré par l'IA.", "« généré / rédigé par une IA »"],
  ])("trouve : %s", (texte, libelle) => {
    expect(motsInterdits(texte, "public")).toContain(libelle);
  });
  it("« Axion-IA » sans « .com » ne bloque plus, quel que soit le texte (décision du 14/12/2026)", () => {
    expect(motsInterdits("Avec Axion-IA, j'accompagne.", "public")).toEqual([]);
    expect(motsInterdits("Chez axion-ia à Lyon.", "public")).toEqual([]);
    expect(motsInterdits("Voir axion-ia.png", "public")).toEqual([]);
  });
  it("laisse passer « Axion-IA.com » et un texte propre", () => {
    expect(motsInterdits("Je présente Axion-IA.com à Lyon.", "public")).toEqual([]);
  });
  it("ne s'applique pas au profil privé", () => {
    expect(motsInterdits("Je travaille ici depuis 2023.", "prive")).toEqual([]);
  });
  it("Grenoble reste permis pour une personne de Grenoble", () => {
    expect(motsInterdits("Je suis à Grenoble.", "public", { villePropre: "Grenoble" })).toEqual([]);
  });
});

describe("garde-independance : mentions d'IA (pluriel, « des IA », écrit / créé)", () => {
  it.each([
    "Des textes générés par des IA.",
    "Ce texte est écrit par une IA.",
    "Page créée par l'IA.",
    "Contenus rédigés par des intelligences artificielles",
  ])("trouve : %s", (texte) => {
    const t = texte.replace("intelligences artificielles", "intelligence artificielle");
    expect(motsInterdits(t, "public")).toContain("« généré / rédigé par une IA »");
  });
  it("laisse passer une phrase qui parle d'IA sans dire qui a écrit", () => {
    expect(motsInterdits("J'aide les artisans à utiliser l'IA.", "public")).toEqual([]);
  });
});

describe("garde-independance : texte de la personne (14/12/2026)", () => {
  const T = "Gestion administrative et commerciale ; j'ai été commerciale. Elle couvre le dossier.";
  it("« commercial » et « couvre » passent dans un texte de personne", () => {
    expect(motsInterdits(T, "public", { texteDePersonne: true })).toEqual([]);
  });
  it("les mêmes mots bloquent dans un texte d'Axion-IA.com", () => {
    const r = motsInterdits(T, "public");
    expect(r).toContain("« commercial »");
    expect(r).toContain("« couvre »");
  });
  it("« salarié » et « territoire » bloquent toujours, même dans un texte de personne", () => {
    const r = motsInterdits("Salariés sur un territoire", "public", { texteDePersonne: true });
    expect(r).toEqual(expect.arrayContaining(["« salarié »", "« territoire »"]));
  });
});

describe("garde-independance : féminin, réseau, freelance (audit du 14/12/2026)", () => {
  it("« Apporteuse d'affaires IA » est refusée en public", () => {
    expect(motsInterdits("Apporteuse d'affaires IA", "public")).not.toEqual([]);
    expect(motsInterdits("Apporteurs", "public")).not.toEqual([]);
  });
  it("« Collaboratrice IA » est acceptée", () => {
    expect(motsInterdits("Collaboratrice IA", "public")).toEqual([]);
  });
  it("« réseau » et « freelance » sont refusés en public", () => {
    expect(motsInterdits("Du réseau Axion-IA.com", "public")).not.toEqual([]);
    expect(motsInterdits("Consultant freelance", "public")).not.toEqual([]);
    expect(motsInterdits("Consultante free-lance", "public")).not.toEqual([]);
  });
  it("« réseaux sociaux » n'est pas « réseau » : accepté partout, « réseau » seul refusé", () => {
    expect(motsInterdits("Je suis active sur les réseaux sociaux.", "public")).toEqual([]);
    expect(motsInterdits("Un réseau de partenaires", "public")).not.toEqual([]);
  });
  it("« réseau » : toléré dans un texte de personne, refusé dans un texte d'Axion-IA.com", () => {
    const t = "Je développe mon réseau local.";
    expect(motsInterdits(t, "public", { texteDePersonne: true })).toEqual([]);
    expect(motsInterdits(t, "public")).toContain("« réseau »");
  });
});

describe("intitulé du rôle", () => {
  it("refuse « Apporteuse d'affaires IA », accepte « Collaboratrice IA »", async () => {
    const { intituleAdmis } = await import("../garde-independance");
    const { schemaCommunApporteurV2 } = await import("../donnees/questionnaires");
    expect(intituleAdmis("Apporteuse d'affaires IA")).toBe(false);
    expect(intituleAdmis("Collaboratrice IA")).toBe(true);
    const base = {
      prenom: "Lea",
      presenteeComme: "collaboratrice",
      lieu: "Lyon",
      presentation: "x".repeat(300),
    };
    expect(
      schemaCommunApporteurV2.safeParse({ ...base, intitule: "Apporteuse d'affaires IA" }).success,
    ).toBe(false);
    expect(
      schemaCommunApporteurV2.safeParse({ ...base, intitule: "Collaboratrice IA" }).success,
    ).toBe(true);
    // Phrase libre de la personne : « commercial », « couvre », « responsable de » ne sont pas refusés.
    expect(
      schemaCommunApporteurV2.safeParse({
        ...base,
        intitule: "Ancienne commerciale, je fais connaître Axion-IA.com",
      }).success,
    ).toBe(true);
    expect(
      schemaCommunApporteurV2.safeParse({ ...base, intitule: "Développeur freelance" }).success,
    ).toBe(false);
  });
  it("schemaCommunV1 (autre catégorie) : aucun filtre d'intitulé (réservé à la catégorie apporteur)", async () => {
    const { schemaCommunV1 } = await import("../donnees/questionnaires");
    const base = {
      prenom: "Lea",
      lieu: "Lyon",
      presentation: "x".repeat(400),
      apport: "Un apport.",
    };
    const ok = (intitule: string) => schemaCommunV1.safeParse({ ...base, intitule }).success;
    expect(ok("Développeur full-stack")).toBe(true);
    expect(ok("Ancienne commerciale, je couvre le bâtiment")).toBe(true);
    expect(ok("Développeur freelance")).toBe(true);
    expect(ok("Un poste de manager")).toBe(true);
  });
});
