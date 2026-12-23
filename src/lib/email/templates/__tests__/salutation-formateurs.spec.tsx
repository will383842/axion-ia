/**
 * Règle du 17/11 pour les sept e-mails aux formateurs : « Bonjour Camille, »,
 * sinon « Bonjour, ». Jamais le nom complet, et une charge ancienne (sans le
 * champ `prenom`) part toujours.
 */
import { describe, expect, it } from "vitest";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../index";

type EmailTemplateName = (typeof EMAIL_TEMPLATE_NAMES)[number];

const ANCIENNE = {
  formateurPrenomNom: "Camille Martin",
  formateurNom: "Martin",
  stagiairePrenomNom: "Dominique Durand",
  titreFormation: "IA pour les équipes",
  numeroSession: "S-001",
  dateDebut: "16 septembre 2026",
  dateFin: "17 septembre 2026",
  dateDebutFormation: "16 septembre 2026",
  modalite: "présentiel",
  lieu: "Lyon",
  natureContrat: "CDD",
  demiJournees: ["mercredi 16 septembre 2026 — matin"],
  mesures: ["Pauses supplémentaires"],
  magicLink: "https://axion-ia.com/fr/formateur/acces/abc",
  lienEspace: "https://axion-ia.com/fr/formateur",
  lienReponse: "https://axion-ia.com/fr/formateur/mission/abc",
};

const GABARITS: readonly EmailTemplateName[] = [
  "formateur-mission-proposee",
  "formateur-convocation-j7",
  "formateur-rappel-j1",
  "formateur-contresignature",
  "formateur-contrat-travail",
  "formateur-magic-link",
  "qualiopi-adaptation-formateur",
];

const rendre = async (nom: EmailTemplateName, charge: Record<string, unknown>) => {
  const r = await renderEmailTemplate(nom, "fr", charge);
  return { subject: r.subject, text: r.text.replace(/\s+/g, " ") };
};

describe("salutation des e-mails aux formateurs", () => {
  it.each(GABARITS)("%s : « Bonjour Camille, », jamais le nom complet", async (nom) => {
    const { text } = await rendre(nom, { ...ANCIENNE, prenom: "camille" });
    expect(text).toContain("Bonjour Camille, ");
    expect(text).not.toContain("Camille Martin");
    expect(text).not.toContain("Bonjour Martin");
  });

  it.each(GABARITS)("%s : charge ancienne → « Bonjour, », même objet", async (nom) => {
    const avant = await rendre(nom, ANCIENNE);
    expect(avant.text).toContain("Bonjour, ");
    expect(avant.text).not.toContain("Camille Martin");
    expect(avant.text).not.toContain("Bonjour Martin");
    const neuve = await rendre(nom, { ...ANCIENNE, prenom: "Camille" });
    expect(neuve.subject).toBe(avant.subject);
  });
});
