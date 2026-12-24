// Essai navigateur 497 : la liste des réglages et l'arrêt d'urgence se lisent en français.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/kill-switch", () => ({
  activateKillSwitch: async () => ({ ok: true }),
  deactivateKillSwitch: async () => ({ ok: true }),
}));

import { SettingsIndexV2 } from "../SettingsIndexV2";
import { KillSwitchV2 } from "../../kill-switch/_v2/KillSwitchV2";

const ANGLAIS =
  /Kill switch|Policies|Providers|Batches|workers|Skip-existing|retention|auto-publish|auto-pages|Auto-create|CRUD|Toggle|Benefit-gate|content-gen|\bjobs?\b|Init KB|warn \/ block|post-process|\bLLM\b|\btier-3\b/i;

const texte = (h: string): string => h.replace(/<[^>]*>/g, " ");

describe("réglages de la génération de contenu", () => {
  it("la liste des réglages ne contient ni anglais ni jargon", () => {
    expect(texte(renderToStaticMarkup(<SettingsIndexV2 adminPrefix="a" />))).not.toMatch(ANGLAIS);
  });

  it.each([
    [false, null],
    [true, "essai"],
  ])("l'arrêt d'urgence (actif : %s) se lit en français", (active, reason) => {
    const h = renderToStaticMarkup(
      <KillSwitchV2
        state={{ active, reason, activatedAt: active ? "2026-12-24T10:00:00Z" : null }}
      />,
    );
    expect(texte(h)).not.toMatch(ANGLAIS);
  });
});
