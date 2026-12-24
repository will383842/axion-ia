// L8-4 (24/12/2026) : défauts D23 à D26 et D29 des e-mails de pages et de demandes.
import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "../index";

const plat = (s: string) => s.replace(/\s+/g, " ");
const rendre = (nom: string, payload: Record<string, unknown>) =>
  renderEmailTemplate(nom as never, "fr", payload);
const ESPACE = "https://exemple.invalid/apporteur/dossier/x/jeton";

describe("apporteur-page-invitation (D23, D24)", () => {
  it("le rappel 1 n'annonce pas qu'il sera le seul", async () => {
    const t = plat((await rendre("apporteur-page-invitation", { rappel: 1 })).text);
    expect(t).toContain("Nous nous permettons de vous en reparler, au cas où");
    expect(t).not.toContain("une fois, simplement");
  });

  it.each([
    [{ rappel: 1 }, "Facultative : vous pouvez la créer depuis votre espace, à votre rythme."],
    [{ rappel: 2 }, "Elle reste possible depuis votre espace, sans limite de date."],
    [{ variante: "accord_v2" }, "Nous ne publions rien sans votre nouvel accord."],
  ])("aperçu propre à %o, qui ne répète pas le titre", async (payload, apercu) => {
    const r = await rendre("apporteur-page-invitation", payload);
    expect(r.html.replace(/&#x27;/g, "'")).toContain(apercu);
  });
});

describe("apporteur-demande-via-page (D25)", () => {
  const base = { avecCoordonnees: true, entreprise: "Atelier Démo", lienEspace: ESPACE };

  it("offre à prendre : l'aperçu le dit", async () => {
    const r = await rendre("apporteur-demande-via-page", { ...base, gardeJusqu: "18 h 00" });
    expect(r.html).toContain("Vous pouvez prendre cette demande si vous le souhaitez.");
    expect(r.html).not.toContain("Cette information ne vous demande rien.");
  });

  it("simple information : aperçu inchangé", async () => {
    const r = await rendre("apporteur-demande-via-page", base);
    expect(r.html).not.toContain("si vous le souhaitez.");
  });
});

describe("apporteur-apres-echange (D26)", () => {
  const demandeUrl = "https://exemple.invalid/contrat";

  it("une seule pièce jointe : l'aperçu ne nomme aucun document", async () => {
    const r = await rendre("apporteur-apres-echange", {
      demandeUrl,
      piecesJointes: ["fiche-loi-ia"],
    });
    expect(r.html).toContain("Quelques documents utiles, en pièces jointes.");
    expect(r.html).not.toContain("les challenges du mois, en pièces jointes");
  });

  it("rappel 1 après un envoi sans pièce : aucun « documents joints »", async () => {
    const t = plat(
      (await rendre("apporteur-apres-echange", { demandeUrl, rappel: 1, premierSansPieces: true }))
        .text,
    );
    expect(t).toContain("après notre échange. Si vous souhaitez rejoindre");
    expect(t).not.toContain("documents joints");
  });

  it("ancienne charge (sans le champ) : texte inchangé", async () => {
    const t = plat((await rendre("apporteur-apres-echange", { demandeUrl, rappel: 1 })).text);
    expect(t).toContain("documents joints à mon premier e-mail");
  });
});

describe("entreprise-demande-page-relance (D29)", () => {
  it("sans nom : « Bonjour, vous avez écrit »", async () => {
    const t = plat((await rendre("entreprise-demande-page-relance", { etape: "j2" })).text);
    expect(t).toContain("Bonjour, vous avez écrit");
  });
});
