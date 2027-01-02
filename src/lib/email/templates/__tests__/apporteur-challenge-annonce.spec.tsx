// @vitest-environment node
// L'e-mail d'annonce d'un challenge : texte du plan § 5 (« challenge » depuis le lot 7), mot pour mot ; information
// seule, jamais d'objectif, de classement, de compte à rebours ni de relance. Données FICTIVES.
import { beforeAll, describe, expect, it } from "vitest";

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-regles";
import { renderEmailTemplate } from "@/lib/email/templates";

const ESPACE =
  "https://axion-ia.com/apporteur/dossier/6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b/QzAb12cd34ef56gh78ij90kl12mn34op56qr78st9";

const phrases = phrasesDeLEncart({
  produit: "journee-ia",
  seuil: 10,
  primeHtCents: 200_000,
  debutLe: "2027-01-01",
  finLe: "2027-01-31",
  paiementJusquAu: "2027-03-31",
});

const CHARGE = {
  prenom: "Claire",
  titre: "Prime exceptionnelle de janvier 2027",
  regle: phrases.principale,
  rassurance: phrases.rassurance,
  lienEspace: ESPACE,
  gabaritRepli: "apporteur-lien-espace",
  lien: ESPACE,
  origine: "console",
};

beforeAll(() => {
  process.env["AUTH_SECRET"] ??= "secret-de-test-suffisamment-long-0123456789";
});

const rendre = (payload: Record<string, unknown>) =>
  renderEmailTemplate("apporteur-challenge-annonce", "fr", payload);

describe("apporteur-challenge-annonce : le texte du plan, mot pour mot", () => {
  it("objet, titre, salutation, phrases fixes et règle reçue", async () => {
    const { subject, text, html } = await rendre(CHARGE);
    expect(subject).toBe("Annonce d'un challenge");
    expect(subject.length).toBeLessThanOrEqual(45);
    expect(html).toContain("Prime exceptionnelle de janvier 2027");
    expect(text).toContain("Bonjour Claire,");
    expect(text).toContain(
      "Axion-IA.com annonce un challenge : Prime exceptionnelle de janvier 2027.",
    );
    expect(text).toContain(CHARGE.regle);
    expect(text).toContain(
      "Rien n'est attendu de vous : ne pas l'obtenir ne change rien à votre contrat ni à vos commissions. Aucune inscription n'est demandée.",
    );
    expect(text).toContain(
      "Le règlement complet est dans votre espace, à l'onglet « Challenge ». Seul le règlement fait foi.",
    );
    expect(text).toContain(
      "Ce message est le seul que vous recevrez au sujet de ce challenge. Il n'y aura ni rappel ni relance.",
    );
    expect(text).toContain("Lire le règlement dans mon espace");
    expect(text).toContain("Axion-IA.com");
    expect(text).not.toMatch(/Axion IA/);
  });
  it("le bouton vise l'onglet Challenge de l'espace ; sans lienEspace, pas de bouton", async () => {
    const avec = await rendre(CHARGE);
    expect(avec.html).toContain(`${ESPACE}/challenge`);
    const { lienEspace: _l, ...sans } = CHARGE;
    const r = await rendre(sans);
    expect(r.html).not.toContain('/challenge"');
    expect(r.text).not.toContain("Lire le règlement dans mon espace");
  });
});

describe("apporteur-challenge-annonce : accroche, date de la personne et réservation", () => {
  const PLUS = {
    accroche: "Un mot d'accroche inventé.",
    periode: "Il s'ouvre pour vous le 21 juin 2031.",
    reserve: "Il est réservé aux apporteurs qui ont fini Premiers pas.",
  };
  it("les trois champs sont écrits, l'accroche avant la salutation", async () => {
    const { text } = await rendre({ ...CHARGE, ...PLUS });
    for (const t of Object.values(PLUS)) expect(text).toContain(t);
    expect(text.indexOf(PLUS.accroche)).toBeLessThan(text.indexOf("Bonjour Claire,"));
  });
  it("absents : rien de plus", async () => {
    const { text } = await rendre(CHARGE);
    expect(text).not.toMatch(/Il s'ouvre pour vous|Il est réservé/);
  });
  it("accroche refusée par le filtre : version sans règle ni accroche", async () => {
    const { text } = await rendre({ ...CHARGE, ...PLUS, accroche: "Dernière chance !" });
    expect(text).not.toMatch(/Dernière chance/);
    expect(text).toContain("Le règlement est dans votre espace.");
  });
});

describe("apporteur-challenge-annonce : information, jamais pression", () => {
  it("aucune formule interdite, aucun objectif, classement, dernier, %, « N sur M », point d'exclamation", async () => {
    const { text } = await rendre(CHARGE);
    // Le pied commun du châssis donne l'adresse de la société (« Grenoble ») : on le retire AVANT de contrôler,
    // et « Grenoble » dans le corps doit faire échouer le test.
    const pied = text.indexOf("AXION IA SAS ·");
    expect(pied).toBeGreaterThan(0);
    const sansPied = text.slice(0, pied);
    expect(sansPied).not.toContain("Grenoble");
    expect(formulesInterdites(sansPied)).toEqual([]);
    expect(text).not.toMatch(/objectif|classement|dernier|%|\d+ sur \d+|!/i);
  });
  it("titre ou règle refusé par le filtre : version sans règle (salut, phrase de renvoi, bouton)", async () => {
    for (const mauvais of [
      { titre: "Dernière chance de janvier" },
      { regle: "Il vous reste dix jours pour y arriver." },
    ]) {
      const { text } = await rendre({ ...CHARGE, ...mauvais });
      expect(text).toContain("Bonjour Claire,");
      expect(text).toContain("Le règlement est dans votre espace.");
      expect(text).toContain("Lire le règlement dans mon espace");
      expect(text).not.toMatch(/Dernière chance|Il vous reste/);
    }
  });
  it("la rassurance de la charge passe aussi par le filtre", async () => {
    const { text } = await rendre({ ...CHARGE, rassurance: "Dépêchez-vous : dernière chance !" });
    expect(text).not.toMatch(/Dépêchez|dernière chance/i);
    expect(text).toContain("Le règlement est dans votre espace.");
  });
  it("objetLibre et texteLibre de la charge sont ignorés", async () => {
    const { subject, text } = await rendre({
      ...CHARGE,
      objetLibre: "OBJET PIRATE",
      texteLibre: "TEXTE PIRATE",
    });
    expect(subject).toBe("Annonce d'un challenge");
    expect(text).not.toContain("PIRATE");
  });
});

describe("apporteur-challenge-annonce : charge pauvre", () => {
  it("charge vide : ni « undefined », ni « Bonjour , », aucune exception", async () => {
    const { html, text } = await rendre({});
    expect(html + text).not.toMatch(/undefined|null|\[object/);
    expect(text).not.toMatch(/Bonjour ,/);
    expect(text).toContain("Bonjour,");
  });
  it("salutation par le module commun : prénom seul, jamais « Bonjour <nom complet> »", async () => {
    const { text } = await rendre({ ...CHARGE, prenom: "Claire Martin" });
    expect(text).toContain("Bonjour Claire,");
    expect(text).not.toContain("Claire Martin");
  });
});

describe("repli : « apporteur-lien-espace » rend la charge de l'annonce sans champ vide", () => {
  it("le gabarit de repli sans mention de la prime", async () => {
    const { subject, html, text } = await renderEmailTemplate(
      "apporteur-lien-espace",
      "fr",
      CHARGE,
    );
    expect(CHARGE.gabaritRepli).toBe("apporteur-lien-espace");
    expect(subject).toBe("Le lien de votre espace d'apporteur");
    expect(html + text).not.toMatch(/undefined|null|Bonjour ,/);
    expect(text).not.toMatch(/prime/i);
  });
});
