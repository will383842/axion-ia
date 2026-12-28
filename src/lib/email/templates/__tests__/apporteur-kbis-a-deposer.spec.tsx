// « Votre Kbis, s'il vous plaît » (chantier Kbis, PR 1) : gabarit livré au worker AVANT tout
// émetteur. Bouton seulement (jamais d'URL ni de jeton dans le texte), aucun montant, aucune
// mention de pays, aucune pièce jointe, objet modifiable (`objetLibre`).

import { describe, expect, it } from "vitest";

import { estTexteModifiable, texteParDefaut } from "../apporteur-demarrage";
import { estGabaritConnu, renderEmailTemplate } from "../index";
import { horsOutlook } from "./hors-outlook";

const URL_DOSSIER = "https://axion-ia.com/apporteur/dossier/abc123/jeton-secret-xyz";
const NOM = "apporteur-kbis-a-deposer";

const PAYLOAD = {
  contactName: "Claire Martin",
  dossierUrl: URL_DOSSIER,
  gabaritRepli: "apporteur-dossier-a-completer",
  piecesARetransmettre: [
    "Justificatif d'immatriculation de moins de 3 mois (Kbis, RNE ou avis SIRENE)",
  ],
};

const rendre = (payload: Record<string, unknown> = PAYLOAD) =>
  renderEmailTemplate(NOM as never, "fr", payload);

const nbOccurrences = (s: string, sous: string) => s.split(sous).length - 1;

describe("apporteur-kbis-a-deposer : le gabarit existe côté worker", () => {
  it("est connu et modifiable", () => {
    expect(estGabaritConnu(NOM)).toBe(true);
    expect(estTexteModifiable(NOM)).toBe(true);
  });

  it("demande : objet par défaut, bonjour, bouton secret, signature", async () => {
    const r = await rendre();
    expect(r.subject).toBe("Votre dossier : un justificatif et on repart");
    expect(r.html).toMatch(/Bonjour Claire/);
    expect(r.html).toContain("Déposer mon justificatif");
    expect(r.html).toContain("jeton-secret-xyz"); // dans le href du bouton
    expect(r.html).toContain("Williams Jullin");
    expect(r.html).toContain("il nous manque simplement un justificatif");
  });

  it("relance : objet et texte de rappel", async () => {
    const r = await rendre({ ...PAYLOAD, relance: 1 });
    expect(r.subject).toBe("Petit rappel : votre justificatif");
    expect(r.html).toContain("Petit rappel amical");
  });
});

describe("l'URL (avec son jeton) ne vit que dans le href du bouton", () => {
  it("le texte brut n'affiche jamais l'URL ni le jeton (ctaSecret)", async () => {
    const r = await rendre();
    // Le texte brut porte l'adresse du bouton UNE fois (le bouton lui-même), jamais dans le corps.
    expect(nbOccurrences(r.text, "jeton-secret-xyz")).toBeLessThanOrEqual(1);
    expect(nbOccurrences(horsOutlook(r.html), "jeton-secret-xyz")).toBe(1);
    expect(r.html).not.toMatch(/>[^<]*https?:\/\/axion-ia\.com\/apporteur[^<]*</);
  });

  it("le texte par défaut ne contient aucune URL, seulement {lien} seul sur sa ligne", () => {
    for (const relance of [undefined, 1]) {
      const t = texteParDefaut(NOM, { ...PAYLOAD, ...(relance ? { relance } : {}) })!;
      expect(t).not.toMatch(/https?:|jeton/i);
      expect(t.split("\n\n")).toContain("{lien}");
      expect(t).not.toMatch(/Bonjour/); // le gabarit ajoute le bonjour
    }
  });

  it("sans lien de dossier : pas de bouton, et {lien} ne laisse aucune trace", async () => {
    const { dossierUrl: _omis, ...sans } = PAYLOAD;
    const r = await rendre(sans);
    expect(r.html).not.toContain("Déposer mon justificatif");
    expect(r.html).not.toContain("{lien}");
  });
});

describe("{lien} dans un texte modifié", () => {
  it("{lien} seul dans un paragraphe : le bouton est placé à cet endroit", async () => {
    const r = await rendre({
      ...PAYLOAD,
      texteLibre: "Avant le bouton.\n\n{lien}\n\nAprès le bouton.",
    });
    const iAvant = r.html.indexOf("Avant le bouton.");
    const iBouton = r.html.indexOf("jeton-secret-xyz");
    const iApres = r.html.indexOf("Après le bouton.");
    expect(iAvant).toBeGreaterThan(-1);
    expect(iAvant).toBeLessThan(iBouton);
    expect(iBouton).toBeLessThan(iApres);
    expect(r.html).not.toContain("{lien}");
    expect(nbOccurrences(horsOutlook(r.html), "jeton-secret-xyz")).toBe(1);
  });

  it("{lien} au milieu d'une phrase : « le bouton ci-dessous », jamais d'URL dans le texte", async () => {
    const r = await rendre({ ...PAYLOAD, texteLibre: "Cliquez sur {lien} pour déposer." });
    expect(r.html).toContain("Cliquez sur le bouton ci-dessous pour déposer.");
    expect(nbOccurrences(r.text, "jeton-secret-xyz")).toBeLessThanOrEqual(1);
    expect(nbOccurrences(horsOutlook(r.html), "jeton-secret-xyz")).toBe(1);
  });

  it("texte réécrit sans {lien} : le bouton reste, en fin de corps", async () => {
    const r = await rendre({ ...PAYLOAD, texteLibre: "Un mot de Williams." });
    expect(r.html).toContain("Un mot de Williams.");
    expect(r.html).toContain("jeton-secret-xyz");
  });

  it("{prenom} est rempli au rendu (filet), le texte reste échappé", async () => {
    const r = await rendre({ ...PAYLOAD, texteLibre: "Merci {prenom} <b>x</b>" });
    expect(r.html).toContain("Merci Claire");
    expect(r.html).not.toContain("<b>x</b>");
  });
});

describe("objet modifiable (objetLibre)", () => {
  it("l'objet libre remplace l'objet par défaut, {prenom} rempli", async () => {
    const r = await rendre({ ...PAYLOAD, objetLibre: "Claire, un Kbis et on repart ?" });
    expect(r.subject).toBe("Claire, un Kbis et on repart ?");
    const r2 = await rendre({ ...PAYLOAD, objetLibre: "{prenom}, votre Kbis" });
    expect(r2.subject).toBe("Claire, votre Kbis");
  });

  it("objet vide, ou fait d'un retour à la ligne : objet par défaut ; une seule ligne", async () => {
    const vide = await rendre({ ...PAYLOAD, objetLibre: "   " });
    expect(vide.subject).toBe("Votre dossier : un justificatif et on repart");
    const multi = await rendre({ ...PAYLOAD, objetLibre: "Ligne un\nLigne deux" });
    expect(multi.subject).toBe("Ligne un Ligne deux");
  });

  it("honoré pour un autre gabarit apporteur modifiable", async () => {
    const r = await renderEmailTemplate("apporteur-dossier-refuse", "fr", {
      contactName: "Claire Martin",
      objetLibre: "Merci pour votre intérêt, Claire",
    });
    expect(r.subject).toBe("Merci pour votre intérêt, Claire");
  });

  it("ignoré pour un gabarit non modifiable", async () => {
    const r = await renderEmailTemplate("apporteur-compte-a-confirmer" as never, "fr", {
      contactName: "Claire Martin",
      objetLibre: "Objet piraté",
    }).catch(() => null);
    if (r) expect(r.subject).not.toBe("Objet piraté");
    const lien = await renderEmailTemplate("apporteur-lien-espace" as never, "fr", {
      contactName: "Claire Martin",
      lien: "https://axion-ia.com/apporteur/espace/x/y",
      objetLibre: "Objet piraté",
    });
    expect(lien.subject).not.toBe("Objet piraté");
  });
});

describe("garde-fous du texte", () => {
  const cas = [
    ["demande", PAYLOAD],
    ["relance", { ...PAYLOAD, relance: 1 }],
  ] as const;

  it.each(cas)("%s : aucun montant, aucun pays, aucune pièce jointe", async (_n, payload) => {
    const r = await rendre(payload as Record<string, unknown>);
    const defaut = texteParDefaut(NOM, payload as Record<string, unknown>)!;
    const corps = r.html.split('data-bloc="debut-corps"')[1]!.split('data-bloc="fin-corps"')[0]!;
    for (const s of [corps, r.subject, defaut]) {
      expect(s).not.toMatch(/\d[\d\s]*\s?€|€|euros?\b/i);
      expect(s).not.toMatch(/OÜ|Estonie|Estonia/i);
      expect(s).not.toMatch(/gratuit/i);
      expect(s).not.toMatch(/\bOU\b/);
      expect((s.match(/moins de 3 mois/g) ?? []).length).toBeLessThanOrEqual(1);
      expect(s).not.toMatch(/Grenoble|g[ée]n[ée]r[ée] par (l')?IA/i);
    }
    expect(r).not.toHaveProperty("attachments");
  });

  it("le texte par défaut est rendu (hors {lien})", async () => {
    const r = await rendre();
    const defaut = texteParDefaut(NOM, PAYLOAD)!;
    const premier = defaut.split("\n\n")[1]!;
    const echappe = premier.replace(/&/g, "&amp;").replace(/'/g, "&#x27;");
    expect(r.html.includes(premier) || r.html.includes(echappe)).toBe(true);
  });
});
