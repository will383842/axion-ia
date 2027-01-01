// @vitest-environment node
// Noms et candidats sans contrat : rien ne part tant que la mention publiée ne les cite pas
// (ADR 0051 § m). Ces essais lient les constantes de `config.ts` au texte de `legal.ts`.
import { afterEach, describe, expect, it, vi } from "vitest";

import { LEGAL_PAGES } from "@/content/legal";

import {
  isCrmSyncReseauCandidatsEnabled,
  isCrmSyncReseauEtapesEnabled,
  isCrmSyncReseauNomsEnabled,
  MENTION_PUBLIEE,
} from "../config";

/** La phrase publiée sur l'envoi du contrat au CRM, et celle qui la suit. */
function mentionDuContrat(): string {
  const page = LEGAL_PAGES.find((p) => p.slug === "politique-confidentialite")!;
  const corps = page.fr.sections.find((s) => s.title === "Réseau d'apporteurs d'affaires")!.body;
  const m = /Dès que nous vous envoyons un contrat d'apporteur,.*?jamais vous démarcher\./s.exec(
    corps,
  );
  return m?.[0] ?? "";
}

describe("la mention publiée commande les noms et les candidats", () => {
  afterEach(() => vi.unstubAllEnvs());

  const toutAllumer = () => {
    for (const v of [
      "",
      "_RESEAU",
      "_RESEAU_ETAPES",
      "_RESEAU_EMPREINTES",
      "_RESEAU_NOMS",
      "_RESEAU_CANDIDATS",
    ])
      vi.stubEnv(`CRM_SYNC${v}_ENABLED`, "true");
  };

  it("noms : la constante suit la mention (elle cite le prénom et le nom, ou non)", () => {
    const mention = mentionDuContrat();
    expect(mention).not.toBe("");
    expect(MENTION_PUBLIEE.noms).toBe(/prénom/i.test(mention) && /\bnom\b/i.test(mention));
  });

  it("candidats : la mention ne parle que d'un contrat envoyé, donc rien avant le contrat", () => {
    // La mention commence à l'envoi d'un contrat : tant que c'est le cas, elle ne couvre pas
    // les personnes sans contrat.
    expect(MENTION_PUBLIEE.candidats).toBe(
      !mentionDuContrat().startsWith("Dès que nous vous envoyons un contrat"),
    );
  });

  it("réglages allumés : ni noms ni candidats", () => {
    toutAllumer();
    expect(isCrmSyncReseauEtapesEnabled()).toBe(true);
    expect(isCrmSyncReseauNomsEnabled()).toBe(false);
    expect(isCrmSyncReseauCandidatsEnabled()).toBe(false);
  });
});
