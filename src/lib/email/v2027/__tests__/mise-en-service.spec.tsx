/**
 * Mise en service du 28/12/2026 : les huit familles sont « v2027 », et chaque ligne reste réversible seule.
 *
 *   1. l'interrupteur réel : les huit familles sont allumées ;
 *   2. chaque nom d'envoi classé rend le 2027 par défaut (sans aperçu), en français et en anglais, sous 100 Ko ;
 *   3. ce que l'habillage n'a pas le droit de changer, mesuré contre l'ancien châssis : objet, famille
 *      d'envoi, lien de sortie (donc en-tête `List-Unsubscribe`), liens et texte du corps ;
 *   4. un nom inconnu du classement garde l'ancien châssis ;
 *   5. retour en arrière : une famille remise à « ancienne » revient seule, les sept autres ne bougent pas.
 *
 * L'interrupteur est doublé par une COPIE modifiable de la vraie valeur : le point 1 lit donc le fichier réel.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { corpsHtml } from "../../templates/__tests__/regles-chassis";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../../templates";
import { chassisPour } from "../choix";
import { famille2027 } from "../familles";
import { FAMILLES_EMAIL_2027, type ChoixChassis, type FamilleEmail2027 } from "../interrupteur";
import { corpsPorteLienDeDesabonnement } from "../regles";

const d = vi.hoisted(() => ({
  reel: {} as Record<string, string>,
  copie: {} as Record<string, string>,
}));
vi.mock("../interrupteur", async (original) => {
  const m = await original<typeof import("../interrupteur")>();
  Object.assign(d.reel, m.EMAILS_2027);
  Object.assign(d.copie, m.EMAILS_2027);
  return { ...m, EMAILS_2027: d.copie };
});

const DESTINATAIRE = "camille.dupont@exemple.invalid";
const LANGUES = ["fr", "en"] as const;
const POIDS_MAX = 100 * 1024;

const poser = (
  choix: ChoixChassis,
  familles: readonly FamilleEmail2027[] = FAMILLES_EMAIL_2027,
) => {
  for (const f of familles) d.copie[f] = choix;
};
const rendre = (nom: (typeof EMAIL_TEMPLATE_NAMES)[number], locale: "fr" | "en") =>
  renderEmailTemplate(nom, locale, { ...PAYLOAD_EXEMPLE }, { destinataire: DESTINATAIRE });

/** Adresses des liens du corps, et son texte sans espaces (la salutation peut changer de paragraphe). */
const corps = (html: string) => {
  const c = corpsHtml(html) ?? "";
  return {
    liens: [...c.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((m) => m[1]),
    texte: c.replace(/<[^>]+>/g, "").replace(/\s|&nbsp;/g, ""),
  };
};

beforeEach(() => {
  Object.assign(d.copie, d.reel);
});

describe("interrupteur : les huit familles sont en service", () => {
  it("huit lignes, toutes « v2027 »", () => {
    expect(Object.keys(d.reel).sort()).toEqual([...FAMILLES_EMAIL_2027].sort());
    expect(FAMILLES_EMAIL_2027).toHaveLength(8);
    for (const f of FAMILLES_EMAIL_2027) expect(d.reel[f], f).toBe("v2027");
  });

  it("chaque nom d'envoi est classé et choisit le 2027 sans aperçu", () => {
    for (const n of EMAIL_TEMPLATE_NAMES) {
      expect(famille2027(n), n).not.toBeNull();
      expect(chassisPour(n, { apercu: false }), n).toBe("v2027");
    }
  });

  it("un nom inconnu du classement garde l'ancien châssis, même en aperçu", () => {
    for (const apercu of [false, true])
      expect(chassisPour("nom-emis-par-une-application-plus-recente", { apercu })).toBe("ancienne");
  });
});

describe.each(LANGUES)("rendu par défaut (%s), comparé à l'ancien châssis", (locale) => {
  it("2027 partout, sous 100 Ko ; objet, famille, lien de sortie, liens et texte du corps identiques", async () => {
    for (const nom of EMAIL_TEMPLATE_NAMES) {
      poser("v2027");
      const nouveau = await rendre(nom, locale);
      poser("ancienne");
      const ancien = await rendre(nom, locale);

      expect(nouveau.html, nom).toContain(`data-famille-2027="${famille2027(nom)}"`);
      expect(ancien.html, nom).not.toContain("data-famille-2027");
      expect(Buffer.byteLength(nouveau.html), nom).toBeLessThan(POIDS_MAX);
      expect(nouveau.subject, nom).toBe(ancien.subject);
      expect(nouveau.famille, nom).toBe(ancien.famille);
      expect(corpsPorteLienDeDesabonnement(nouveau.html), nom).toBe(
        corpsPorteLienDeDesabonnement(ancien.html),
      );
      expect(corps(ancien.html).texte.length, nom).toBeGreaterThan(0);
      expect(corps(nouveau.html), nom).toEqual(corps(ancien.html));
    }
  }, 300_000);
});

describe("retour en arrière famille par famille", () => {
  it.each(FAMILLES_EMAIL_2027)("%s remise à « ancienne » revient seule", async (famille) => {
    poser("ancienne", [famille]);
    for (const f of FAMILLES_EMAIL_2027) {
      const nom = EMAIL_TEMPLATE_NAMES.find((n) => famille2027(n) === f && n !== "email-manuel")!;
      const { html } = await rendre(nom, "fr");
      expect(html.includes("data-famille-2027="), `${famille} éteinte, ${nom}`).toBe(f !== famille);
    }
  });
});
