/**
 * Règle du 17/11 pour les quinze e-mails aux stagiaires et à l'entreprise :
 * « Bonjour Monsieur Dupont, », sinon « Bonjour Camille, », sinon « Bonjour, ».
 * Jamais le nom complet, et une charge ancienne (sans les champs neufs) part toujours.
 */
import { describe, expect, it } from "vitest";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../index";

type EmailTemplateName = (typeof EMAIL_TEMPLATE_NAMES)[number];

const COMMUNE = {
  titreFormation: "IA pour les équipes",
  numeroSession: "S-001",
  dateDebut: "16 septembre 2026",
  dateFin: "17 septembre 2026",
  dateDebutFormation: "16 septembre 2026",
  dateFinFormation: "17 septembre 2026",
  modalite: "présentiel",
  raisonSociale: "Durand SAS",
  lienQuestionnaire: "https://axion-ia.com/fr/q/abc",
  libelleQuestionnaire: "questionnaire à froid",
  lienEmargement: "https://axion-ia.com/fr/portail/emarger/abc",
  lienPresence: "https://axion-ia.com/fr/portail/presence/abc",
  lienPortail: "https://axion-ia.com/fr/portail/acces/abc",
  lienEnquete: "https://axion-ia.com/fr/enquete/abc",
  typeDocument: "attestation",
  mesures: ["Pauses supplémentaires"],
};

/** Variantes de rédaction qui portent chacune leur propre salutation. */
const STAGIAIRE: ReadonlyArray<[EmailTemplateName, Record<string, unknown>]> = [
  ["qualiopi-convocation", {}],
  ["qualiopi-rappel-j7", {}],
  ["qualiopi-rappel-j1", {}],
  ["qualiopi-satisfaction-j1", {}],
  ["qualiopi-suivi-j30", {}],
  ["qualiopi-positionnement", {}],
  ["qualiopi-questionnaire-relance", {}],
  ["qualiopi-adaptation-stagiaire", {}],
  ["qualiopi-attestation-disponible", {}],
  ["qualiopi-attestation-disponible", { heuresSuiviesSeulement: true }],
  ["qualiopi-portail-acces", {}],
  ["qualiopi-portail-acces", { ouvertParOrganisme: true }],
  ["qualiopi-emargement-lien", {}],
  ["qualiopi-presence-confirmation", {}],
];

const ENTREPRISE: readonly EmailTemplateName[] = [
  "qualiopi-enquete-entreprise",
  "qualiopi-liste-stagiaires",
  "qualiopi-presence-entreprise",
];

const rendre = async (
  nom: EmailTemplateName,
  charge: Record<string, unknown>,
  locale: "fr" | "en" = "fr",
) => {
  const r = await renderEmailTemplate(nom, locale, { ...COMMUNE, ...charge });
  return { subject: r.subject, text: r.text.replace(/\s+/g, " ") };
};

describe("salutation des e-mails aux stagiaires", () => {
  const ancienne = { stagiairePrenomNom: "Camille Martin" };

  it.each(STAGIAIRE)(
    "%s %j : « Bonjour Camille, », jamais le nom complet",
    async (nom, variante) => {
      const { text } = await rendre(nom, { ...ancienne, ...variante, prenom: "camille" });
      expect(text).toContain("Bonjour Camille, ");
      expect(text).not.toContain("Camille Martin");
    },
  );

  it.each(STAGIAIRE)("%s %j : charge ancienne → « Bonjour, »", async (nom, variante) => {
    const avant = await rendre(nom, { ...ancienne, ...variante });
    expect(avant.text).toContain("Bonjour, ");
    expect(avant.text).not.toContain("Camille Martin");
    const neuve = await rendre(nom, { ...ancienne, ...variante, prenom: "Camille" });
    expect(neuve.subject).toBe(avant.subject);
  });

  it("émargement en anglais : « Hello Camille, »", async () => {
    const { text } = await rendre(
      "qualiopi-emargement-lien",
      { ...ancienne, prenom: "Camille" },
      "en",
    );
    expect(text).toContain("Hello Camille, here is your personal link");
  });

  it("copie de la convocation à l'entreprise : pas de salut, le stagiaire reste nommé", async () => {
    const { text } = await rendre("qualiopi-convocation", { ...ancienne, copieEntreprise: true });
    expect(text).not.toContain("Bonjour");
    expect(text).toContain("de la convocation de Camille Martin");
    expect(text).toContain("Nous avons le plaisir de vous convoquer");
  });
});

describe("salutation des e-mails à l'entreprise", () => {
  const ancienne = { contactNom: "Dominique Durand", stagiairePrenomNom: "Camille Martin" };

  it.each(ENTREPRISE)("%s : civilité et nom de famille", async (nom) => {
    const { text } = await rendre(nom, {
      ...ancienne,
      civilite: "monsieur",
      prenom: "Dominique",
      nomFamille: "DURAND",
    });
    expect(text).toContain("Bonjour Monsieur Durand, ");
    expect(text).not.toContain("Dominique Durand");
  });

  it.each(ENTREPRISE)(
    "%s : sans civilité → prénom ; charge ancienne → « Bonjour, »",
    async (nom) => {
      const avecPrenom = await rendre(nom, { ...ancienne, prenom: "Dominique" });
      expect(avecPrenom.text).toContain("Bonjour Dominique, ");
      const vieille = await rendre(nom, ancienne);
      expect(vieille.text).toContain("Bonjour, ");
      expect(vieille.text).not.toContain("Dominique Durand");
      expect(vieille.subject).toBe(avecPrenom.subject);
    },
  );

  it("présence : le participant reste désigné par son nom dans le corps", async () => {
    const { text } = await rendre("qualiopi-presence-entreprise", ancienne);
    expect(text).toContain("Camille Martin n'a pas confirmé sa présence");
  });
});

describe("salutation en tête du corps (REFONTE-514)", () => {
  it.each(STAGIAIRE)("%s %j : « Bonjour » ouvre le premier paragraphe", async (nom, variante) => {
    for (const rang of [1, 2]) {
      const { html } = await renderEmailTemplate(nom, "fr", {
        ...COMMUNE,
        ...variante,
        prenom: "Camille",
        rang,
      });
      const paragraphes = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map((p) =>
        p[1]!.replace(/<!--[\s\S]*?-->|<[^>]*>/g, "").trim(),
      );
      const salut = paragraphes.findIndex((p) => p.startsWith("Bonjour Camille, "));
      expect(salut).toBeGreaterThanOrEqual(0);
      // Rien du corps avant la salutation : au plus le surtitre ou le titre, jamais une phrase.
      expect(paragraphes.slice(0, salut).filter((p) => /\.\s*$/.test(p))).toEqual([]);
    }
  });
});
