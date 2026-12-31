/** Train 8 : une question reformulée par le stratège reste reconnue dans la page lue. */
import { describe, expect, it } from "vitest";
import { questionDeLaPage } from "./roles/question-de-page";

const PAGE = [
  "## Préparer son site pour l'export",
  "Voici ce qu'il faut regarder. Faut-il une version anglaise ? Cela dépend des clients.",
  "- Que cherche un acheteur en arrivant sur votre site ?",
  "Les fiches doivent rester claires.",
].join("\n");

describe("point 1 : question reformulée", () => {
  it.each([
    [
      "Faut-il une version anglaise pour répondre aux acheteurs étrangers ?",
      "Faut-il une version anglaise ?",
    ],
    [
      "Que cherche un acheteur avant de confier une pièce à un décolleteur ?",
      "Que cherche un acheteur en arrivant sur votre site ?",
    ],
  ])("reconnue : %s", (question, page) => {
    expect(questionDeLaPage(question, PAGE)).toEqual({ page, retenue: question });
  });

  it.each([
    "Combien coûte un catalogue papier pour un artisan ?",
    "Faut-il une version imprimée du catalogue ?",
    "Comment choisir un hébergeur pour son site ?",
    "Comment préparer un salon professionnel ?",
  ])("sans rapport : %s", (question) => {
    expect(questionDeLaPage(question, PAGE)).toBeNull();
  });

  it("page sans texte, ou sans question : rien", () => {
    const q = "Faut-il une version anglaise pour les acheteurs ?";
    expect(questionDeLaPage(q, "")).toBeNull();
    expect(questionDeLaPage(q, "Une version anglaise aide les acheteurs étrangers.")).toBeNull();
  });

  it.each([
    "Faut-il une version anglaise pour vendre en 2027 ?",
    "Faut-il une version anglaise pour vendre chez Airbus ?",
    "La loi oblige-t-elle à avoir une version anglaise ?",
  ])("ajout d'un chiffre, d'un nom ou d'une obligation : texte de la page (%s)", (question) => {
    expect(questionDeLaPage(question, PAGE)?.retenue).toBe("Faut-il une version anglaise ?");
  });

  it("intertitre : reconnu, mais jamais retenu à la place d'une question ajoutant un chiffre", () => {
    const page = "## Version anglaise du site";
    const q = "Faut-il une version anglaise du site ?";
    expect(questionDeLaPage(q, page)?.retenue).toBe(q);
    expect(questionDeLaPage("Faut-il 2 versions anglaises du site ?", page)).toBeNull();
  });

  it.each([
    "Vous cherchez un site internet ?",
    "Besoin d'un site internet ?",
    "Envie de refaire votre site internet ?",
    "Accueil Vous cherchez un site internet ?",
  ])("une publicité ne valide rien : %s", (pub) => {
    expect(questionDeLaPage("Combien coûte la création d'un site internet ?", pub)).toBeNull();
  });

  it("verbes d'action différents : écartée ; même verbe : reconnue", () => {
    const page = "Comment résilier un logiciel de facturation ?";
    expect(
      questionDeLaPage("Quel logiciel de facturation choisir pour un plombier ?", page),
    ).toBeNull();
    expect(
      questionDeLaPage("Comment résilier son logiciel de facturation en cours d'année ?", page),
    ).not.toBeNull();
  });

  it.each(["## 3. Faut-il une version anglaise ?", "3) Faut-il une version anglaise ?"])(
    "le numéro de tête n'est pas retenu : %s",
    (ligne) => {
      const r = questionDeLaPage("Faut-il une version anglaise pour vendre en 2027 ?", ligne);
      expect(r?.retenue).toBe("Faut-il une version anglaise ?");
    },
  );

  it("reste de menu devant la question : pas retenue à la place du modèle", () => {
    expect(
      questionDeLaPage(
        "Faut-il une version anglaise pour vendre en 2027 ?",
        "Accueil Faut-il une version anglaise ?",
      ),
    ).toBeNull();
  });
});
