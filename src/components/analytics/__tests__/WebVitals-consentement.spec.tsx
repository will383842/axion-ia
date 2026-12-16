/**
 * La mesure RUM ne relie des visites entre elles (identifiant de session écrit
 * dans `sessionStorage`, agent utilisateur) qu'après « Accepter » sur le
 * bandeau. Sans accord, rien n'est écrit et la mesure part anonyme.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/web-vitals", () => ({ useReportWebVitals: () => undefined }));
vi.mock("next/navigation", () => ({ usePathname: () => "/fr/a-propos" }));
vi.mock("next-intl", () => ({ useLocale: () => "fr" }));
// `WebVitals` lit le consentement dans `CookieConsent`, qui importe `Link`.
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));

import { __resetConsentSnapshotForTests } from "../CookieConsent";
import { champsIdentifiants } from "../WebVitals";

const CLE_ACCORD = "axion-cookie-consent-v2";
const CLE_SESSION = "_axion_wv_sid";

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  __resetConsentSnapshotForTests();
});
afterEach(() => {
  __resetConsentSnapshotForTests();
});

describe("WebVitals — identifiants soumis au consentement", () => {
  it("sans choix : aucun identifiant, rien écrit dans sessionStorage", () => {
    expect(champsIdentifiants()).toEqual({ userAgent: null, sessionId: null });
    expect(window.sessionStorage.getItem(CLE_SESSION)).toBeNull();
  });

  it("refus : aucun identifiant, et celui d'une session antérieure est effacé", () => {
    window.localStorage.setItem(CLE_ACCORD, "declined");
    window.sessionStorage.setItem(CLE_SESSION, "identifiant-invente");
    expect(champsIdentifiants()).toEqual({ userAgent: null, sessionId: null });
    expect(window.sessionStorage.getItem(CLE_SESSION)).toBeNull();
  });

  it("accord : identifiant de session et agent utilisateur envoyés", () => {
    window.localStorage.setItem(CLE_ACCORD, "accepted");
    const champs = champsIdentifiants();
    expect(champs.sessionId).toBeTruthy();
    expect(window.sessionStorage.getItem(CLE_SESSION)).toBe(champs.sessionId);
    expect(typeof champs.userAgent).toBe("string");
  });
});
