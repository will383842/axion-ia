/**
 * Gabarit `email-manuel` (chantier e-mails, lot 1) : texte écrit à la main depuis la console.
 * Gabarit seul : aucun code ne l'émet encore.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../index";
import { emailManuelSubject, LIENS_MAX_CORPS, ORIGINE_ADRESSE_MAX } from "../email-manuel";
import { REGIME_FAMILLE } from "../_layout";
import { CATALOGUE } from "@/server/email/apercu/catalogue";
import { EMAILS_AUTOMATIQUES_PAR_DEFAUT } from "@/server/email/outbox-policy";

const DESTINATAIRE = "camille@exemple.fr";
const TITRE_BLOC = "Pourquoi vous recevez ce message";

beforeEach(() => {
  vi.stubEnv("OPPOSITION_JETON_SECRET", "secret-de-test-assez-long-pour-le-hmac-0123456789");
});
afterEach(() => vi.unstubAllEnvs());

const rendre = (
  payload: Record<string, unknown>,
  contexte: Parameters<typeof renderEmailTemplate>[3] = { destinataire: DESTINATAIRE },
) => renderEmailTemplate("email-manuel", "fr", payload, contexte);

const liens = (html: string) =>
  new Set([...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1] as string));

const CHARGE = {
  objet: "Suite à notre échange",
  bodyMarkdown: "Bonjour Camille,\n\nMerci pour votre temps ce matin.",
};

describe("gabarit email-manuel", () => {
  it.each([false, true])("porte le lien d'opposition du destinataire (2027 : %s)", async (v) => {
    const r = await rendre(CHARGE, { destinataire: DESTINATAIRE, apercu2027: v });
    expect([...liens(r.html)].some((h) => h.includes("/api/unsubscribe?token="))).toBe(true);
    expect(r.html).toContain("Merci pour votre temps ce matin.");
    expect(r.subject).toBe("Suite à notre échange");
  });

  it("n'ajoute le bloc d'information qu'au premier contact, avec l'origine", async () => {
    for (const premierContact of [undefined, false, "true"]) {
      const sans = await rendre({ ...CHARGE, premierContact, origineAdresse: "un salon" });
      expect(sans.html).not.toContain(TITRE_BLOC);
      expect(sans.text).not.toContain("un salon");
    }
    const avec = await rendre({
      ...CHARGE,
      premierContact: true,
      origineAdresse: "le site de votre entreprise",
    });
    expect(avec.html).toContain(TITRE_BLOC);
    expect(avec.html).toContain("le site de votre entreprise");
    expect(avec.html).toContain("Qui nous sommes");
    expect(avec.html).toContain("Pourquoi nous vous écrivons");
    expect(avec.html).toContain("vous opposer");
    expect([...liens(avec.html)].some((h) => h.endsWith("/fr/politique-confidentialite"))).toBe(
      true,
    );
  });

  it.each([undefined, "", "   ", 12, "x".repeat(ORIGINE_ADRESSE_MAX + 1)])(
    "refuse un premier contact sans origine valable (%s)",
    async (origineAdresse) => {
      await expect(rendre({ ...CHARGE, premierContact: true, origineAdresse })).rejects.toThrow(
        /origine de l'adresse/,
      );
    },
  );

  it("rend le HTML saisi et les liens javascript: en texte", async () => {
    const r = await rendre({
      objet: "Essai",
      bodyMarkdown: "<script>alert(1)</script>\n\n[cliquez](javascript:alert(2))",
      signature: "<img src=x onerror=alert(3)>",
      premierContact: true,
      origineAdresse: '<a href="https://piege.exemple">ici</a>',
    });
    expect(r.html).not.toMatch(/<script/i);
    expect(r.html).not.toMatch(/<img src=x/i);
    expect(r.html).not.toMatch(/href="javascript:/i);
    expect(r.html).not.toContain('href="https://piege.exemple"');
    expect(r.html).toContain("&lt;script&gt;");
    expect(r.html).toContain("cliquez");
  });

  it.each([false, true])(
    "tient dans le budget de liens avec LIENS_MAX_CORPS liens (2027 : %s)",
    async (apercu2027) => {
      const corps = (n: number) =>
        Array.from({ length: n }, (_, i) => `[lien ${i}](https://exemple.fr/${i})`).join(" ");
      const charge = (n: number) => ({
        ...CHARGE,
        bodyMarkdown: corps(n),
        premierContact: true,
        origineAdresse: "une rencontre",
      });
      const contexte = { destinataire: DESTINATAIRE, apercu2027 };
      const plein = await rendre(charge(LIENS_MAX_CORPS), contexte);
      expect(plein.famille).toBe("C");
      expect(liens(plein.html).size).toBeLessThanOrEqual(REGIME_FAMILLE.C.budgetLiens);
      // La constante n'est pas sous-évaluée : un lien de plus dépasse.
      const trop = await rendre(charge(LIENS_MAX_CORPS + 1), contexte);
      expect(liens(trop.html).size).toBeGreaterThan(REGIME_FAMILLE.C.budgetLiens);
    },
  );

  it("ne dit aucun mot interdit et ne porte aucun bouton", async () => {
    const r = await rendre({ premierContact: true, origineAdresse: "une recommandation" });
    for (const interdit of [
      /qualiopi/i,
      /\bopco\b/i,
      /grenoble/i,
      /diagnostic ia/i,
      /abonnement/i,
      /aucun gain garanti/i,
      /réserver un appel/i,
      /\bpatron/i,
      /prise en charge/i,
      /financeur/i,
    ]) {
      // Le pied légal (adresse du siège) est hors de la communication : on lit ce qui le précède.
      expect(`${r.subject}\n${r.text.split("AXION IA SAS")[0]}`).not.toMatch(interdit);
    }
    expect(r.text).toContain("AXION IA SAS");
    expect(r.html).not.toContain('ax-cta"');
  });

  it("rend la signature saisie, sinon « L'équipe Axion-IA.com »", async () => {
    const avec = await rendre({ ...CHARGE, signature: "Camille Martin\nDirection" });
    expect(avec.text).toContain("Camille Martin");
    expect(avec.text).toContain("Direction");
    expect(avec.text).not.toContain("L'équipe Axion-IA.com");
    for (const signature of [undefined, "", "  "]) {
      const repli = await rendre({ ...CHARGE, signature });
      expect(repli.text).toContain("L'équipe Axion-IA.com");
    }
  });

  it("rend une charge vide sans « undefined », avec un objet de repli", async () => {
    const r = await rendre({});
    expect(r.subject).toBe(emailManuelSubject("fr", {}));
    expect(r.subject).toBe("Un message de notre équipe");
    expect(`${r.subject}\n${r.text}`).not.toContain("undefined");
  });

  it("est inscrit, envoi automatique, sans émetteur", () => {
    expect(EMAIL_TEMPLATE_NAMES).toContain("email-manuel");
    expect(EMAILS_AUTOMATIQUES_PAR_DEFAUT).toContain("email-manuel");
    expect(CATALOGUE["email-manuel"].source).toBeNull();
    expect(CATALOGUE["email-manuel"].quand).toMatch(/^Pas encore branché/);
  });
});
