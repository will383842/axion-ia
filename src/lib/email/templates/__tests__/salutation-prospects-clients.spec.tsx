/**
 * S4 — cinq e-mails aux prospects et clients ne saluent plus par le nom complet :
 * « Bonjour Monsieur Dupont, », sinon « Bonjour Michel, », sinon « Bonjour, ».
 * Les anciennes charges (nom complet seul) restent acceptées.
 */

import { describe, expect, it } from "vitest";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { renderEmailTemplate } from "../index";

const GABARITS = [
  "roi-report",
  "podcast-demande-recue",
  "avis-recu",
  "ressources-magic-link",
  "recueil-besoin",
] as const;

/** Les clés de nom complet lues avant ce lot. */
const ANCIENNE = {
  ...PAYLOAD_EXEMPLE,
  contactName: "Michel Dupont",
  leaderName: "Michel Dupont",
  destinataireNom: "Michel Dupont",
  civilite: undefined,
  prenom: undefined,
  nomFamille: undefined,
};

describe.each(GABARITS)("%s", (gabarit) => {
  const rendre = async (charge: Record<string, unknown>) =>
    (await renderEmailTemplate(gabarit, "fr", charge)).text.replace(/\s+/g, " ");

  it("ancienne charge : « Bonjour, », jamais le nom complet", async () => {
    const texte = await rendre(ANCIENNE);
    expect(texte).toContain("Bonjour,");
    expect(texte).not.toContain("Michel Dupont");
  });

  it("civilité et nom de famille : « Bonjour Monsieur Dupont, »", async () => {
    const texte = await rendre({ ...ANCIENNE, civilite: "monsieur", nomFamille: "Dupont" });
    expect(texte).toContain("Bonjour Monsieur Dupont,");
  });

  it("prénom seul : « Bonjour Michel, »", async () => {
    const texte = await rendre({ ...ANCIENNE, prenom: "Michel" });
    expect(texte).toContain("Bonjour Michel,");
  });
});
