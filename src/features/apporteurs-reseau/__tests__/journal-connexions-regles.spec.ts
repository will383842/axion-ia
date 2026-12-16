import { describe, expect, it } from "vitest";
import {
  DUREE_VISITE_MS,
  memeVisite,
  resumerNavigateur,
  type LigneVisite,
} from "../journal-connexions-regles";

const UA = {
  iphoneSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  iphoneChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0.6367.88 Mobile/15E148 Safari/604.1",
  iphoneFirefox:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/125.0 Mobile/15E148 Safari/605.1.15",
  ipadSafari:
    "Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
  androidChrome:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
  androidTablette:
    "Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  samsung:
    "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/117.0.0.0 Mobile Safari/537.36",
  androidFirefox: "Mozilla/5.0 (Android 14; Mobile; rv:125.0) Gecko/125.0 Firefox/125.0",
  androidOpera:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36 OPR/80.0.0.0",
  winEdge:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0",
  winChrome:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  winFirefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0",
  winOpera:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 OPR/110.0.0.0",
  macSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
  macChrome:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  macFirefox:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:125.0) Gecko/20100101 Firefox/125.0",
  macEdge:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0",
  linuxFirefox: "Mozilla/5.0 (X11; Linux x86_64; rv:125.0) Gecko/20100101 Firefox/125.0",
  linuxChrome:
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  safelinks: "Mozilla/4.0 (compatible; MSIE 7.0; Windows NT 6.1; Microsoft Office Outlook 16.0)",
  outlookWeb: "Mozilla/5.0 (compatible; Outlook-iOS/2.0)",
  googleProxy:
    "Mozilla/5.0 (Windows NT 5.1; rv:11.0) Gecko/20100101 Firefox/11.0 (via ggpht.com GoogleImageProxy)",
  headless:
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/124.0.0.0 Safari/537.36",
  curl: "curl/8.4.0",
  python: "python-requests/2.31.0",
  goClient: "Go-http-client/2.0",
  slack: "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
  whatsapp: "WhatsApp/2.23.20.0 A",
  facebook: "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
  googlebot: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
};

describe("resumerNavigateur", () => {
  const cas: Array<[string, string | null, [string, string | null, string | null, boolean]]> = [
    ["iPhone Safari", UA.iphoneSafari, ["telephone", "iOS", "Safari", false]],
    ["iPhone Chrome (CriOS)", UA.iphoneChrome, ["telephone", "iOS", "Chrome", false]],
    ["iPhone Firefox (FxiOS)", UA.iphoneFirefox, ["telephone", "iOS", "Firefox", false]],
    ["iPad Safari", UA.ipadSafari, ["tablette", "iOS", "Safari", false]],
    ["Android Chrome", UA.androidChrome, ["telephone", "Android", "Chrome", false]],
    [
      "Android tablette (sans Mobile)",
      UA.androidTablette,
      ["tablette", "Android", "Chrome", false],
    ],
    ["Samsung Internet", UA.samsung, ["telephone", "Android", "Samsung Internet", false]],
    ["Android Firefox", UA.androidFirefox, ["telephone", "Android", "Firefox", false]],
    ["Android Opera", UA.androidOpera, ["telephone", "Android", "Opera", false]],
    ["Windows Edge (avant Chrome)", UA.winEdge, ["ordinateur", "Windows", "Edge", false]],
    ["Windows Chrome", UA.winChrome, ["ordinateur", "Windows", "Chrome", false]],
    ["Windows Firefox", UA.winFirefox, ["ordinateur", "Windows", "Firefox", false]],
    ["Windows Opera", UA.winOpera, ["ordinateur", "Windows", "Opera", false]],
    ["macOS Safari (Safari sans Chrome)", UA.macSafari, ["ordinateur", "macOS", "Safari", false]],
    ["macOS Chrome", UA.macChrome, ["ordinateur", "macOS", "Chrome", false]],
    ["macOS Firefox", UA.macFirefox, ["ordinateur", "macOS", "Firefox", false]],
    ["macOS Edge", UA.macEdge, ["ordinateur", "macOS", "Edge", false]],
    ["Linux Firefox", UA.linuxFirefox, ["ordinateur", "Linux", "Firefox", false]],
    ["Linux Chrome", UA.linuxChrome, ["ordinateur", "Linux", "Chrome", false]],
    ["Outlook SafeLinks", UA.safelinks, ["ordinateur", "Windows", null, true]],
    ["Outlook iOS", UA.outlookWeb, ["inconnu", null, null, true]],
    ["GoogleImageProxy", UA.googleProxy, ["ordinateur", "Windows", "Firefox", true]],
    ["HeadlessChrome", UA.headless, ["ordinateur", "Linux", "Chrome", true]],
    ["curl", UA.curl, ["inconnu", null, null, true]],
    ["python", UA.python, ["inconnu", null, null, true]],
    ["Go-http-client", UA.goClient, ["inconnu", null, null, true]],
    ["Slackbot", UA.slack, ["inconnu", null, null, true]],
    ["WhatsApp", UA.whatsapp, ["inconnu", null, null, true]],
    ["facebookexternalhit", UA.facebook, ["inconnu", null, null, true]],
    ["Googlebot", UA.googlebot, ["inconnu", null, null, true]],
    ["absent (null)", null, ["inconnu", null, null, true]],
    ["vide", "   ", ["inconnu", null, null, true]],
  ];
  it.each(cas)("%s", (_nom, ua, [appareil, systeme, navigateur, automatique]) => {
    expect(resumerNavigateur(ua)).toEqual({ appareil, systeme, navigateur, automatique });
  });
  it("au moins 25 chaînes réelles couvertes", () => {
    expect(cas.length).toBeGreaterThanOrEqual(25);
  });
  it("ne garde jamais la chaîne brute ni un numéro de version", () => {
    const r = JSON.stringify(resumerNavigateur(UA.winEdge));
    expect(r).not.toMatch(/\d/);
    expect(r).not.toContain("Mozilla");
  });
});

describe("memeVisite", () => {
  const t0 = new Date("2026-12-04T10:00:00Z");
  const ligne: LigneVisite = {
    evenement: "ouverture",
    debutAt: t0,
    finAt: t0,
    ipHash: "aaaaaaaaaaaaaaaa",
    appareil: "telephone",
    systeme: "iOS",
    navigateur: "Safari",
  };
  const entree = {
    evenement: "ouverture" as const,
    ipHash: "aaaaaaaaaaaaaaaa",
    appareil: "telephone",
    systeme: "iOS",
    navigateur: "Safari",
  };
  const apres = (min: number) => new Date(t0.getTime() + min * 60_000);
  it("regroupe à 29 minutes, pas à 31", () => {
    expect(memeVisite(ligne, entree, apres(29))).toBe(true);
    expect(memeVisite(ligne, entree, apres(31))).toBe(false);
    expect(DUREE_VISITE_MS).toBe(30 * 60_000);
  });
  it("pas avec un autre appareil ou une autre IP", () => {
    expect(memeVisite(ligne, { ...entree, ipHash: "bbbbbbbbbbbbbbbb" }, apres(1))).toBe(false);
    expect(memeVisite(ligne, { ...entree, appareil: "ordinateur" }, apres(1))).toBe(false);
    expect(memeVisite(ligne, { ...entree, navigateur: "Chrome" }, apres(1))).toBe(false);
  });
  it("déconnexion et lien demandé ne se regroupent jamais", () => {
    const d = { ...ligne, evenement: "deconnexion", finAt: null };
    expect(memeVisite(d, { ...entree, evenement: "deconnexion" }, apres(1))).toBe(false);
  });
  it("les échecs se regroupent depuis le début quand finAt est nul", () => {
    const e = { ...ligne, evenement: "echec_ancien_lien", finAt: null };
    expect(memeVisite(e, { ...entree, evenement: "echec_ancien_lien" }, apres(10))).toBe(true);
  });
  it("pas d'événement différent", () => {
    expect(memeVisite(ligne, { ...entree, evenement: "echec_lien_invalide" }, apres(1))).toBe(
      false,
    );
  });
});
