// Lot 7 : « votre page web a été mise à jour » (gabarit « en ligne », charge `miseAJour`), et lien « Demander une modification ».
import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "../index";

const NOM = "apporteur-page-en-ligne";
const ADRESSE = "https://axion-ia.com/fr/equipe/camille-lyon";
const ESPACE = "https://axion-ia.com/apporteur/dossier/abc/jeton-secret";
const rendre = (payload: Record<string, unknown>) =>
  renderEmailTemplate(NOM as never, "fr", payload);
const plat = (s: string): string => s.replace(/\s+/g, " ");

describe("mise à jour de la page web (lot 7)", () => {
  it("sujet et texte courts, sans « en ligne » ni « bienvenue »", async () => {
    const r = await rendre({ prenom: "Camille", adresse: ADRESSE, miseAJour: true });
    expect(r.subject).toBe("Votre page web a été mise à jour sur Axion-IA.com");
    const t = plat(r.text);
    expect(t).toContain(
      "Votre page web a été mise à jour, comme vous l'aviez demandé. La voici : ",
    );
    expect(t).not.toContain("bienvenue");
    expect(t).not.toMatch(/généré par/i);
    expect(r.html).toContain(`href="${ADRESSE}"`);
  });

  it("sans `miseAJour`, l'e-mail « en ligne » est inchangé", async () => {
    const r = await rendre({ prenom: "Camille", adresse: ADRESSE });
    expect(r.subject).toBe("Votre page est en ligne sur Axion-IA.com");
  });

  it("« Demander une modification » mène à l'écran dédié seulement si l'interrupteur était allumé à l'envoi", async () => {
    const avec = await rendre({ adresse: ADRESSE, lienEspace: ESPACE, demanderModification: true });
    expect(avec.html).toContain(`href="${ESPACE}/ma-page/modifier"`);
    expect(avec.html).toContain("Demander une modification");
    const sans = await rendre({ adresse: ADRESSE, lienEspace: ESPACE });
    expect(sans.html).toContain(`href="${ESPACE}/aide?sujet=page"`);
    expect(sans.html).not.toContain("/ma-page/modifier");
    const maj = await rendre({
      adresse: ADRESSE,
      lienEspace: ESPACE,
      miseAJour: true,
      demanderModification: true,
    });
    expect(maj.html).toContain(`href="${ESPACE}/ma-page/modifier"`);
  });
});
