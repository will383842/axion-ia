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
  it("Grenoble : accepté avec villePropre Grenoble, refusé sinon", () => {
    expect(motsInterdits("Je suis à Grenoble.", "public", { villePropre: "Grenoble" })).toEqual([]);
    expect(motsInterdits("Je suis à Grenoble.", "public")).not.toEqual([]);
    expect(motsInterdits("Je suis à Grenoble.", "public", { villePropre: "Lyon" })).not.toEqual([]);
  });
  it("normalise l'apostrophe typographique", () => {
    expect(motsInterdits("apporteur d’affaires", "public")).not.toEqual([]);
  });
});

describe("garde-independance : interdits du lot 10", () => {
  it.each([
    ["Je suis chez axion-ia depuis peu.", "« Axion-IA » sans « .com »"],
    ["Je travaille ici depuis 2023.", "« depuis 2023 »"],
    ["Aucun gain garanti.", "« Aucun gain garanti »"],
    ["aucun gain garanti pour vous", "« Aucun gain garanti »"],
    ["Ce texte est généré par une IA.", "« généré / rédigé par une IA »"],
    ["Page rédigée par IA.", "« généré / rédigé par une IA »"],
    ["Texte généré par l'IA.", "« généré / rédigé par une IA »"],
  ])("trouve : %s", (texte, libelle) => {
    expect(motsInterdits(texte, "public")).toContain(libelle);
  });
  it("ne bloque pas « Axion-IA » seul dans un texte de personne (corrigé automatiquement)", () => {
    expect(
      motsInterdits("Avec Axion-IA, j'accompagne.", "public", { marqueCorrigee: true }),
    ).toEqual([]);
    expect(motsInterdits("Avec Axion-IA, j'accompagne.", "public")).not.toEqual([]);
  });
  it("rougit pour « axion-ia » en minuscules (texte statique)", () => {
    expect(motsInterdits("Chez axion-ia à Lyon.", "public")).toContain(
      "« Axion-IA » sans « .com »",
    );
  });
  it("texte de personne : « axion-ia » / « AXION-IA » ne bloque pas, un fichier non réparable bloque", () => {
    const o = { marqueCorrigee: true };
    expect(motsInterdits("Chez axion-ia et AXION-IA-xxx.", "public", o)).toEqual([]);
    expect(motsInterdits("Voir axion-ia.png", "public", o)).toContain("« Axion-IA » sans « .com »");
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
