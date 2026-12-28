/**
 * Famille « facturation » en 2027 (lot E4) : récapitulatif « tel qu'au document », note de sécurité, lien
 * d'opposition hors famille A, aucun réseau, aucun NaN ni « undefined ». Rendu forcé par l'aperçu : ne dépend pas de l'interrupteur.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../../templates";
import { corpsParagraphes } from "../../templates/__tests__/regles-chassis";
import { EMAILS_2027 } from "../interrupteur";
import { famille2027 } from "../familles";
import { NOTE_SECURITE_FACTURATION, recapFacturation } from "../familles/facturation-recap";
import { adressesDuHtml } from "./regles-delivrabilite";

const NOMS = EMAIL_TEMPLATE_NAMES.filter((n) => famille2027(n) === "facturation");
const rendus = new Map<string, { subject: string; html: string; text: string }>();

beforeAll(async () => {
  for (const nom of NOMS) {
    const r = await renderEmailTemplate(
      nom,
      "fr",
      { ...PAYLOAD_EXEMPLE },
      { destinataire: "camille.dupont@exemple.invalid", apercu2027: true },
    );
    rendus.set(nom, { subject: r.subject, html: r.html, text: r.text });
  }
}, 120_000);

const decoder = (s: string): string =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;|\u00a0|\u202f/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

describe("facturation : la famille est en service", () => {
  it("l'interrupteur est à « v2027 »", () => {
    expect(EMAILS_2027.facturation).toBe("v2027");
  });
});

describe("facturation : chaque message rendu en 2027", () => {
  it("la famille compte bien ses noms de la table, plus les noms classés par motif", () => {
    for (const n of [
      "facture-envoi",
      "devis-envoi",
      "devis-commande-confirmation",
      "devis-code-signature",
      "relance-devis-client",
      "convention-envoi",
      "piece-exemplaire-signe",
      "autofacture-transmission",
      "qualiopi-relance-impayee",
    ]) {
      expect(NOMS, n).toContain(n);
    }
  });

  it("aucun réseau ; lien d'opposition et estampille selon la famille d'envoi (jamais en A)", () => {
    for (const nom of NOMS) {
      const { html } = rendus.get(nom) ?? { html: "" };
      expect(html, nom).toContain('data-famille-2027="facturation"');
      const familleA = html.includes('data-famille="A"');
      expect(html, nom).toContain(`data-desabonnement="${familleA ? "non" : "oui"}"`);
      expect(html.includes("/api/unsubscribe"), nom).toBe(!familleA);
      expect(html, nom).not.toMatch(/linkedin\.com|facebook\.com|twitter\.com|x\.com/i);
    }
  });

  it("la note de sécurité figure dans le HTML et dans le texte brut", () => {
    for (const nom of NOMS) {
      const r = rendus.get(nom);
      expect(r, nom).toBeDefined();
      expect(decoder(r?.html ?? ""), nom).toContain(NOTE_SECURITE_FACTURATION.fr);
      expect(decoder(r?.text ?? ""), nom).toContain("coordonnées bancaires par e-mail");
      expect(r?.html, nom).toContain('data-bloc="note-securite"');
    }
  });

  it("aucun NaN, undefined, null ni [object] dans l'objet, le HTML ou le texte", () => {
    for (const nom of NOMS) {
      const r = rendus.get(nom);
      for (const s of [r?.subject ?? "", decoder(r?.html ?? ""), r?.text ?? ""]) {
        expect(s, nom).not.toMatch(/\bNaN\b|\bundefined\b|\[object|\bnull\b/);
      }
    }
  });

  it("budget de liens de la maquette : 2 adresses distinctes au plus, plus le lien d'opposition hors famille A", () => {
    for (const nom of NOMS) {
      const html = rendus.get(nom)?.html ?? "";
      const n = new Set(adressesDuHtml(html)).size;
      expect(n, `${nom} : ${n} liens`).toBeLessThanOrEqual(
        html.includes('data-famille="A"') ? 2 : 3,
      );
    }
  });

  it("le récapitulatif reprend les valeurs de la charge, mot pour mot", () => {
    const html = decoder(rendus.get("facture-envoi")?.html ?? "");
    const payload = PAYLOAD_EXEMPLE as Record<string, unknown>;
    expect(html).toContain("Numéro");
    for (const cle of ["numero", "montantLabel"]) {
      const v = payload[cle];
      if (typeof v === "string" && v !== "") expect(html).toContain(v);
    }
    // Les paragraphes du corps du gabarit ne sont pas touchés par le récapitulatif.
    expect(corpsParagraphes(rendus.get("facture-envoi")?.html ?? "").length).toBeGreaterThan(0);
  });
});

describe("recapFacturation : valeurs telles qu'au document", () => {
  it("facture : numéro, montant et échéance sont repris caractère pour caractère", () => {
    const r = recapFacturation(
      "facture-envoi",
      {
        numero: "AXI-FACT-2026-042",
        montantLabel: "2 940,00 € TTC",
        dateEcheanceLabel: "11/08/2026",
      },
      "fr",
    );
    expect(r?.titre).toBe("Votre facture");
    expect(r?.lignes).toEqual([
      { cle: "Numéro", valeur: "AXI-FACT-2026-042" },
      { cle: "Montant", valeur: "2 940,00 € TTC" },
      { cle: "Échéance", valeur: "11/08/2026" },
    ]);
  });

  it("avoir : titre « avoir », aucune échéance", () => {
    const r = recapFacturation(
      "facture-envoi",
      {
        estAvoir: true,
        numero: "AXI-AV-1",
        montantLabel: "120,50 € TTC",
        dateEcheanceLabel: "11/08/2026",
      },
      "fr",
    );
    expect(r?.titre).toBe("Votre avoir");
    expect(r?.lignes.map((l) => l.cle)).toEqual(["Numéro", "Montant"]);
  });

  it("relance : reste dû tel qu'envoyé (jamais recalculé), solde nommé comme tel", () => {
    const base = {
      numeroFacture: "AXI-FACT-9",
      montantDu: "1 234,56 €",
      dateEcheance: "01/10/2026",
      joursRetard: 12,
    };
    expect(recapFacturation("qualiopi-relance-impayee", base, "fr")?.lignes).toEqual([
      { cle: "Numéro", valeur: "AXI-FACT-9" },
      { cle: "Reste dû", valeur: "1 234,56 €" },
      { cle: "Échéance", valeur: "01/10/2026" },
    ]);
    const solde = recapFacturation(
      "qualiopi-relance-impayee",
      { ...base, soldePartiel: true },
      "fr",
    );
    expect(solde?.lignes[1]).toEqual({ cle: "Solde restant dû", valeur: "1 234,56 €" });
  });

  it("commande : HT, TVA et TTC repris tels que posés par l'émetteur", () => {
    const r = recapFacturation(
      "devis-commande-confirmation",
      {
        numero: "AXI-DEV-1",
        montantHtLabel: "2 450,00 €",
        montantTvaLabel: "490,00 €",
        montantTtcLabel: "2 940,00 €",
      },
      "fr",
    );
    expect(r?.lignes.map((l) => l.valeur)).toEqual([
      "AXI-DEV-1",
      "2 450,00 €",
      "490,00 €",
      "2 940,00 €",
    ]);
  });

  it("pièce signée : numéro du devis s'il existe, sinon celui de la pièce", () => {
    const sans = recapFacturation(
      "piece-exemplaire-signe",
      { numero: "AXI-DOC-1", libellePiece: "la convention" },
      "fr",
    );
    expect(sans?.lignes[0]).toEqual({ cle: "Numéro", valeur: "AXI-DOC-1" });
    const avec = recapFacturation(
      "piece-exemplaire-signe",
      { numero: "AXI-DOC-1", numeroDevis: "AXI-DEV-7", libellePiece: "le devis" },
      "fr",
    );
    expect(avec?.lignes[0]).toEqual({ cle: "Numéro", valeur: "AXI-DEV-7" });
  });

  it("jamais de NaN, undefined, nombre brut ni chaîne vide : la ligne est omise", () => {
    const r = recapFacturation(
      "facture-envoi",
      { numero: "AXI-1", montantLabel: "NaN €", dateEcheanceLabel: undefined },
      "fr",
    );
    expect(r?.lignes).toEqual([{ cle: "Numéro", valeur: "AXI-1" }]);
    expect(
      recapFacturation(
        "facture-envoi",
        { numero: "", montantLabel: 1450, dateEcheanceLabel: "  " },
        "fr",
      ),
    ).toBeNull();
    expect(
      recapFacturation(
        "qualiopi-relance-impayee",
        { numeroFacture: "X", montantDu: "undefined €" },
        "fr",
      )?.lignes,
    ).toEqual([{ cle: "Numéro", valeur: "X" }]);
  });

  it("le code de signature et les noms inconnus n'ont aucun récapitulatif", () => {
    expect(recapFacturation("devis-code-signature", { code: "123456" }, "fr")).toBeNull();
    expect(recapFacturation("nom-inconnu", { numero: "1" }, "fr")).toBeNull();
  });

  it("la version anglaise reprend les mêmes valeurs", () => {
    const r = recapFacturation(
      "facture-envoi",
      { numero: "AXI-1", montantLabel: "2 940,00 € TTC" },
      "en",
    );
    expect(r?.titre).toBe("Your invoice");
    expect(r?.lignes.map((l) => l.valeur)).toEqual(["AXI-1", "2 940,00 € TTC"]);
  });

  it("pièce signée : ni note interne entre parenthèses, ni libellé par défaut, ni libellé français en anglais", () => {
    const ligne = (libellePiece: string, locale: "fr" | "en" = "fr") =>
      recapFacturation(
        "piece-exemplaire-signe",
        { numero: "AXI-DOC-1", libellePiece },
        locale,
      )?.lignes.map((l) => l.valeur);
    expect(ligne("procuration spéciale (note interne)")).toEqual([
      "AXI-DOC-1",
      "procuration spéciale",
    ]);
    expect(ligne("la pièce")).toEqual(["AXI-DOC-1"]);
    expect(ligne("convention de formation", "en")).toEqual(["AXI-DOC-1"]);
  });
});
