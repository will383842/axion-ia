// L'e-mail « après notre échange » — trois variantes, un gabarit (2026-12-08).

import { beforeAll, describe, expect, it } from "vitest";

import { renderEmailTemplate } from "../index";
import { COPY_APRES_ECHANGE } from "../apporteur-apres-echange";
import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";

const LIEN =
  "https://axion-ia.com/apporteur/dossier/demande-contrat/11111111-1111-4111-8111-111111111111/1.abc";
const TOUTES = ["rejoindre-le-reseau", "fiche-commissions", "fiche-loi-ia", "affiche-challenge"];
const LIBELLE_BOUTON = "Je souhaite devenir apporteur d'affaires – recevoir mon contrat";

function texte(h: string): string {
  return h
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<head[\s\S]*?<\/head>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&nbsp;| /g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
}

async function rendu(extra: Record<string, unknown> = {}) {
  return renderEmailTemplate(
    "apporteur-apres-echange",
    "fr",
    { contactName: "Camille Martin", demandeUrl: LIEN, ...extra },
    { destinataire: "camille@exemple.fr" },
  );
}

beforeAll(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
});

describe("Premier envoi", () => {
  it("objet, salutation, corps et libellé exact du bouton", async () => {
    const r = await rendu({ piecesJointes: TOUTES });
    expect(r.subject).toBe("Merci pour notre échange : tout pour la suite, à votre rythme");
    const t = texte(r.html);
    expect(t).toContain(
      "Bonjour Camille, Merci pour notre échange. J'ai pris plaisir à faire votre connaissance",
    );
    expect(t).toContain("vous ne vendez rien, vous recommandez");
    expect(t).toContain(LIBELLE_BOUTON);
    expect(r.html).toContain(LIEN);
    expect(t).toContain("Ce clic ne vous engage à rien");
    expect(COPY_APRES_ECHANGE.fr.cta).toBe(LIBELLE_BOUTON);
  });

  it("la phrase des pièces ne promet que les pièces réellement jointes", async () => {
    const toutes = texte((await rendu({ piecesJointes: TOUTES })).html);
    for (const l of [
      "Devenir apporteur d'affaires Axion-IA.com et comment ça se passe",
      "La fiche des commissions",
      "La fiche Loi IA",
      "Les challenges du mois en cours",
    ]) {
      expect(toutes).toContain(l);
    }
    const sans = texte(
      (await rendu({ piecesJointes: ["rejoindre-le-reseau", "fiche-commissions"] })).html,
    );
    expect(sans).toContain("La fiche des commissions");
    expect(sans).not.toContain("La fiche Loi IA");
    expect(sans).not.toContain("Les challenges du mois");
    const aucune = texte((await rendu()).html);
    expect(aucune).not.toContain("voici de quoi y voir clair");
    expect(aucune).not.toContain("La fiche des commissions");
  });

  it("le mot personnel s'ajoute en haut, tel que saisi", async () => {
    const t = texte((await rendu({ motPersonnel: "Ravi d'avoir échangé avec vous." })).html);
    expect(t).toContain("Ravi d'avoir échangé avec vous.");
    expect(t).toContain("Bonjour Camille, Ravi d'avoir échangé avec vous.");
    expect(t.indexOf("Ravi d'avoir")).toBeLessThan(t.indexOf("Merci pour notre échange."));
  });
});

describe("Rappels", () => {
  it("J+3 : objet et texte propres, jamais de liste de pièces", async () => {
    const r = await rendu({ rappel: 1, piecesJointes: TOUTES });
    expect(r.subject).toBe(
      "Rappel : votre contrat d'apporteur d'affaires, quand vous le souhaitez",
    );
    const t = texte(r.html);
    expect(t).toContain("Bonjour Camille, Je reviens vers vous après notre échange.");
    expect(t).toContain("je vous réponds personnellement");
    expect(t).toContain(LIBELLE_BOUTON);
    expect(t).not.toContain("La fiche des commissions");
  });

  it("J+5 : le dernier message", async () => {
    const r = await rendu({ rappel: 2 });
    expect(r.subject).toBe("Dernier rappel : votre contrat d'apporteur d'affaires Axion-IA.com");
    const t = texte(r.html);
    expect(t).toContain("C'est mon dernier message à ce sujet");
    expect(t).toContain("notre porte reste ouverte");
    expect(t).toContain(LIBELLE_BOUTON);
  });

  it("les trois variantes rendent des objets et des corps distincts", async () => {
    const [a, b, c] = [await rendu(), await rendu({ rappel: 1 }), await rendu({ rappel: 2 })];
    expect(new Set([a.subject, b.subject, c.subject]).size).toBe(3);
    expect(new Set([texte(a.html), texte(b.html), texte(c.html)]).size).toBe(3);
  });
});

describe("Garde-fous", () => {
  // Le pied de page légal (adresse de la société) n'est pas un texte du gabarit : on balaie les
  // TEXTES du gabarit eux-mêmes, et le rendu pour ce qui doit y figurer.
  const textesDuGabarit = (): string[] => {
    const c = COPY_APRES_ECHANGE.fr;
    return [
      ...Object.values(c.premier),
      ...Object.values(c.rappel1),
      ...Object.values(c.rappel2),
      c.cta,
    ];
  };

  it("jamais de bouton sans URL valide", async () => {
    for (const demandeUrl of [
      undefined,
      "",
      "pas-une-url",
      "http://axion-ia.com/x",
      "javascript:1",
    ]) {
      for (const rappel of [undefined, 1, 2]) {
        const r = await rendu({ demandeUrl, ...(rappel ? { rappel } : {}) });
        expect(texte(r.html), String(demandeUrl)).not.toContain(LIBELLE_BOUTON);
      }
    }
  });

  it("aucune formule de pression, jamais « Grenoble », aucun « ! », « Axion-IA.com » écrit", async () => {
    for (const phrase of textesDuGabarit()) {
      expect(formulesInterdites(phrase), phrase).toEqual([]);
      expect(phrase).not.toContain("Grenoble");
      expect(phrase).not.toContain("!");
      expect(phrase).not.toMatch(/Axion IA\b|Axion-IA(?!\.com)/);
    }
    for (const extra of [{ piecesJointes: TOUTES }, { rappel: 1 }, { rappel: 2 }]) {
      const r = await rendu(extra);
      expect(formulesInterdites(r.subject)).toEqual([]);
      expect(r.subject).not.toContain("!");
    }
    expect(texte((await rendu({ piecesJointes: TOUTES })).html)).toContain("Axion-IA.com");
  });

  it("vocabulaire anti-requalification", async () => {
    for (const extra of [{ piecesJointes: TOUTES }, { rappel: 1 }, { rappel: 2 }]) {
      const t = texte((await rendu(extra)).html).toLowerCase();
      for (const mot of [
        "entretien",
        "embauche",
        "recrutement",
        "objectifs",
        "horaires",
        "salaire",
        "mission",
      ]) {
        expect(t, mot).not.toMatch(new RegExp(`\\b${mot}\\b`));
      }
    }
  });
});
