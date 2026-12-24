/** L8-2 : e-mails aux formateurs (lien personnel, salutation, textes corrigés). */
import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "..";

const LIEN = "https://axion-ia.com/fr/espace-formateur/connexion/JETON-ESSAI-123";

/** Le texte brut SANS les adresses de liens : ce qui est écrit sous les yeux. */
function visible(html: string): string {
  return html.replace(/<[^>]*>/g, " ");
}

describe("lien personnel non recopié sous le bouton", () => {
  it("lien de connexion formateur : le jeton reste dans le bouton seul", async () => {
    const r = await renderEmailTemplate("formateur-magic-link", "fr", { magicLink: LIEN });
    expect(r.html).toContain(LIEN);
    expect(visible(r.html)).not.toContain("JETON-ESSAI-123");
  });

  it.each(["formateur-dossier-lien", "formateur-dossier-relance"] as const)(
    "%s (famille B) : le lien du dossier n'est pas recopié",
    async (gabarit) => {
      const r = await renderEmailTemplate(gabarit, "fr", { prenom: "Camille", lien: LIEN });
      expect(r.html).toContain(LIEN);
      expect(visible(r.html)).not.toContain("JETON-ESSAI-123");
    },
  );
});
