/**
 * L5c, temps 1 : l'accusé du questionnaire de cadrage est connu du worker, et rien ne l'émet.
 * L'émission (`app/questionnaire/[id]/[jeton]/actions.ts`) est un second lot.
 */
import { describe, expect, it } from "vitest";

import { DORMANTS } from "@/server/email/apercu/catalogue";
import { EMAILS_AUTOMATIQUES_PAR_DEFAUT } from "@/server/email/outbox-policy";

import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../index";

const NOM = "questionnaire-cadrage-recu";

describe("questionnaire-cadrage-recu", () => {
  it("est connu du worker, classé automatique et encore sans émetteur", () => {
    expect(EMAIL_TEMPLATE_NAMES).toContain(NOM);
    expect(EMAILS_AUTOMATIQUES_PAR_DEFAUT).toContain(NOM);
    expect(DORMANTS).toContain(NOM);
  });

  it("accuse réception avec civilité et nom, sur la même ligne que la première phrase", async () => {
    const r = await renderEmailTemplate(NOM, "fr", { civilite: "monsieur", nomFamille: "Dupont" });
    expect(r.subject).toBe("Nous avons bien reçu vos réponses");
    expect(r.text.replace(/\s+/g, " ")).toContain("Bonjour Monsieur Dupont, merci pour le temps");
    expect(r.text).toContain("Axion-IA.com");
  });

  it("ne recopie aucune réponse et ne parle ni d'argent, ni de financement, ni de délai", async () => {
    const r = await renderEmailTemplate(NOM, "fr", {
      reponses: ["REPONSE-DU-VISITEUR"],
      repondant: "REPONDANT-SAISI",
      projet: "PROJET-INTERNE",
    });
    const tout = `${r.subject}\n${r.text}\n${r.html}`;
    for (const interdit of ["REPONSE-DU-VISITEUR", "REPONDANT-SAISI", "PROJET-INTERNE"]) {
      expect(tout).not.toContain(interdit);
    }
    expect(r.text).toContain("Bonjour, merci");
    expect(r.text).not.toMatch(/€|OPCO|financement|certifi|Qualiopi|sous \d|jours ouvrés/i);
  });
});
