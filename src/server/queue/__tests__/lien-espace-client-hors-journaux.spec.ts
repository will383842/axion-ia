/** Espace client (ADR 0086, lot L3) : la charge ne reste ni dans Redis, ni dans un journal. */
import { describe, expect, it } from "vitest";

import { urlPorteUnSecret } from "@/lib/analytics/routes-privees";
import { corpsAIgnorer } from "@/lib/observability/sentry-pii-scrub";
import { NOMS_ESPACE_CLIENT } from "@/lib/email/templates/espace-client-noms";
import { sanitizeJobData } from "../lib/sanitize-job-data";
import { OPTIONS_TACHE_LIEN_ESPACE_CLIENT } from "../options-lien-espace-client";

/** Volontairement sans forme de jeton : seuls le gabarit et le chemin permettent de le masquer. */
const JETON = "valeurInventee-Q7x";
const URL_ACCES = `https://exemple.invalid/fr/espace-client/acces/${JETON}`;

describe("options de tâche", () => {
  it("rien après succès, une heure et vingt tâches au plus après échec", () => {
    expect(OPTIONS_TACHE_LIEN_ESPACE_CLIENT).toEqual({
      removeOnComplete: true,
      removeOnFail: { age: 3600, count: 20 },
    });
  });
});

describe("journaux", () => {
  it("le recensement n'est pas vide", () => {
    expect([...NOMS_ESPACE_CLIENT].sort()).toEqual([
      "espace-client-invitation",
      "espace-client-lien",
    ]);
  });

  it.each(NOMS_ESPACE_CLIENT)("%s : la charge est retirée en entier", (template) => {
    const sortie = sanitizeJobData({
      template,
      to: "camille@exemple.invalid",
      payload: { prenom: "Camille", autreCle: JETON, lienEspaceClient: URL_ACCES },
    });
    expect(sortie?.["payload"]).toBe("[REDACTED]");
    expect(JSON.stringify(sortie)).not.toMatch(/valeurInventee|Camille/);
  });

  it("l'adresse est masquée dans tout autre texte", () => {
    const sortie = sanitizeJobData({ template: "autre", note: `Échec sur ${URL_ACCES} hier` });
    expect(sortie?.["note"]).toBe("Échec sur [REDACTED] hier");
  });

  it("mesure d'audience et rapports d'erreur : traitée comme l'accès du portail", () => {
    for (const chemin of [`/fr/espace-client/acces/${JETON}`, `/fr/portail/acces/${JETON}`]) {
      expect(urlPorteUnSecret(chemin), chemin).toBe(true);
      expect(corpsAIgnorer(chemin), chemin).toBe(true);
    }
    expect(urlPorteUnSecret("/fr/espace-client-presentation")).toBe(false);
  });
});
