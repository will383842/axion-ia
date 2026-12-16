// @vitest-environment jsdom
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, cleanup } from "@testing-library/react";

let consentement = "accepted";
vi.mock("@/components/analytics/CookieConsent", () => ({
  useAnalyticsConsent: () => consentement,
}));

import { LienReservationApporteur, CLE_LEAD_RESERVATION } from "../LienReservationApporteur";

function rendre() {
  render(<LienReservationApporteur href="/fr/appel/apporteur">Réserver</LienReservationApporteur>);
  return screen.getByRole("link");
}

/** Un clic ; rend `true` si la navigation n'a pas été empêchée. */
function cliquer(a: HTMLElement) {
  return fireEvent.click(a);
}

describe("LienReservationApporteur — un seul Lead par visite", () => {
  beforeEach(() => {
    consentement = "accepted";
    window.sessionStorage.clear();
  });
  afterEach(() => {
    cleanup();
    delete (window as unknown as { fbq?: unknown }).fbq;
  });

  it("deux clics => un seul appel fbq", () => {
    const fbq = vi.fn();
    (window as unknown as { fbq: unknown }).fbq = fbq;
    const a = rendre();
    cliquer(a);
    cliquer(a);
    expect(fbq).toHaveBeenCalledTimes(1);
    expect(fbq.mock.calls[0]?.slice(0, 2)).toEqual(["track", "Lead"]);
    expect(window.sessionStorage.getItem(CLE_LEAD_RESERVATION)).not.toBeNull();
  });

  it("sans window.fbq => aucun appel, aucune erreur, clé non posée", () => {
    const a = rendre();
    expect(() => cliquer(a)).not.toThrow();
    expect(window.sessionStorage.getItem(CLE_LEAD_RESERVATION)).toBeNull();
  });

  it("consentement refusé => aucun appel, clé non posée", () => {
    consentement = "declined";
    const fbq = vi.fn();
    (window as unknown as { fbq: unknown }).fbq = fbq;
    cliquer(rendre());
    expect(fbq).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(CLE_LEAD_RESERVATION)).toBeNull();
  });

  it("le lien navigue toujours (clic non empêché, href conservé), même si le stockage échoue", () => {
    const fbq = vi.fn();
    (window as unknown as { fbq: unknown }).fbq = fbq;
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("stockage bloqué");
    });
    const a = rendre();
    expect(a.getAttribute("href")).toBe("/fr/appel/apporteur");
    expect(cliquer(a)).toBe(true);
    vi.restoreAllMocks();
  });
});
