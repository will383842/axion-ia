/**
 * Interrupteur ÉTEINT : rien ne change (lot E0, plan § 6).
 *
 * La mesure de référence est faite à la main au moment du lot : les 432 rendus (216 noms × fr et en : HTML,
 * texte brut, objet) ont été comparés octet pour octet, avant et après ce lot, avec l'interrupteur éteint
 * (condensats identiques). Ce test garde la propriété DURABLE : tant que l'interrupteur est éteint et que
 * l'aperçu l'est aussi, le rendu est celui de l'ancien châssis, sans trace du 2027. Les gardes existantes
 * (`guide-ia-octet-pour-octet.spec.ts`, `candidature-recue-avant-l0c.json`) couvrent l'octet pour octet de
 * leurs gabarits.
 */
import { describe, expect, it } from "vitest";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../../templates";
import { chassisPour } from "../choix";
import { EMAILS_2027, FAMILLES_EMAIL_2027 } from "../interrupteur";

const DESTINATAIRE = "camille.dupont@exemple.invalid";

describe("interrupteur éteint", () => {
  it("les huit familles sont « ancienne » (un oui écrit de Williams est la condition de toute bascule)", () => {
    expect(Object.keys(EMAILS_2027).sort()).toEqual([...FAMILLES_EMAIL_2027].sort());
    for (const f of FAMILLES_EMAIL_2027) expect(EMAILS_2027[f], f).toBe("ancienne");
  });

  it("aucun nom d'envoi ne choisit le 2027 sans aperçu", () => {
    for (const n of EMAIL_TEMPLATE_NAMES)
      expect(chassisPour(n, { apercu: false }), n).toBe("ancienne");
  });

  it("tous les gabarits, en français et en anglais : rendu sans trace du 2027, identique à `apercu2027: false`", async () => {
    for (const nom of EMAIL_TEMPLATE_NAMES) {
      for (const locale of ["fr", "en"] as const) {
        const charge = { ...PAYLOAD_EXEMPLE };
        const defaut = await renderEmailTemplate(nom, locale, charge, {
          destinataire: DESTINATAIRE,
        });
        const eteint = await renderEmailTemplate(nom, locale, charge, {
          destinataire: DESTINATAIRE,
          apercu2027: false,
        });
        expect(defaut.html, `${nom} ${locale}`).not.toContain("data-famille-2027");
        expect(defaut.html, `${nom} ${locale}`).toContain("data-famille=");
        expect(eteint.html, `${nom} ${locale}`).toBe(defaut.html);
        expect(eteint.text, `${nom} ${locale}`).toBe(defaut.text);
        expect(eteint.subject, `${nom} ${locale}`).toBe(defaut.subject);
      }
    }
  }, 300_000);

  it("l'aperçu allumé, lui, rend bien le 2027 (le crochet est vivant)", async () => {
    const r = await renderEmailTemplate(
      "contact-confirmed",
      "fr",
      { ...PAYLOAD_EXEMPLE },
      { apercu2027: true },
    );
    expect(r.html).toContain('data-famille-2027="transactionnel"');
  });
});
