/**
 * Questionnaire et retrait, lien inconnu ou expiré : message neutre au mot près, `noindex`, aucun formulaire. Et les
 * règles de la feuille réservées à ces deux pages ne débordent pas sur « Écrire à ».
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"] } }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/server/equipe/retrait/retrait", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/equipe/retrait/retrait")>()),
  lireLienRetrait: async () => ({ etat: "neutre" }),
}));
vi.mock("@/server/equipe/questionnaire/questionnaire", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/equipe/questionnaire/questionnaire")>()),
  lireInvitation: async () => ({ etat: "neutre" }),
}));
vi.mock("@/server/actions/equipe/retrait", () => ({ retirerParLienAction: vi.fn() }));
vi.mock("@/server/actions/equipe/questionnaire", () => ({ envoyerQuestionnaireAction: vi.fn() }));

import QuestionnairePage, {
  metadata as metaQuestionnaire,
} from "@/app/[locale]/equipe/questionnaire/[jeton]/page";
import RetraitPage, { metadata as metaRetrait } from "@/app/[locale]/equipe/retrait/[jeton]/page";

import { MESSAGE_NEUTRE } from "@/server/equipe/questionnaire/questionnaire";
import { MESSAGE_NEUTRE_RETRAIT } from "@/server/equipe/retrait/retrait";

const TITRE = "Ce lien n'est plus valable.";
const SUITE_QUESTIONNAIRE =
  "Si vous pensez qu'il s'agit d'une erreur, demandez-en un nouveau à la personne qui vous l'a envoyé.";
const SUITE_RETRAIT =
  "Si vous voulez retirer votre page ou vos données, écrivez-nous et nous le ferons sans délai.";

afterEach(cleanup);

const params = { params: Promise.resolve({ locale: "fr", jeton: "j".repeat(43) }) };

describe.each([
  ["equipe-questionnaire", QuestionnairePage, metaQuestionnaire, SUITE_QUESTIONNAIRE],
  ["equipe-retrait", RetraitPage, metaRetrait, SUITE_RETRAIT],
] as const)("%s, lien qui ne vaut plus", (cle, Page, meta, suite) => {
  it("carte de fin seule, textes au mot près, page privée", async () => {
    expect(meta).toMatchObject({
      robots: { index: false, follow: false, nocache: true },
      referrer: "no-referrer",
    });
    const { container: c } = render((await Page(params)) as ReactElement);
    const carte = c.querySelector(`[data-page="${cle}"] .eql > .eql-fin.eql-mort[role="alert"]`);
    expect(carte?.querySelector("h1")?.textContent).toBe(TITRE);
    expect(carte?.querySelector("p")?.textContent).toBe(suite);
    // La phrase du titre n'est pas répétée dans le paragraphe.
    expect(c.textContent?.split(TITRE)).toHaveLength(2);
    expect(c.querySelectorAll("h1")).toHaveLength(1);
    expect(c.querySelectorAll("form, a, button")).toHaveLength(0);
  });
});

describe("messages affichés seuls, après un envoi refusé", () => {
  it("texte complet inchangé, mot pour mot", () => {
    expect(MESSAGE_NEUTRE).toBe(
      "Ce lien n'est plus valable. Si vous pensez qu'il s'agit d'une erreur, demandez-en un nouveau à la personne qui vous l'a envoyé.",
    );
    expect(MESSAGE_NEUTRE_RETRAIT).toBe(
      "Ce lien n'est plus valable. Si vous voulez retirer votre page ou vos données, écrivez-nous et nous le ferons sans délai.",
    );
  });
});

describe("feuille equipe-liens.css, règles réservées aux pages à jeton", () => {
  const css = readFileSync(join(process.cwd(), "public/refonte/pages/equipe-liens.css"), "utf8");
  const [, reserve = ""] = css.split("---- Pages à jeton seulement");
  const regles = reserve.slice(reserve.indexOf("*/") + 2).replace(/\/\*[\s\S]*?\*\//g, "");

  it("chaque sélecteur vise le questionnaire ou le retrait, jamais « Écrire à »", () => {
    const selecteurs = [...regles.matchAll(/([^{}]+)\{/g)]
      .map((m) => m[1]!.trim())
      .filter((s) => !s.startsWith("@media"));
    expect(selecteurs.length).toBeGreaterThan(8);
    for (const s of selecteurs) {
      expect(s).toMatch(/^\.p27(:is\(\s*)?\[data-page="equipe-(questionnaire|retrait)"\]/);
    }
    expect(regles).not.toContain("equipe-contact");
  });

  it("couleurs par jeton seulement", () => {
    expect(regles.replace(/url\("[^"]*"\)/g, "")).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
  });
});
