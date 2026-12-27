// DS-12 : « Aide » V10 (E-06).
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import type { ContexteEspace } from "../../_vues/contexte";
import { VueAideV10 } from "../VueAideV10";

const BASE = "/apporteur/dossier/6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b/jeton-valide";
const CTX: ContexteEspace = { mode: "apporteur", id: "x", jeton: "jeton-valide", base: BASE };
const CTX_CONSOLE: ContexteEspace = {
  mode: "console",
  id: "x",
  base: "/fr/console/apporteurs/x/espace",
};
const FORM = <form data-formulaire-aide="">formulaire réel</form>;
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

afterEach(() => vi.unstubAllEnvs());

describe("Aide V10", () => {
  it("« Poser une question » réemploie le formulaire passé par la page", () => {
    const html = renderToStaticMarkup(<VueAideV10 ctx={CTX} formulaire={FORM} />);
    expect(texte(html)).toContain("Poser une question");
    expect(html).toContain("data-formulaire-aide");
  });

  it("« Proposer une idée », « Signaler une difficulté » et « Mes demandes » sont absentes, retours éteints ou allumés", () => {
    for (const v of [undefined, "false", "true"]) {
      if (v !== undefined) vi.stubEnv("APPORTEUR_RETOURS_ENABLED", v);
      const t = texte(renderToStaticMarkup(<VueAideV10 ctx={CTX} formulaire={FORM} />));
      expect(t).not.toMatch(/Proposer une idée|Signaler une difficulté|Mes demandes/);
    }
  });

  it("« Tous les tutoriels » porte l'ancre #tutoriels et les guides existants", () => {
    const html = renderToStaticMarkup(<VueAideV10 ctx={CTX} formulaire={FORM} />);
    expect(html).toContain('id="tutoriels"');
    expect(html).toContain(`href="${BASE}/guide"`);
  });

  it("les questions fréquentes sont des <details> repliés, sans promesse de revenu", () => {
    const html = renderToStaticMarkup(<VueAideV10 ctx={CTX} formulaire={FORM} />);
    expect((html.match(/<details/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(html).not.toMatch(/<details[^>]*\bopen\b/);
    expect(texte(html)).not.toMatch(/gagner|revenu garanti|€/i);
  });

  it("« Retrouver mon espace » : un lien à l'écran, inerte en vue administrateur", () => {
    const lien = 'href="/apporteur/dossier/retrouver"';
    expect(renderToStaticMarkup(<VueAideV10 ctx={CTX} formulaire={FORM} />)).toContain(lien);
    expect(renderToStaticMarkup(<VueAideV10 ctx={CTX_CONSOLE} />)).not.toContain(lien);
  });

  it("vue administrateur : aucun formulaire, texte réservé", () => {
    const html = renderToStaticMarkup(<VueAideV10 ctx={CTX_CONSOLE} formulaire={FORM} />);
    expect(html).not.toContain("data-formulaire-aide");
    expect(html).not.toMatch(/<form|<input|<textarea/);
  });
});
