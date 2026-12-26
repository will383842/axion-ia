// Argent : le nouveau design de l'espace n'écrit jamais « reprise » ni « prorata » (décision du fondateur).
// Deux gardes : les vues rendues sur tous les jeux de commissions, et les textes sources sous `_v10`.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { VueMesCommissionsV10 } from "../VueMesCommissionsV10";
import { TEXTES_ANCIENS } from "../textes-v10/commissions";
import { ID, JETON, JEUX, JEU_MIXTE } from "./commissions-jeux";

const INTERDIT = /\breprises?\b|\breprendre\b|prorata/i;
const PHRASE_FONDATEUR =
  "Dans presque tous les cas, rien ne change : votre prime est versée à la date écrite. Seule exception, rare : le client demande à être remboursé dans les 30 jours qui suivent la remise de son rapport, et Axion-IA.com accepte. Cette Journée ne compte alors plus.";

beforeEach(() => {
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
});
afterEach(() => {
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
});

const rendu = (vue: Parameters<typeof VueMesCommissionsV10>[0]["vue"]) =>
  renderToStaticMarkup(
    <VueMesCommissionsV10
      dossier={{ id: ID, prenom: "Marie" }}
      contexte={{
        mode: "apporteur",
        id: ID,
        jeton: JETON,
        base: `/apporteur/dossier/${ID}/${JETON}`,
      }}
      vue={vue}
      releves={[]}
      sousContrat
    />,
  )
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

describe("V10 : ni « reprise » ni « prorata » dans un texte rendu", () => {
  for (const [nom, vue] of [...Object.entries(JEUX), ["JEU_MIXTE", JEU_MIXTE] as const])
    it(`${nom}`, () => {
      expect(rendu(vue)).not.toMatch(INTERDIT);
    });

  it("« Comment lire cette page » porte la phrase exacte du fondateur", () => {
    expect(TEXTES_ANCIENS.comment).toContain(PHRASE_FONDATEUR);
    expect(rendu(JEU_MIXTE)).toContain(PHRASE_FONDATEUR);
  });

  it("une ligne déjà déduite ne reste pas sous « À venir » avec la pastille « En cours »", () => {
    const t = rendu(JEUX["D-APP-07"]);
    const apresAVenir = t.split("À venir")[1] ?? "";
    expect(apresAVenir.split("Versé")[0]).not.toContain("Journée qui ne compte plus");
    expect(t).toContain("Journée qui ne compte plus : 200,00 € hors taxes");
  });
});

describe("V10 : les sources des textes", () => {
  const RACINE = join(__dirname, "..");
  const fichiers = (d: string): string[] =>
    readdirSync(d).flatMap((f) => {
      const p = join(d, f);
      if (f === "__tests__") return [];
      return statSync(p).isDirectory() ? fichiers(p) : /\.tsx?$/.test(f) ? [p] : [];
    });
  it("aucun fichier de `_v10` n'écrit « reprise » ou « prorata » entre guillemets ou en texte", () => {
    // Écrans d'accès sortis de `_v10` (lot 0-C1) : toujours soumis à la même règle.
    const sortis = ["LienDiscret.tsx", "LienEnvoye.tsx", "PasDeMessage.tsx", "textes-acces.ts"].map(
      (f) => join(RACINE, "..", "_communs", f),
    );
    for (const f of [...fichiers(RACINE), ...sortis]) {
      const sansCommentaires = readFileSync(f, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      // `reprise_a_deduire` / `reprise_deduite` / `reprise:` sont des identifiants d'état, pas des textes.
      const textes = sansCommentaires.match(/(["'`])(?:(?!\1).)*\1/g) ?? [];
      const fautifs = textes.filter(
        (t) => INTERDIT.test(t) && !/^["'`]reprise(?:_a_deduire|_deduite)?["'`]$/.test(t),
      );
      expect({ f, fautifs }).toEqual({ f, fautifs: [] });
    }
  });
});
