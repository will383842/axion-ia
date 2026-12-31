// @vitest-environment node
// [E2] Accusé fusionné #13 : `contact-confirmed` lit un champ FACULTATIF `equipe`. Sans lui, le texte
// actuel reste inchangé (un ancien worker ignore le champ : rien de faux).
import { render } from "@react-email/render";
import { describe, expect, it } from "vitest";

import { EMAIL_LEGAL, EMAIL_SIGNATURE } from "@/lib/email/legal-footer";

import { avecDonneesRendu } from "../_layout";
import { ContactConfirmedEmail, contactConfirmedSubject } from "../contact-confirmed";

const BASE = {
  contactName: "Paul Martin",
  civilite: "Monsieur",
  prenom: "Paul",
  nomFamille: "Martin",
  submissionId: "11111111-1111-4111-8111-111111111111",
};
const EQUIPE = {
  prenom: "Marie",
  accord: "f",
  informe: true,
  rappelSouhaite: true,
  depuis: "equipe-marie-lyon-email",
};

async function rendre(payload: Record<string, unknown>, locale: "fr" | "en" = "fr") {
  const element = <ContactConfirmedEmail locale={locale} payload={payload} />;
  return avecDonneesRendu(
    { oppositionHref: "https://axion-ia.com/fr/opposition?jeton=exemple", lienEspace: null },
    async () => ({
      html: await render(element, { pretty: false }),
      // L'année du pied de page suit le calendrier : figée pour l'instantané.
      text: (await render(element, { plainText: true }))
        .replaceAll(EMAIL_LEGAL.address, "")
        .replace(/© \d{4}/g, "© 2026"),
    }),
  );
}

describe("contact-confirmed [E2]", () => {
  it("sans `equipe` : accusé de la variante « général » (instantané)", async () => {
    const { text } = await rendre(BASE);
    expect(text).toMatchSnapshot();
    expect(text).toContain("nous avons bien reçu votre demande.");
    expect(text).toContain("Elle est lue par notre équipe, et nous revenons vers vous.");
    expect(text).not.toContain("Référence");
    expect(text).not.toContain("Pour les sujets urgents");
    expect(contactConfirmedSubject("fr", BASE)).toBe("Votre demande est bien reçue");
  });

  it("avec informe + rappel souhaité : phrases exactes, objet, bouton", async () => {
    const { text, html } = await rendre({ ...BASE, equipe: EQUIPE });
    expect(contactConfirmedSubject("fr", { ...BASE, equipe: EQUIPE })).toBe(
      "Axion-IA.com a bien reçu votre message",
    );
    expect(text).toContain(
      "Axion-IA.com a bien reçu votre message et vous répond. Marie, collaboratrice Axion-IA.com, en est informée.",
    );
    expect(text).toContain(
      "Vous avez indiqué souhaiter, si possible, être rappelé par Marie : Marie est informée de votre souhait. Axion-IA.com vous rappelle.",
    );
    expect(text).toContain("Une simple question ? Répondez à cet e-mail.");
    expect(text).not.toContain("Pour les sujets urgents");
    expect(text).not.toContain("Votre message est bien arrivé");
    expect(text).toContain("Réserver un appel (gratuit)");
    expect(html).toContain("/fr/appel?depuis=equipe-marie-lyon-email");
    expect(text).toContain("Référence : 11111111-1111-4111-8111-111111111111");
    expect(text).toContain("Si vous n'êtes pas à l'origine de ce message");
  });

  it("accord masculin et accord inconnu", async () => {
    const m = await rendre({ ...BASE, equipe: { ...EQUIPE, accord: "m", rappelSouhaite: false } });
    expect(m.text).toContain("Marie, collaborateur Axion-IA.com, en est informé.");
    expect(m.text).not.toContain("Vous avez indiqué souhaiter");
    const { accord: _a, ...sansAccord } = EQUIPE;
    const n = await rendre({ ...BASE, equipe: sansAccord });
    expect(n.text).toContain("Marie, de l'équipe Axion-IA.com, pourra en prendre connaissance.");
    expect(n.text).toContain("Marie est informé(e) de votre souhait.");
  });

  it("avec informe: false : aucune mention du collaborateur, ni du rappel souhaité", async () => {
    const { text } = await rendre({ ...BASE, equipe: { ...EQUIPE, informe: false } });
    expect(text).toContain("Axion-IA.com a bien reçu votre message et vous répond.");
    expect(text).not.toContain("Marie");
    expect(text).not.toContain("informé");
    expect(text).not.toContain("rappelé par");
    expect(text).toContain("Une simple question ? Répondez à cet e-mail.");
  });

  it("jamais « {Prénom} a bien reçu », jamais « {Prénom} vous rappelle », jamais « indépendant »", async () => {
    const { text } = await rendre({ ...BASE, equipe: EQUIPE });
    expect(text).not.toMatch(/Marie a bien reçu|Marie vous rappelle/);
    expect(text).not.toMatch(/indépendant|freelance|apporteur d/i);
  });

  it("en anglais : l'accusé sans `equipe`, qui est ignoré", async () => {
    const { text } = await rendre({ ...BASE, equipe: EQUIPE }, "en");
    expect(text).toContain("Our team reads it, and we will get back to you.");
    expect(text).not.toContain("Marie");
    expect(contactConfirmedSubject("en", { equipe: EQUIPE })).toBe(
      "Your request has been received",
    );
  });

  it("un champ `equipe` mal formé est ignoré : accusé sans `equipe`", async () => {
    const { text } = await rendre({ ...BASE, equipe: { prenom: 3, depuis: "" } });
    expect(text).toContain("nous avons bien reçu votre demande.");
  });
});

describe("accusé client : aucun mot interdit (audit constat 1)", () => {
  it("ne dit jamais « réseau » ni « mise en relation »", async () => {
    for (const accord of ["f", "m", undefined] as const) {
      const { text } = await rendre({ ...BASE, equipe: { ...EQUIPE, accord } });
      expect(text).not.toMatch(/réseau|mise en relation/i);
    }
  });
});

describe("correctifs B (recette apporteurs du 2026-12-21)", () => {
  it("« Bonjour … » vient AVANT la référence de l'accusé `equipe`, une seule fois", async () => {
    for (const payload of [{ ...BASE, equipe: EQUIPE }]) {
      const { text } = await rendre(payload);
      const bonjour = text.indexOf("Bonjour Monsieur Martin,");
      const reference = text.indexOf("Référence : ");
      expect(bonjour).toBeGreaterThanOrEqual(0);
      expect(bonjour).toBeLessThan(reference);
      expect(text.match(/Bonjour Monsieur Martin,/g)).toHaveLength(1);
    }
  });

  it("signature et pied écrivent « Axion-IA.com » ; la raison sociale de la mention légale reste", async () => {
    const { text } = await rendre({ ...BASE, equipe: EQUIPE });
    expect(EMAIL_SIGNATURE.roleFr).toBe("Fondateur & CEO · Axion-IA.com");
    expect(EMAIL_SIGNATURE.roleEn).toBe("Founder & CEO · Axion-IA.com");
    expect(text).not.toMatch(/Axion-IA(?!\.com)\b/);
    expect(text).toContain(`${EMAIL_LEGAL.legalName} ·`);
    expect(text).toMatch(/© \d{4} Axion-IA\.com/);
  });
});
