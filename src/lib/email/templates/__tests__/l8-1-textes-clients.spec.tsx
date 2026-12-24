// @vitest-environment node
// Fiche L8-1 : textes des e-mails aux clients (visio, préavis, ressources, avis).
import { render } from "@react-email/render";
import { describe, expect, it } from "vitest";

import { famille2027 } from "@/lib/email/v2027/familles";
import { recapRendezVous } from "@/lib/email/v2027/familles/rendez-vous-recap";
import { AvisDemandeClientEmail } from "../avis-demande-client";
import { AvisPublieEmail } from "../avis-publie";
import { AvisRefuseEmail } from "../avis-refuse";
import { PreavisSousTraitantsEmail } from "../preavis-sous-traitants";
import { RencontreInvitationEmail } from "../rencontre-invitation";
import { RessourcesMagicLinkEmail } from "../ressources-magic-link";
import { VisioEmailSuiviEmail } from "../visio-email-suivi";
import { ouvertureParagraphes, paragraphes, preEnTete } from "./regles-chassis";

type Gabarit = (p: { locale: "fr"; payload: Record<string, unknown> }) => React.ReactElement;

async function rendu(G: Gabarit, payload: Record<string, unknown>) {
  const html = await render(G({ locale: "fr", payload }));
  return { html, lignes: paragraphes(html), tout: paragraphes(html).join("\n") };
}

const DEBUT = "2026-10-09T08:30:00.000Z";
const MEET = "https://meet.google.com/abc-defg-hij";
const ZOOM = "https://zoom.us/j/123456";

describe("invitation à la visio", () => {
  it("sans lien : ni l'aperçu ni le corps ne disent que le lien est là", async () => {
    const r = await rendu(RencontreInvitationEmail, { debutIso: DEBUT, dureeMin: 45 });
    expect(preEnTete(r.html)).toBe("Le vendredi 9 octobre à 10 h 30, 45 minutes.");
    expect(r.tout).toContain("Nous vous enverrons le lien de la visio dans un message séparé.");
    expect(r.tout).not.toContain("le lien est dans ce message");
    expect(r.tout).not.toContain("Google Meet");
  });

  it("sans lien ni date : l'aperçu n'annonce pas de lien", async () => {
    const r = await rendu(RencontreInvitationEmail, {});
    expect(preEnTete(r.html)).not.toMatch(/lien/i);
  });

  it.each([
    [MEET, true],
    [ZOOM, false],
    ["https://meet.google.com.exemple.fr/abc", false],
  ])("%s : « Google Meet » seulement pour ce service", async (lienVisio, meet) => {
    const charge = { debutIso: DEBUT, dureeMin: 45, lienVisio };
    const r = await rendu(RencontreInvitationEmail, charge);
    expect(r.tout).toContain("en visioconférence");
    expect(r.tout.includes("Google Meet")).toBe(meet);
    const ou = recapRendezVous("rencontre-invitation", charge, "fr")?.lignes.find(
      (l) => l.cle === "Où",
    );
    expect(ou?.valeur).toBe(meet ? "Visioconférence Google Meet" : "En visioconférence");
  });

  it.each([
    [{ civilite: "monsieur", nomFamille: "Dupont" }, "Bonjour Monsieur Dupont,"],
    [{ prenom: "Camille" }, "Bonjour Camille,"],
    [{}, "Bonjour,"],
  ])("salue %j dans le bloc ouverture", async (identite, attendu) => {
    const r = await rendu(RencontreInvitationEmail, { debutIso: DEBUT, ...identite });
    expect(ouvertureParagraphes(r.html)).toEqual([
      expect.stringContaining(`${attendu} notre rendez-vous est prévu le `),
    ]);
  });
});

describe("suivi d'un rendez-vous", () => {
  it.each([
    [
      { contactName: "M. Dupont", civilite: "monsieur", nomFamille: "Dupont" },
      "Bonjour Monsieur Dupont,",
    ],
    [{ contactName: "Camille Dupont", prenom: "Camille" }, "Bonjour Camille,"],
    // Charge déjà en file : le nom n'est jamais découpé.
    [{ contactName: "M. Dupont" }, "Bonjour,"],
  ])("salue %j", async (identite, attendu) => {
    const r = await rendu(VisioEmailSuiviEmail, { paragraphes: ["Texte."], ...identite });
    expect(r.lignes).toContain(attendu);
    expect(r.tout).not.toContain("Bonjour M.,");
  });
});

describe("préavis", () => {
  it("« Bonjour, » ouvre le premier paragraphe, et lui seul", async () => {
    const r = await rendu(PreavisSousTraitantsEmail, {});
    expect(r.lignes.filter((l) => l.startsWith("Bonjour"))).toEqual([
      expect.stringMatching(/^Bonjour, à partir du /),
    ]);
  });

  it("n'est pas classé avec les e-mails à l'équipe", () => {
    expect(famille2027("preavis-sous-traitants")).toBe("rendez-vous");
  });
});

describe("salutation en tête", () => {
  it("ressources : la salutation ouvre le premier paragraphe", async () => {
    const r = await rendu(RessourcesMagicLinkEmail, { magicLink: "https://axion-ia.com/x" });
    expect(r.lignes.filter((l) => l.startsWith("Bonjour"))).toEqual([
      expect.stringMatching(/^Bonjour, vos documents/),
    ]);
  });

  it.each([
    ["avis demandé", AvisDemandeClientEmail, { prenom: "Camille" }, "Bonjour Camille,"],
    ["avis relancé", AvisDemandeClientEmail, { etape: "relance" }, "Bonjour,"],
    ["avis refusé", AvisRefuseEmail, { prenom: "Camille" }, "Bonjour Camille,"],
    ["avis publié", AvisPublieEmail, { prenom: "Camille" }, "Bonjour Camille,"],
    ["avis publié sans prénom", AvisPublieEmail, {}, "Bonjour,"],
  ] as const)(
    "%s : salutation et phrase dans le bloc ouverture",
    async (_n, G, payload, attendu) => {
      const r = await rendu(G, payload);
      expect(ouvertureParagraphes(r.html)).toEqual([
        expect.stringMatching(new RegExp(`^${attendu} \\p{Ll}`, "u")),
      ]);
      expect(r.lignes.filter((l) => l.startsWith("Bonjour"))).toHaveLength(1);
    },
  );
});

describe("avis refusé", () => {
  it("sans lien : dit comment en déposer un nouveau", async () => {
    const r = await rendu(AvisRefuseEmail, { motif: "hors_sujet" });
    expect(r.tout).toContain("Pour en déposer un nouveau, répondez à ce message.");
    expect(r.tout).not.toContain("Vous pouvez en déposer un nouveau");
  });

  it("avec lien : le bouton reste", async () => {
    const r = await rendu(AvisRefuseEmail, { lien: "https://axion-ia.com/fr/avis/deposer" });
    expect(r.tout).toContain("Vous pouvez en déposer un nouveau");
    expect(r.tout).toContain("Déposer un nouvel avis");
  });
});
