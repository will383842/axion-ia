// @vitest-environment node
// Lot L3b : la réponse écrite à la main à un CLIENT est une lettre personnelle. Ni bandeau d'avis,
// ni réseaux sociaux, ni lien de suivi ; un seul lien d'action (/appel, sans paramètre) hors du
// pied légal ; signature de la charte ; version texte lisible. L'habillage apporteur ne change pas.
import { describe, expect, it } from "vitest";

import { renderEmailTemplate } from "../index";

const DESTINATAIRE = "personne@exemple.invalid";
const CORPS =
  "Bonjour Camille,\n\nMerci pour votre message.\n\nVoici notre réponse, en deux lignes.";
const CHARGE = { subject: "Votre demande", bodyMarkdown: CORPS };

const rendre = (extra: Record<string, unknown> = {}, locale: "fr" | "en" = "fr") =>
  renderEmailTemplate(
    "submission-reply",
    locale,
    { ...CHARGE, ...extra },
    { destinataire: DESTINATAIRE },
  );

/** Les liens `<a href>` posés AVANT le pied légal (celui-ci porte le contact et l'opposition). */
function liensHorsPied(html: string): string[] {
  const avantPied = html.split('data-bloc="pied"')[0] ?? "";
  return [...avantPied.matchAll(/<a\s[^>]*href="([^"]*)"/g)].map((m) => m[1] as string);
}

describe("submission-reply : lettre personnelle (client)", () => {
  it("un seul lien hors pied légal : /appel, sans paramètre de suivi", async () => {
    const { html } = await rendre();
    const liens = liensHorsPied(html);
    expect(liens).toHaveLength(1);
    expect(liens[0]).toMatch(/\/fr\/appel$/);
    expect(html).toContain('data-famille="C"');
  });

  it("aucun paramètre de suivi nulle part (utm_, depuis=), ni dans la version texte", async () => {
    const { html, text } = await rendre();
    for (const sortie of [html, text]) {
      expect(sortie).not.toContain("utm_");
      expect(sortie).not.toContain("?depuis=");
      expect(sortie).not.toContain("&depuis=");
    }
  });

  it("ni bandeau d'avis, ni réseaux sociaux, ni bloc de signature du châssis", async () => {
    const { html } = await rendre();
    expect(html).not.toContain('data-bloc="bandeau"');
    expect(html).not.toContain('data-bloc="partage"');
    expect(html).not.toContain('data-bloc="signature"');
    expect(html).not.toMatch(/avis clients/);
    expect(html).not.toMatch(/linkedin\.com|facebook\.com|x\.com\//);
  });

  it("signature de la charte par défaut, jamais « cabinet IA opérationnel »", async () => {
    const { html, text } = await rendre();
    expect(text).toContain("Williams");
    expect(text).toContain("Axion-IA.com, entreprise française");
    expect(html).not.toMatch(/cabinet IA/i);
    expect(text).not.toMatch(/cabinet IA/i);
    expect(text).not.toContain("Williams Jullin");
  });

  it("une signature fournie par l'appelant reste respectée", async () => {
    const { text } = await rendre({ signature: "Williams\nAxion-IA.com" });
    expect(text).toContain("Axion-IA.com");
    expect(text).not.toContain("entreprise française");
  });

  it("version texte lisible : le message, le bouton et rien de la mise en page", async () => {
    const { text } = await rendre();
    expect(text).toContain("Merci pour votre message.");
    expect(text).toContain("Voici notre réponse, en deux lignes.");
    expect(text).toContain("Réserver un appel");
    expect(text).not.toMatch(/<[a-z][^>]*>/i);
    expect(text).not.toContain("style=");
  });

  it("version anglaise : même règle (un lien, sans suivi)", async () => {
    const { html } = await rendre({}, "en");
    expect(liensHorsPied(html)).toHaveLength(1);
    expect(html).not.toContain("utm_");
  });
});

describe("submission-reply : candidat apporteur (inchangé)", () => {
  it("aucun bouton d'appel client, aucun lien d'action hors signature de la famille", async () => {
    const { html, text } = await rendre({ apporteur: true });
    expect(html).not.toContain('data-bloc="action"');
    expect(text).not.toContain("Réserver un appel");
    expect(html).toContain('data-famille="B"');
  });
});
