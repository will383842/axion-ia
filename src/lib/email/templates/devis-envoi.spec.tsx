import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect, vi } from "vitest";

// En test, SITE_URL retombe sur http://localhost:3000 (le lien de signature exige https).
vi.mock("@/lib/site-url", () => ({ SITE_URL: "https://axion-ia.com" }));

import { renderEmailTemplate } from "./index";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { horsOutlook } from "./__tests__/hors-outlook";

const JETON = "JETONabc123.SIGNATUREdef456";
const LIEN = `https://axion-ia.com/fr/portail/signer/${JETON}`;

const BASE = {
  clientNom: "Acme",
  numero: "AXI-DEV-2026-014",
  signatureUrl: LIEN,
};

describe("devis-envoi : le lien de signature n'est jamais imprimé en clair", () => {
  it("lien valide → bouton présent, jeton une seule fois (le href), aperçu sans lien", async () => {
    const r = await renderEmailTemplate("devis-envoi", "fr", BASE);
    expect(r.html).toContain("Signer le devis en ligne");
    expect(horsOutlook(r.html).split(JETON).length - 1).toBe(1);
    expect(r.html).toMatch(new RegExp(`<a[^>]*href="${LIEN}"`));
    expect(r.html).toContain("Pour signer, ouvrez");
  });

  const REFUSES: Array<[string, string]> = [
    ["domaine étranger", `https://evil.tld/fr/portail/signer/${JETON}`],
    ["domaine trompeur", `https://axion-ia.com.evil.tld/fr/portail/signer/${JETON}`],
    ["identifiant", `https://user:pw@axion-ia.com/fr/portail/signer/${JETON}`],
    ["?y", `${LIEN}?y=1`],
    ["#y", `${LIEN}#y`],
    ["chemin préfixé", `https://axion-ia.com/x/portail/signer/${JETON}`],
  ];
  it.each(REFUSES)("lien refusé (%s) → ni bouton ni lien ni phrase « signer »", async (_n, url) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const r = await renderEmailTemplate("devis-envoi", "fr", { ...BASE, signatureUrl: url });
      expect(r.html).not.toContain("Signer le devis en ligne");
      expect(r.html).not.toContain(JETON);
      expect(r.text).not.toContain(JETON);
      expect(r.html).not.toContain("portail/signer");
      expect(r.html).not.toContain("Pour signer, ouvrez");
      expect(warn).toHaveBeenCalled();
      expect(String(warn.mock.calls.flat().join(" "))).not.toContain(JETON);
    } finally {
      warn.mockRestore();
    }
  });

  it("l'exemple d'aperçu rend toujours le bouton", async () => {
    const r = await renderEmailTemplate("devis-envoi", "fr", PAYLOAD_EXEMPLE);
    expect(r.html).toContain("Signer le devis en ligne");
  });
});

describe("devis-envoi : le texte de signature dit le vrai parcours (CGV 6.2)", () => {
  it("ne promet plus « en un clic » et décrit CGV puis signature puis contresignature", async () => {
    const r = await renderEmailTemplate("devis-envoi", "fr", BASE);
    expect(r.text).not.toMatch(/en un clic/i);
    expect(r.text).toContain("cochez l'acceptation des conditions générales de vente, puis signez");
    expect(r.text).toContain("Le contrat est formé lorsque Axion-IA.com a contresigné");
    expect(r.text).not.toContain("choisissez votre formule");
  });
  it("devis à formules : mentionne le choix de la formule", async () => {
    const r = await renderEmailTemplate("devis-envoi", "fr", { ...BASE, nbFormules: 2 });
    expect(r.text).toContain("choisissez votre formule");
  });
  it("sans lien de signature : pas de paragraphe de signature", async () => {
    const r = await renderEmailTemplate("devis-envoi", "fr", { clientNom: "A", numero: "N" });
    expect(r.text).not.toContain("conditions générales de vente");
  });
  it("aucun mot interdit dans le gabarit ni dans son rendu", async () => {
    const source = readFileSync(join(__dirname, "devis-envoi.tsx"), "utf8");
    expect(source).not.toMatch(/grenoble|aucun gain garanti|en un clic|one click/i);
    for (const locale of ["fr", "en"] as const) {
      const r = await renderEmailTemplate("devis-envoi", locale, BASE);
      expect(r.text).not.toMatch(/aucun gain garanti|en un clic|one click/i);
    }
  });
});

describe("devis-envoi : clé facultative `salutation`", () => {
  const rendre = async (locale: "fr" | "en", extra: Record<string, unknown>) =>
    (await renderEmailTemplate("devis-envoi", locale, { numero: "N1", ...extra })).text;

  it("civilité + nom → « Bonjour Monsieur Dupont, », jamais le nom complet", async () => {
    const t = await rendre("fr", {
      clientNom: "Michel Dupont",
      salutation: { civilite: "monsieur", prenom: "Michel", nomFamille: "Dupont" },
    });
    expect(t).toContain("Bonjour Monsieur Dupont,");
    expect(t).not.toContain("Michel Dupont");
  });
  it("prénom seul → « Bonjour Michel, »", async () => {
    const t = await rendre("fr", { clientNom: "Michel Dupont", salutation: { prenom: "Michel" } });
    expect(t).toContain("Bonjour Michel,");
    expect(t).not.toContain("Michel Dupont");
  });
  it("clé vide → « Bonjour, » même si clientNom est rempli", async () => {
    const t = await rendre("fr", { clientNom: "Michel Dupont", salutation: {} });
    expect(t).toContain("Bonjour,");
    expect(t).not.toContain("Michel");
  });
  it("civilité sans nom → prénom, ou « Bonjour, » sans prénom", async () => {
    expect(await rendre("fr", { salutation: { civilite: "madame", prenom: "Camille" } })).toContain(
      "Bonjour Camille,",
    );
    const t = await rendre("fr", { salutation: { civilite: "madame" } });
    expect(t).toContain("Bonjour,");
    expect(t).not.toContain("Madame");
  });
  it("ancien payload : sans clé, rendu identique (clientNom vide puis rempli)", async () => {
    expect(await rendre("fr", { clientNom: "" })).toContain("Bonjour,");
    expect(await rendre("fr", {})).toContain("Bonjour,");
    expect(await rendre("fr", { clientNom: "Acme SAS" })).toContain("Bonjour Acme SAS,");
    expect(await rendre("en", { clientNom: "Acme" })).toContain("Hello Acme,");
  });
  it("version anglaise", async () => {
    expect(
      await rendre("en", { salutation: { civilite: "monsieur", nomFamille: "Dupont" } }),
    ).toContain("Hello Mr Dupont,");
    expect(await rendre("en", { salutation: { prenom: "Michel" } })).toContain("Hello Michel,");
    expect(await rendre("en", { salutation: {} })).toContain("Hello,");
  });
  it("salutation null : « Bonjour, » et jamais le nom complet", async () => {
    const t = await rendre("fr", { clientNom: "Michel Dupont", salutation: null });
    expect(t).toContain("Bonjour,");
    expect(t).not.toContain("Dupont");
  });
  it("salutation chaîne : « Bonjour, » et jamais le nom complet", async () => {
    const t = await rendre("fr", { clientNom: "Michel Dupont", salutation: "x" });
    expect(t).toContain("Bonjour,");
    expect(t).not.toContain("Dupont");
  });
  it("salutation tableau : « Bonjour, » et jamais le nom complet", async () => {
    const t = await rendre("fr", { clientNom: "Michel Dupont", salutation: [] });
    expect(t).toContain("Bonjour,");
    expect(t).not.toContain("Dupont");
  });
  it("valeurs non-chaînes dans la salutation : « Bonjour, »", async () => {
    const t = await rendre("fr", {
      numero: "N1",
      clientNom: "Michel Dupont",
      salutation: { civilite: 1, nomFamille: ["x"] },
    });
    expect(t).toContain("Bonjour,");
    expect(t).not.toContain("Dupont");
  });
  it("le HTML porte « Bonjour Monsieur Dupont, »", async () => {
    const r = await renderEmailTemplate("devis-envoi", "fr", {
      numero: "N1",
      salutation: { civilite: "monsieur", nomFamille: "Dupont" },
    });
    expect(r.html).toContain("Bonjour Monsieur Dupont,");
  });
  it("le nom de famille est échappé dans le HTML", async () => {
    const r = await renderEmailTemplate("devis-envoi", "fr", {
      numero: "N1",
      salutation: { civilite: "monsieur", nomFamille: "<b>&" },
    });
    expect(r.html).toContain("&lt;b&gt;&amp;");
    expect(r.html).not.toContain("<b>&");
  });
});

describe("devis-envoi : pas de surtitre (le titre et le récapitulatif suffisent)", () => {
  it.each(["fr", "en"] as const)("%s", async (locale) => {
    const r = await renderEmailTemplate("devis-envoi", locale, BASE);
    expect(r.html).not.toContain('data-bloc="surtitre"');
  });
});

describe("devis-envoi : pré-en-tête", () => {
  it.each(["1,00€ HT", "1,00\u202f€ HT", "1,00 € HT"])(
    "« %s » : espace insécable avant « € »",
    async (montantLabel) => {
      const { html } = await renderEmailTemplate("devis-envoi", "fr", {
        clientNom: "X",
        numero: "AXI-DEV-2026-001",
        montantLabel,
      });
      expect(html).toContain("1,00\u00a0€ HT, PDF joint.");
    },
  );
});
