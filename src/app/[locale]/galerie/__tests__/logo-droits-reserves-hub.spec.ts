import { describe, expect, it } from "vitest";
import {
  imageEstUnLogo,
  MENTION_LOGO_DROITS_RESERVES,
  VITRINES,
} from "@/content/galerie/classement";
import { HUB_PAR_MODULE_FR } from "@/app/[locale]/galerie/hub-contenu";

describe("logos : tous droits réservés", () => {
  it("reconnaît chaque logo du classement et aucune autre image", () => {
    for (const slug of VITRINES["logo-identite"] ?? [])
      expect(imageEstUnLogo({ slug }), slug).toBe(true);
    expect(imageEstUnLogo({ slug: "x", module: "logo" })).toBe(true);
    expect(imageEstUnLogo({ slug: "axion-ia-audit-ia-pme", module: "audits" })).toBe(false);
    expect(imageEstUnLogo({ slug: null })).toBe(false);
  });

  it("la rubrique logo du hub ne parle plus de CC BY ni de réutilisation libre", () => {
    const logo = JSON.stringify((HUB_PAR_MODULE_FR as Record<string, unknown>).logo);
    expect(logo).not.toMatch(/CC BY|Creative Commons|librement|crédit affiché/i);
    expect(logo).toContain(MENTION_LOGO_DROITS_RESERVES);
  });
});
