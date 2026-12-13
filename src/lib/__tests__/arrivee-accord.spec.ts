// @vitest-environment node
import { describe, expect, it } from "vitest";
import { COOKIE_ACCORD, COOKIE_PROVENANCE_REFUSEE } from "../arrivee-accord-cookies";
import { provenanceAcceptee, suiviSelonAccord } from "../arrivee-accord";

const lire = (jar: Record<string, string>) => (nom: string) => jar[nom];

describe("C7d — la provenance ne part chez Calendly qu'avec l'accord", () => {
  it("🛑 sans accord, ou refusé, ou provenance refusée : pas d'accord de provenance", () => {
    expect(provenanceAcceptee(lire({}))).toBe(false);
    expect(provenanceAcceptee(lire({ [COOKIE_ACCORD]: encodeURIComponent("declined|1") }))).toBe(
      false,
    );
    expect(
      provenanceAcceptee(
        lire({
          [COOKIE_ACCORD]: encodeURIComponent("accepted|1"),
          [COOKIE_PROVENANCE_REFUSEE]: "1",
        }),
      ),
    ).toBe(false);
  });

  it("accord global sans refus de provenance : acceptée", () => {
    expect(provenanceAcceptee(lire({ [COOKIE_ACCORD]: encodeURIComponent("accepted|1") }))).toBe(
      true,
    );
  });

  it("🛑 sans accord, les utm_* sont retirés ; `depuis` reste ; avec accord, rien ne change", () => {
    const suivi = {
      utm_source: "g",
      utm_medium: "cpc",
      utm_campaign: "c",
      utm_content: "x",
      depuis: "hero",
    };
    expect(suiviSelonAccord(suivi, false)).toEqual({ depuis: "hero" });
    expect(suiviSelonAccord(suivi, true)).toEqual(suivi);
    expect(suiviSelonAccord(undefined, false)).toBeUndefined();
  });
});
