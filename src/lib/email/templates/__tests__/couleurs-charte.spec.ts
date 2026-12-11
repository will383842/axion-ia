// L3a — les e-mails suivent la charte § 13.2 : ni anciens oranges, ni ivoire
// d'avant, ni lien bleu. Parité avec le miroir des jetons de la charte.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { COULEURS_MARQUE } from "@/lib/brand/couleurs-marque";

import { renderEmailTemplate } from "../index";
import { emailStyles } from "../_layout";

const DOSSIER = join(__dirname, "..");
const INTERDITES = ["#c24a1b", "#cf5527", "#d1561f", "#f6f1e8", "#1a4dd9", "#067df7"];

const sources = readdirSync(DOSSIER)
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => ({ f, texte: readFileSync(join(DOSSIER, f), "utf8").toLowerCase() }));

describe("e-mails — couleurs de la charte § 13.2", () => {
  it.each(INTERDITES)("aucun gabarit ne contient %s", (couleur) => {
    const fautifs = sources.filter((s) => s.texte.includes(couleur)).map((s) => s.f);
    expect(fautifs).toEqual([]);
  });

  it("les couleurs du gabarit sont celles des jetons", () => {
    const c = emailStyles.COLORS;
    expect(c.text).toBe(COULEURS_MARQUE.fg);
    expect(c.textMuted).toBe(COULEURS_MARQUE["fg-soft"]);
    expect(c.terracotta).toBe(COULEURS_MARQUE.terracotta);
    expect(c.accent).toBe(COULEURS_MARQUE.terracotta);
  });

  it("le HTML rendu n'a ni ancien orange, ni ivoire d'avant, ni bleu", async () => {
    const { html } = await renderEmailTemplate("contact-confirmed", "fr", {
      contactName: "Camille",
      submissionId: "sub-1",
      companyName: "Exemple SARL",
    });
    const bas = html.toLowerCase();
    for (const c of INTERDITES) expect(bas).not.toContain(c);
    expect(bas).toContain("background-color:#faf8f3");
    expect(bas).toContain("#b23f16");
  });
});
