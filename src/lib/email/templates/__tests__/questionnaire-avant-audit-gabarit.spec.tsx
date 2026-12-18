/**
 * L'invitation au questionnaire avant audit, MISE EN FORME (2026-12-18) : titre = objet personnalisé
 * (sinon « Préparons votre audit ensemble »), titres en majuscules, listes à coche, bloc des apports de
 * la Journée IA, encadré du prix CALCULÉ, phrase de remboursement mot pour mot, liste des pièces
 * jointes, texte toujours échappé, couleurs de la charte, ordre des blocs.
 */

import { describe, expect, it } from "vitest";

import { BRAS_DROIT_IA } from "@/content/bras-droit-ia";
import { REGLE_REMBOURSEMENT } from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatAmount } from "@/content/pricing";

import { renderEmailTemplate } from "../index";
import { structurerCorps } from "../../questionnaire-avant-audit-texte";

const LIEN =
  "https://axion-ia.com/questionnaire/preaudit/q1/Jt0kEnSecretDuQuestionnaire_0123456789abcdef?ref=AB12";
const BASE = { prenom: "Claire", lien: LIEN };
const rendre = (extra: Record<string, unknown> = {}) =>
  renderEmailTemplate(
    "questionnaire-avant-audit",
    "fr",
    { ...BASE, ...extra },
    { destinataire: "c@exemple.fr" },
  );
const apostrophes = (s: string): string => s.replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&");

describe("titre", () => {
  it("par défaut : « Préparons votre audit ensemble »", async () => {
    const { html } = await rendre();
    expect(html).toContain("Préparons votre audit ensemble");
  });

  it("l'objet personnalisé devient le titre affiché", async () => {
    const { html, subject } = await rendre({ objetPerso: "Votre audit du 12 janvier" });
    expect(subject).toBe("Votre audit du 12 janvier");
    expect(html).toContain("Votre audit du 12 janvier");
    expect(html).not.toContain("Préparons votre audit ensemble");
  });
});

describe("mise en forme du corps", () => {
  it("structurerCorps : titres en majuscules, listes à coche ou tiret, paragraphes", () => {
    expect(
      structurerCorps(
        [
          "CE QUE NOUS FERONS",
          "✓ Votre audit",
          "- Votre rapport",
          "",
          "Une phrase.",
          "Suite.",
        ].join("\n"),
      ),
    ).toEqual([
      { type: "titre", texte: "CE QUE NOUS FERONS" },
      { type: "liste", items: ["Votre audit", "Votre rapport"] },
      { type: "paragraphe", texte: "Une phrase.\nSuite." },
    ]);
    // Trop court ou mêlé de minuscules : pas un titre.
    expect(structurerCorps("OK")).toEqual([{ type: "paragraphe", texte: "OK" }]);
    expect(structurerCorps("Titre Mixte")).toEqual([{ type: "paragraphe", texte: "Titre Mixte" }]);
    expect(structurerCorps("")).toEqual([]);
  });

  it("rendu : titre terracotta, liste en tableau à 2 colonnes avec coche terracotta", async () => {
    const { html } = await rendre({ corpsPerso: "MON TITRE\n\n✓ Premier point\n- Second point" });
    expect(html).toContain("MON TITRE");
    expect(html).toContain("Premier point");
    expect(html).toContain("Second point");
    // Une ligne de tableau : coche | texte.
    expect(html).toMatch(/<td[^>]*>✓<\/td><td[^>]*>Premier point<\/td>/);
    expect(html).toMatch(/<td[^>]*>✓<\/td><td[^>]*>Second point<\/td>/);
    expect(html).toContain("#b23f16");
  });

  it("le texte saisi est toujours échappé", async () => {
    const { html } = await rendre({
      corpsPerso: "<script>alert(1)</script>\n\n✓ <img src=x onerror=alert(2)>",
      messagePerso: "<b>gras</b>",
      fichesJointes: [{ titre: "<i>fiche</i>", taille: 1000 }],
    });
    expect(html).not.toContain("<script>alert(1)");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<b>gras</b>");
    expect(html).not.toContain("<i>fiche</i>");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("apports, prix, remboursement", () => {
  it("bloc « Ce que la Journée IA vous apporte » : déroulé et bénéfices du Bras droit IA", async () => {
    const { html } = await rendre();
    const t = apostrophes(html).replace(/&nbsp;|\u00a0|\u202f/g, " ");
    expect(t).toContain("CE QUE LA JOURNÉE IA VOUS APPORTE");
    for (const b of BRAS_DROIT_IA.benefices) expect(t).toContain(b);
  });

  it("encadré du prix : montant calculé depuis pricing.ts, jamais écrit en dur", async () => {
    const { html } = await rendre();
    const prix = formatAmount(JOURNEE_IA_TIER.priceFlat ?? 0, "fr", { compact: true });
    expect(prix).toMatch(/\d/);
    expect(html.replace(/&nbsp;|\u00a0|\u202f/g, " ")).toContain(
      `La Journée IA : ${prix.replace(/[\u00a0\u202f]/g, " ")} HT`,
    );
  });

  it("la phrase de remboursement figure mot pour mot", async () => {
    const { html } = await rendre();
    expect(apostrophes(html)).toContain(apostrophes(REGLE_REMBOURSEMENT.phrase));
  });
});

describe("pièces jointes", () => {
  it("listées avec leur taille, dans l'ordre fourni", async () => {
    const { html } = await rendre({
      fichesJointes: [
        { titre: "L'audit IA", taille: 412 * 1024 },
        { titre: "La Journée IA : l'affiche", taille: 1_572_864 },
      ],
    });
    const t = apostrophes(html).replace(/&nbsp;|\u00a0/g, " ");
    expect(t).toContain("EN PIÈCES JOINTES");
    expect(t).toContain("L'audit IA (PDF, 412 Ko)");
    expect(t).toContain("La Journée IA : l'affiche (PDF, 1,5 Mo)");
    expect(t.indexOf("L'audit IA (PDF")).toBeLessThan(t.indexOf("l'affiche (PDF"));
  });

  it("sans fiche : pas de liste de pièces jointes ; charge forgée ignorée", async () => {
    expect((await rendre()).html).not.toContain("EN PIÈCES JOINTES");
    expect((await rendre({ fichesJointes: "n'importe quoi" })).html).not.toContain(
      "EN PIÈCES JOINTES",
    );
    expect((await rendre({ fichesJointes: [null, 3, {}, { titre: 5 }] })).html).not.toContain(
      "EN PIÈCES JOINTES",
    );
  });
});

describe("ordre et interdits", () => {
  it("Bonjour → message → corps → apports → prix → pièces → bouton → signature", async () => {
    const { html } = await rendre({
      messagePerso: "MOTPERSO",
      corpsPerso: "MOTCORPS",
      fichesJointes: [{ titre: "MAFICHE", taille: 1000 }],
    });
    const t = apostrophes(html).replace(/&nbsp;|\u00a0|\u202f/g, " ");
    const ordre = [
      "Bonjour Claire",
      "MOTPERSO",
      "MOTCORPS",
      "CE QUE LA JOURNÉE IA VOUS APPORTE",
      "La Journée IA :",
      "EN PIÈCES JOINTES",
      "MAFICHE",
      "Ouvrir mon questionnaire",
      "Williams Jullin",
    ].map((x) => t.indexOf(x));
    expect(ordre.every((i) => i >= 0)).toBe(true);
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
  });

  it("jamais #c24a1b, « Grenoble » ni « Aucun gain garanti »", async () => {
    const { html } = await rendre({ fichesJointes: [{ titre: "Fiche", taille: 1000 }] });
    expect(html.toLowerCase()).not.toContain("#c24a1b");
    // Le pied légal (adresse de la société) existe déjà : seul le CORPS écrit par ce gabarit compte.
    const corps = html.slice(
      html.indexOf('data-bloc="debut-corps"'),
      html.indexOf('data-bloc="pied"'),
    );
    expect(corps.length).toBeGreaterThan(500);
    expect(corps).not.toMatch(/Grenoble/i);
    expect(corps).not.toMatch(/Aucun gain garanti/i);
  });

  it("aucun lien ajouté : seul le bouton du questionnaire (plus le pied légal) porte un lien", async () => {
    const avec = (await rendre({ fichesJointes: [{ titre: "Fiche", taille: 1000 }] })).html;
    const sans = (
      await renderEmailTemplate(
        "questionnaire-avant-audit-confirmation",
        "fr",
        {},
        { destinataire: "c@exemple.fr" },
      )
    ).html;
    expect(sans).toBeDefined();
    const liens = (h: string) => (h.match(/<a\s/g) ?? []).length;
    expect(liens(avec)).toBe(liens((await rendre()).html));
  });
});

describe("bloc « Vos devis »", () => {
  const LIEN_DEVIS = "https://axion-ia.com/fr/portail/signer/jeton-secret-0123456789";

  it("numéro, montant TTC et bouton « Voir et signer en ligne » vers le lien", async () => {
    const { html } = await rendre({
      devisASigner: [{ numero: "DEV-2026-001", montantTtcCents: 120000, lien: LIEN_DEVIS }],
    });
    expect(html).toContain("VOS DEVIS");
    expect(html).toContain("DEV-2026-001");
    expect(html).toContain("Voir et signer en ligne");
    expect(html).toContain(LIEN_DEVIS);
    expect(html).toMatch(/1\s?200,00\s?€\s?TTC/);
  });

  it("l'aperçu porte un lien factice « #apercu »", async () => {
    const { html } = await rendre({
      devisASigner: [{ numero: "DEV-1", montantTtcCents: 100, lien: "#apercu" }],
    });
    expect(html).toContain('href="#apercu"');
  });

  it("une charge forgée est ignorée (lien javascript:, pas de numéro)", async () => {
    const { html } = await rendre({
      devisASigner: [
        { numero: "X", montantTtcCents: 1, lien: "javascript:alert(1)" },
        { numero: "", montantTtcCents: 1, lien: LIEN_DEVIS },
      ],
    });
    expect(html).not.toContain("VOS DEVIS");
    expect(html).not.toContain("javascript:");
  });

  it("sans devis : aucun bloc", async () => {
    const { html } = await rendre();
    expect(html).not.toContain("VOS DEVIS");
  });
});
