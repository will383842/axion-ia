import { describe, expect, it } from "vitest";

import { controlerFiche, type ContexteFiche, type FicheReecrite } from "../controles-fiche";
import { CONTEXTE_AUDIT, FICHE_AUDIT, FICHE_DESORDRE } from "./fiches-exemples";

const criteres = (
  fiche: Partial<FicheReecrite> = {},
  contexte: Partial<ContexteFiche> = {},
): number[] => [
  ...new Set(
    controlerFiche({ ...FICHE_AUDIT, ...fiche }, { ...CONTEXTE_AUDIT, ...contexte }).map(
      (m) => m.critere,
    ),
  ),
];

describe("contrôles par script d'une fiche", () => {
  it("accepte les exemples du plan", () => {
    expect(controlerFiche(FICHE_AUDIT, CONTEXTE_AUDIT)).toEqual([]);
    expect(controlerFiche(FICHE_DESORDRE, CONTEXTE_AUDIT)).toEqual([]);
  });

  it.each([
    [1, "L'audit à 490 € pour votre équipe."],
    [1, "Un contrat relu en deux minutes."],
    [1, "Gagnez 40 % de temps."],
    [1, "Vous gagnez trois fois plus de temps."],
    [2, "Un résultat garanti pour vous."],
    [2, "Un essai sans risque pour vous."],
    [2, "La meilleure façon de commencer."],
    [2, "Il reste des places limitées."],
    [3, "Une image générée par une IA."],
    [3, "Un visuel IA pour votre équipe."],
    [4, "Un cabinet à votre écoute."],
    [4, "Une société basée en Estonie."],
    [4, "Une équipe de douze personnes."],
    [5, "Sans frais de déplacement."],
    [5, "Nous venons à Grenoble."],
    [6, "Nos clients en parlent."],
    [32, "Prenez rendez-vous en ligne."],
  ])("critère %i : refuse « %s »", (critere, texte) => {
    expect(criteres({ caption: texte })).toContain(critere);
  });

  it("garde les faits de l'offre", () => {
    expect(criteres({ caption: "Pour les entreprises de 2 à 250 salariés." })).toEqual([]);
    expect(criteres({ caption: "On commence par une journée." })).toEqual([]);
  });

  it("autorise Grenoble sur sa seule fiche", () => {
    expect(criteres({ caption: "Nous venons à Grenoble." }, { slug: "ville-grenoble" })).toEqual(
      [],
    );
  });

  it("applique les interdits injectés, et échoue tant qu'ils ne sont pas branchés", () => {
    expect(criteres({ caption: "Un texte interdit-factice ici." })).toEqual([7]);
    expect(criteres({}, { interditsGalerie: null })).toEqual([7]);
  });

  it("refuse le jargon dans les champs courts, le tolère traduit dans la description", () => {
    expect(criteres({ caption: "Un chatbot (un assistant) répond." })).toEqual([28]);
    const description = `${FICHE_AUDIT.description} Un chatbot (un assistant qui répond) peut aider.`;
    expect(criteres({ description })).toEqual([]);
  });

  it("contrôle les longueurs et les formes", () => {
    expect(criteres({ alt: "Une bannière" })).toContain(9);
    expect(criteres({ title: "Axion-IA — Audit" })).toContain(11);
    expect(criteres({ metaDescription: "Trop courte." })).toContain(12);
    expect(criteres({ caption: FICHE_AUDIT.alt })).toContain(13);
    expect(criteres({ faq: [] })).toContain(24);
    expect(criteres({ description: "Voici une bannière." })).toContain(30);
    expect(criteres({ angle: { ...FICHE_AUDIT.angle, situation: "" } })).toContain(34);
  });

  it("contrôle les liens et la prochaine étape", () => {
    expect(criteres({ liens: ["/fr/audit", "/appel"] })).toEqual([32, 35]);
    expect(criteres({ liens: ["/fr/journee-ia"] })).toEqual([35]);
    expect(criteres({}, { villeSlug: "lyon" })).toEqual([35]);
    expect(
      criteres({ caption: "Voir https://axion-ia.com/fr/page-inconnue pour la suite." }),
    ).toContain(35);
  });

  it.each(["490", "490 €", "dès 490 par mois", "4 90", "quatre cent quatre-vingt-dix"])(
    "refuse le montant 490 sous la forme « %s »",
    (forme) => {
      for (const champ of ["caption", "description"] as const) {
        const manquements = controlerFiche(
          { ...FICHE_AUDIT, [champ]: `Vous hésitez ? Notre offre ${forme}.` },
          CONTEXTE_AUDIT,
        );
        expect(manquements.map((m) => m.message)).toContain(
          "montant 490, interdit sous toutes ses formes",
        );
      }
    },
  );

  it("refuse « faire exploser » et accepte un but recherché", () => {
    expect(criteres({ caption: "De quoi faire exploser vos ventes." })).toEqual([2]);
    expect(criteres({ caption: "Pour gagner du temps sur vos relances." })).toEqual([]);
    expect(criteres({ caption: "Le coaching IA 1-to-1, pour mieux vendre." })).toEqual([]);
  });

  it("exige un processus connu et le lien de l'offre choisie", () => {
    const angle = FICHE_AUDIT.angle;
    expect(criteres({ angle: { ...angle, processus: [] } })).toEqual([34]);
    expect(criteres({ angle: { ...angle, offre: "formations" } })).toEqual([35]);
    expect(
      criteres({
        angle: { ...angle, offre: "formations" },
        liens: [...FICHE_AUDIT.liens, "/fr/formations"],
      }),
    ).toEqual([]);
  });

  it("ne propose pas la Journée IA à une ETI", () => {
    expect(criteres({ angle: { ...FICHE_AUDIT.angle, profil: "ETI" } })).toContain(32);
  });
});
