// @vitest-environment node

/**
 * Verrou — les couleurs des e-mails suivent la charte Axion-IA.com § 13.2.
 *
 *  · aucune des couleurs retirées par la charte n'apparaît dans le code des gabarits ;
 *  · les couleurs du châssis (texte, texte secondaire, ivoire, bouton, lien) valent celles
 *    du miroir `COULEURS_MARQUE` (lui-même gardé contre `globals.css`) ;
 *  · le HTML rendu ne contient plus de lien bleu ni de dégradé hors charte.
 *
 * Ce que ce test ne couvre PAS : les e-mails déjà envoyés (leur HTML est figé), le mode
 * sombre (palette propre, volontairement distincte) et les fonds d'appoint pêche.
 */

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

import { COULEURS_MARQUE } from "@/lib/brand/couleurs-marque";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";

import { renderEmailTemplate } from "../index";

const RETIREES = ["#c24a1b", "#cf5527", "#d1561f", "#f6f1e8", "#1a4dd9"];
const DOSSIER = path.resolve(__dirname, "..");

beforeAll(() => {
  process.env["AUTH_SECRET"] = "secret-de-test-suffisamment-long-0123456789";
  process.env["NEXT_PUBLIC_SITE_URL"] = "https://axion-ia.com";
});

describe("couleurs des e-mails : charte § 13.2", () => {
  it("aucune couleur retirée par la charte dans le code des gabarits", () => {
    const fichiers = readdirSync(DOSSIER).filter((f) => /\.tsx?$/.test(f));
    expect(fichiers.length).toBeGreaterThan(10);
    for (const f of fichiers) {
      const source = readFileSync(path.join(DOSSIER, f), "utf8").toLowerCase();
      for (const hex of RETIREES) {
        expect(source.includes(hex), `${f} contient ${hex}`).toBe(false);
      }
    }
  });

  it("le châssis rend les couleurs du miroir de la charte", async () => {
    const { html } = await renderEmailTemplate("candidature-recue", "fr", PAYLOAD_EXEMPLE);
    expect(html).toContain(`background-color:${COULEURS_MARQUE.paper}`);
    expect(html).toContain(`background-color:${COULEURS_MARQUE.terracotta}`);
    expect(html).toContain(`color:${COULEURS_MARQUE.fg}`);
    expect(html).toContain(`color:${COULEURS_MARQUE["fg-soft"]}`);
    expect(html).toContain(COULEURS_MARQUE["terracotta-deep"]);
    for (const hex of RETIREES) expect(html.toLowerCase()).not.toContain(hex);
  });
});
