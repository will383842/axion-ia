// Variante « option d'appel » de `apporteur-avenant-enregistre` : la notification de l'article 15.1, avec la COPIE de
// l'avenant accepté. Sans copie lisible, le rendu échoue (l'e-mail ne part pas, l'avenant ne prend pas effet).
import { describe, expect, it } from "vitest";

import {
  remplirAcceptationAppel,
  remplirPropositionAppel,
  sha256TexteAppel,
} from "@/features/apporteurs-reseau/avenant-page/texte-option-appel";
import { renderEmailTemplate } from "../index";

const PROPOSE = remplirPropositionAppel({
  societeIdentite: "société par actions simplifiée",
  apporteurPartie: "Camille ESSAI",
  apporteurStatut: "Entrepreneur individuel (hors micro)",
  apporteurSiren: "123 456 782",
  apporteurEtablissement: "dont le siège est 1 rue de l'Essai",
  apporteurRepresentant: ", agissant en son nom propre",
  versionSignee: "2.9",
  dateContresignature: "1 décembre 2026",
  contratSigneSha256: "a".repeat(64),
});
const ACCEPTE = remplirAcceptationAppel(PROPOSE, {
  apporteurSignataire: "Camille ESSAI",
  dateAcceptation: "10 décembre 2026 à 11 h 00 (heure de Paris)",
  texteSha256: sha256TexteAppel(PROPOSE),
});
const norm = (s: string) => s.replace(/\s+/g, " ");

describe("apporteur-avenant-enregistre, variante option d'appel", () => {
  it("objet, effet à l'envoi, et la copie ENTIÈRE du texte accepté ; rien de l'avenant 2.8", async () => {
    const r = await renderEmailTemplate("apporteur-avenant-enregistre", "fr", {
      prenom: "Camille",
      avenant: "option-appel-v1",
      texteAvenant: ACCEPTE,
    });
    const t = norm(r.text);
    expect(r.subject).toBe("Votre acceptation de l'avenant est enregistrée");
    expect(t).toContain("Bonjour Camille");
    expect(t).toContain("Il prend effet aujourd'hui, avec ce message.");
    expect(t).toContain("Accepté en ligne par Camille ESSAI");
    expect(t).toContain("Article 15. Date d'effet, durée et fin");
    expect(t).toContain(sha256TexteAppel(PROPOSE));
    expect(t).not.toMatch(/version 2\.8 s'applique|contrat 2\.8/);
  });

  it("sans copie, copie d'un autre texte ou copie non remplie : le rendu ÉCHOUE", async () => {
    for (const texteAvenant of [undefined, "", "Autre texte", PROPOSE, "x".repeat(90_000)]) {
      await expect(
        renderEmailTemplate("apporteur-avenant-enregistre", "fr", {
          prenom: "Camille",
          avenant: "option-appel-v1",
          ...(texteAvenant === undefined ? {} : { texteAvenant }),
        }),
      ).rejects.toThrow();
    }
  });

  it("sans la variante, l'e-mail de l'avenant 2.8 est inchangé", async () => {
    const r = await renderEmailTemplate("apporteur-avenant-enregistre", "fr", {
      prenom: "Camille",
      dateEffet: "15 décembre 2026",
    });
    expect(r.subject).toBe("Votre acceptation est enregistrée");
    expect(norm(r.text)).toContain("La version 2.8 s'applique à partir du 15 décembre 2026.");
  });
});
