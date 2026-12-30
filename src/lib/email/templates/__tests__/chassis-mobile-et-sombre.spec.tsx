// Le châssis sur un téléphone, et en mode sombre — lot 4 (2026-09-02).
//
// Gardé : la balise viewport existe ; le mode sombre couvre le CORPS des
// gabarits (descendants de la carte) et non seulement le châssis ; le bouton
// reste blanc sur terracotta ; une règle de largeur resserre la carte et le
// titre sur un téléphone ; le gabarit qui tutoie n'est pas vouvoyé par son châssis.

import { describe, it, expect } from "vitest";

import { renderEmailTemplate } from "../index";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { COULEURS, SOMBRE, TAILLES } from "@/lib/email/v2027/jetons";

async function html(name: Parameters<typeof renderEmailTemplate>[0]): Promise<string> {
  return (await renderEmailTemplate(name, "fr", PAYLOAD_EXEMPLE)).html;
}

describe("châssis — mobile", () => {
  it("🔴 pose la balise viewport que React Email n'ajoute pas", async () => {
    const h = await html("contact-confirmed");
    expect(h).toMatch(/<meta name="viewport" content="width=device-width, initial-scale=1"/);
  });

  it("resserre la carte et le titre sur un téléphone", async () => {
    const h = await html("contact-confirmed");
    expect(h).toMatch(/@media screen and \(max-width: ?420px\)/);
    expect(h).toMatch(
      /\.ax-card, \.ax-marge\s*\{[^}]*padding-left: ?20px !important; padding-right: ?20px !important/,
    );
    expect(h).toContain(`.ax-title { font-size:${TAILLES.titreMobile}px !important; }`);
    expect(TAILLES.titreMobile).toBeLessThan(TAILLES.titre);
    expect(h).toMatch(/<h1 class="ax-title"/);
  });
});

describe("châssis — mode sombre", () => {
  it("🔴 couvre le corps des gabarits par les descendants de la carte, pas seulement le châssis", async () => {
    const h = await html("contact-confirmed");
    expect(h).toMatch(new RegExp(`\\.ax-card p,[^{]*\\{\\s*color: ?${SOMBRE.texte} !important`));
    expect(h).toMatch(new RegExp(`\\.ax-card h1,[^{]*\\{\\s*color: ?${SOMBRE.texte} !important`));
    expect(h).toMatch(new RegExp(`\\.ax-card a\\s*\\{\\s*color: ?${SOMBRE.lien} !important`));
  });

  it("le bouton garde son texte blanc — sa classe le remet à part", async () => {
    const h = await html("contact-confirmed");
    expect(COULEURS.surBrique.toLowerCase()).toMatch(/^#fff(fff)?$/);
    expect(h).toMatch(
      new RegExp(`\\.ax-card a\\.ax-cta[^{]*\\{\\s*color: ?${COULEURS.surBrique} !important`),
    );
    expect(h).toMatch(/class="[^"]*ax-cta[^"]*"/);
  });

  it("les deux boutons de « documents-nouvelle-version » portent la classe", async () => {
    const { html: h } = await renderEmailTemplate("documents-nouvelle-version", "fr", {
      ...PAYLOAD_EXEMPLE,
      sourceUrl: "https://axion-ia.com/doc",
      pdfUrl: "https://axion-ia.com/doc.pdf",
    });
    expect(h.match(/class="[^"]*ax-cta[^"]*"/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });
});

describe("châssis — personne grammaticale", () => {
  // 2026-09-29 (Will) : « on reste sur le vouvoiement » — le tunnel apporteur
  // vouvoie désormais comme le reste ; le châssis n'a plus de variante tutoyée.
  it("🔴 l'e-mail d'un candidat apporteur est vouvoyé, châssis compris", async () => {
    const h = await html("candidature-commercial-confirmee");
    expect(h).toContain("Répondez simplement à cet e-mail");
    expect(h).not.toContain("Réponds simplement");
    expect(h).not.toContain("Copie cette adresse");
  });

  it("les autres gabarits gardent le vouvoiement", async () => {
    const h = await html("contact-confirmed");
    expect(h).toContain("Répondez simplement à cet e-mail");
    expect(h).not.toContain("Réponds simplement");
  });
});
