/**
 * Ancien rendu de `/apporteur-affaires` (servi si la clé `landing-annonce` est éteinte) : même décision
 * d'indexation que la version 2027, pour qu'un retour arrière ne remette pas la page en `noindex`.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/i18n/navigation", () => ({ Link: () => null }));

import { buildFacebookLandingMetadata } from "../FacebookLandingPage";

describe("page des apporteurs, ancien rendu", () => {
  it("en français : indexable, canonique vers elle-même", async () => {
    const m = await buildFacebookLandingMetadata("fr");
    expect(m.robots).toMatchObject({ index: true, follow: true });
    expect(m.alternates?.canonical).toBe("/fr/apporteur-affaires");
  });

  it("en anglais (jamais servi) : reste en noindex", async () => {
    const m = await buildFacebookLandingMetadata("en");
    expect(m.robots).toEqual({ index: false, follow: true });
  });
});
