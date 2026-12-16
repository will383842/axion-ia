// @vitest-environment node

/**
 * C7d, point 6b — la réservation directe n'envoie les `utm_*` à Calendly QUE si la provenance est
 * acceptée. Ces tests rougissent si des utm partent sans accord.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { provenanceDeLaReservation } from "@/lib/arrivee-accord";

const URL_UTM = { utm_source: "linkedin", utm_medium: "social", utm_campaign: "x", depuis: "hero" };
const COOKIE = { utm_source: "google", utm_medium: "cpc", utm_campaign: "y" };

describe("provenanceDeLaReservation", () => {
  it("sans accord : aucune utm de l'URL ni du cookie ne part", () => {
    const b = provenanceDeLaReservation(URL_UTM, COOKIE, false);
    expect(b.utmSource).toBeNull();
    expect(b.utmMedium).toBeNull();
    expect(b.utmCampaign).toBeNull();
    expect(b.utmContent).toBeNull();
  });

  it("sans accord : la position du bouton (depuis) reste, ce n'est pas une UTM d'arrivée", () => {
    expect(provenanceDeLaReservation(URL_UTM, COOKIE, false).utmTerm).toBe("hero");
  });

  it("avec accord : le bloc de l'URL prime, comme avant", () => {
    const b = provenanceDeLaReservation(URL_UTM, COOKIE, true);
    expect(b).toMatchObject({ utmSource: "linkedin", utmMedium: "social", utmCampaign: "x" });
  });

  it("avec accord et sans utm dans l'URL : le cookie sert", () => {
    expect(provenanceDeLaReservation({}, COOKIE, true).utmSource).toBe("google");
  });
});

describe("l'action de réservation lit l'accord", () => {
  const src = readFileSync(
    join(process.cwd(), "src/app/[locale]/appel/reserver/actions.ts"),
    "utf8",
  )
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/^\s*\/\/.*$/gm, " ");

  it("passe par provenanceDeLaReservation, jamais par provenanceEnBloc brut", () => {
    expect(src).toContain("provenanceDeLaReservation(suivi, utm, provenanceOk)");
    expect(src).not.toMatch(/\bprovenanceEnBloc\(/);
  });
});
