import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { INTERRUPTEURS_SEO } from "@/server/seo-pilotage/interrupteurs/registre";
import { vueInterrupteurs } from "@/server/seo-pilotage/interrupteurs/releve";
import { EtatInterrupteurs } from "../_v2/EtatInterrupteurs";

const SHA = "a".repeat(40);
const releve = (sha: string, ecritLe = "2026-12-25T05:00:00.000Z") =>
  JSON.stringify({
    ecritLe,
    sha,
    etats: Object.fromEntries(INTERRUPTEURS_SEO.map((i) => [i.nom, i.nom === "HOTE_ENABLED"])),
  });
const rendu = (brut: string | null) =>
  renderToStaticMarkup(
    <EtatInterrupteurs
      vue={vueInterrupteurs({ SENTRY_RELEASE: SHA, CONTENT_PILOTAGE_SEO: "true" }, brut)}
    />,
  );

describe("carte « Interrupteurs » de l'onglet Santé", () => {
  it("repliée, une ligne par interrupteur, libellé d'abord et nom ensuite", () => {
    const html = rendu(releve(SHA));
    expect(html).toMatch(/<details(?! open)[^>]*>/);
    expect(html.match(/<tr/g)).toHaveLength(INTERRUPTEURS_SEO.length + 1);
    for (const i of INTERRUPTEURS_SEO) {
      const nom = html.indexOf(`>${i.nom}<`);
      expect(nom, i.nom).toBeGreaterThan(-1);
    }
    const ligne = html.match(/<tr(?:(?!<\/tr>).)*HOTE_ENABLED.*?<\/tr>/s)![0];
    expect(ligne.indexOf("Contrôle du serveur")).toBeLessThan(ligne.indexOf("HOTE_ENABLED"));
    expect(ligne).toContain("sans objet");
    expect(ligne).toContain("allumé");
    expect(html).toContain("25/12/2026");
    expect(html).toContain("aaaaaaaaa");
  });

  it("aucun bouton, aucun formulaire, aucun lien", () => {
    expect(rendu(releve(SHA))).not.toMatch(/<(button|form|input|select|a)\b/);
  });

  it("relevé manquant ou d'une autre version : « inconnu » et la raison en clair", () => {
    const absent = rendu(null);
    expect(absent).toContain("inconnu");
    expect(absent).toContain("Le worker n&#x27;a laissé aucun relevé");
    const autre = rendu(releve("b".repeat(40)));
    expect(autre).toContain("bbbbbbbbb");
    expect(autre).toContain("autre version");
    expect(autre).toContain("inconnu");
  });
});
