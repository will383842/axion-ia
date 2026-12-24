/**
 * Accès à l'espace stagiaire : la salutation ouvre le message (D17) et la durée
 * annoncée est celle du lien réellement créé (D19).
 */
import { describe, expect, it } from "vitest";
import { renderEmailTemplate } from "../index";

const rendre = async (charge: Record<string, unknown>) => {
  const r = await renderEmailTemplate("qualiopi-portail-acces", "fr", {
    stagiairePrenomNom: "Camille Martin",
    prenom: "Camille",
    lienPortail: "https://axion-ia.com/fr/portail/acces/abc",
    ...charge,
  });
  return { html: r.html, text: r.text.replace(/\s+/g, " ") };
};

const VARIANTES = [{}, { ouvertParOrganisme: true }];

describe("e-mail d'accès à l'espace stagiaire", () => {
  it.each(VARIANTES)("%j : « Bonjour Camille, » précède le corps", async (variante) => {
    const { text } = await rendre(variante);
    const corps = text.indexOf("espace stagiaire");
    expect(corps).toBeGreaterThan(-1);
    expect(text.indexOf("Bonjour Camille,")).toBeGreaterThan(-1);
    expect(text.indexOf("Bonjour Camille,")).toBeLessThan(corps);
  });

  it.each(VARIANTES)("%j : la durée suit la charge", async (variante) => {
    const { html, text } = await rendre({ ...variante, joursValidite: 7 });
    expect(text).toContain("personnel et valable 7 jours");
    expect(html).toContain("Personnel, valable 7 jours");
    expect(text).not.toContain("90 jours");
  });

  it.each(VARIANTES)("%j : charge ancienne, sans durée → 90 jours", async (variante) => {
    const { text } = await rendre(variante);
    expect(text).toContain("personnel et valable 90 jours");
  });

  it("un seul jour : « 1 jour »", async () => {
    const { text } = await rendre({ joursValidite: 1 });
    expect(text).toContain("valable 1 jour.");
  });

  it("accès ouvert par l'organisme : pied neutre", async () => {
    const { text } = await rendre({ ouvertParOrganisme: true });
    expect(text).toContain("Cet e-mail vous a été envoyé automatiquement.");
    expect(text).toContain("Une question ? Écrivez-nous :");
    expect(text).not.toContain("suite à une action sur votre compte");
    expect(text).not.toContain("à l'origine de cette demande");
  });

  it("lien redemandé par le stagiaire : pied inchangé", async () => {
    const { text } = await rendre({});
    expect(text).toContain("suite à une action sur votre compte");
    expect(text).toContain("Vous n'êtes pas à l'origine de cette demande ?");
  });

  it("écrit « cet e-mail »", async () => {
    const { text } = await rendre({});
    expect(text).toContain("ignorer cet e-mail.");
  });
});
