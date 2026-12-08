import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import {
  ANALYTICS_CONSENT_KEY,
  CookieConsent,
  SCRIPT_AVANT_HYDRATATION,
  __resetConsentSnapshotForTests,
  envoyerProvenanceApresAccord,
  readAnalyticsConsent,
  resetAnalyticsConsent,
  writeAnalyticsConsent,
} from "../CookieConsent";
import { Clarity } from "../Clarity";
import { HeadManagerContext } from "next/dist/client/../shared/lib/head-manager-context.shared-runtime";

vi.mock("next-intl", () => ({ useLocale: () => "fr" }));
// Le chemin courant, pilotable par test : null = hors App Router, comme avant.
let cheminCourant: string | null = null;
vi.mock("next/navigation", () => ({ usePathname: () => cheminCourant }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
// Clarity lit `process.env.NEXT_PUBLIC_*` directement (plus de `@/env` : zod hors du socle client).
vi.mock("next/script", () => ({
  default: ({ id }: { id: string }) => <script data-testid={id} />,
}));

const TS_KEY = `${ANALYTICS_CONSENT_KEY}:ts`;
const THIRTEEN_MONTHS_MS = 13 * 30 * 24 * 60 * 60 * 1000;

function clearCookie() {
  document.cookie = `${ANALYTICS_CONSENT_KEY}=; path=/; max-age=0`;
}

function readCookieRaw(): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${ANALYTICS_CONSENT_KEY}=([^;]*)`));
  return m?.[1] ? decodeURIComponent(m[1]) : null;
}

const banner = () => screen.queryByRole("dialog");

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_CLARITY_PROJECT_ID", "test-project");
  window.localStorage.clear();
  clearCookie();
  __resetConsentSnapshotForTests();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/**
 * Monte le HTML SERVEUR dans le document et exécute le script en ligne, comme
 * le navigateur le fait à l'analyse — AVANT toute hydratation React.
 */
function monterAvantHydratation(): HTMLElement {
  const html = renderToString(<CookieConsent />);
  const hote = document.createElement("div");
  hote.innerHTML = html;
  document.body.appendChild(hote);
  new Function(SCRIPT_AVANT_HYDRATATION)();
  return hote;
}

describe("<CookieConsent> — rendu SSR et vie avant l'hydratation (lot LCP 2026-09-02)", () => {
  // Historique : rendu SSR à boutons MORTS (bug « ne se ferme pas ») → puis
  // rien avant hydratation → le bandeau devenait l'élément LCP de /contact et
  // /appel (4 à 10 s sur mobile). Désormais : rendu SSR ET boutons vivants
  // dès l'analyse du document, par le script en ligne.
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("🔴 rend le bandeau côté serveur, avec son script en ligne", () => {
    const html = renderToString(<CookieConsent />);
    expect(html).toContain('role="dialog"');
    expect(html).toContain('id="cookie-consent-banner"');
    expect(html).toContain("<script>");
    expect(html).toContain(ANALYTICS_CONSENT_KEY);
  });

  it("🔴 sur la console (CSP stricte), le script en ligne porte le nonce de la requête", () => {
    // Sans nonce, Chromium refuse ce script à chaque page de la console (erreur CSP en
    // console, bandeau mort avant hydratation). Le nonce vient du contexte de Next.
    const html = renderToString(
      <HeadManagerContext.Provider value={{ nonce: "NONCE-DE-TEST" } as never}>
        <CookieConsent />
      </HeadManagerContext.Provider>,
    );
    expect(html).toMatch(/<script nonce="NONCE-DE-TEST"[^>]*>/);
  });

  it("🔴 « Accepter » AVANT l'hydratation persiste (localStorage + cookie) et ferme le bandeau", () => {
    const hote = monterAvantHydratation();
    const bandeau = hote.querySelector("#cookie-consent-banner") as HTMLElement;
    expect(bandeau.hidden).toBe(false);
    const recu = vi.fn();
    window.addEventListener("axion-consent-changed", recu);
    (hote.querySelector('[data-consent="accepted"]') as HTMLButtonElement).click();
    expect(bandeau.hidden).toBe(true);
    expect(window.localStorage.getItem(ANALYTICS_CONSENT_KEY)).toBe("accepted");
    expect(Number(window.localStorage.getItem(TS_KEY))).toBeGreaterThan(0);
    expect(readCookieRaw()?.startsWith("accepted|")).toBe(true);
    expect(recu).toHaveBeenCalledTimes(1);
    // React, en hydratant ensuite, relit le même stockage : cohérent.
    __resetConsentSnapshotForTests();
    expect(readAnalyticsConsent()).toBe("accepted");
  });

  it("« Refuser » avant l'hydratation persiste declined", () => {
    const hote = monterAvantHydratation();
    (hote.querySelector('[data-consent="declined"]') as HTMLButtonElement).click();
    expect(window.localStorage.getItem(ANALYTICS_CONSENT_KEY)).toBe("declined");
    expect(readCookieRaw()?.startsWith("declined|")).toBe(true);
  });

  it("un choix frais déjà enregistré cache le bandeau dès l'analyse, sans attendre React", () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, "declined");
    window.localStorage.setItem(TS_KEY, String(Date.now()));
    const hote = monterAvantHydratation();
    expect((hote.querySelector("#cookie-consent-banner") as HTMLElement).hidden).toBe(true);
  });

  it("un choix expiré (13 mois) laisse le bandeau visible avant l'hydratation aussi", () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, "accepted");
    window.localStorage.setItem(TS_KEY, String(Date.now() - THIRTEEN_MONTHS_MS - 1));
    const hote = monterAvantHydratation();
    expect((hote.querySelector("#cookie-consent-banner") as HTMLElement).hidden).toBe(false);
  });

  it("le script est DÉRIVÉ des constantes du module — mêmes clés, même durée, même événement", () => {
    expect(SCRIPT_AVANT_HYDRATATION).toContain(JSON.stringify(ANALYTICS_CONSENT_KEY));
    expect(SCRIPT_AVANT_HYDRATATION).toContain(JSON.stringify(`${ANALYTICS_CONSENT_KEY}:ts`));
    expect(SCRIPT_AVANT_HYDRATATION).toContain(String(THIRTEEN_MONTHS_MS));
    expect(SCRIPT_AVANT_HYDRATATION).toContain('"axion-consent-changed"');
  });
});

describe("<CookieConsent> — affichage", () => {
  it("s'affiche quand aucun choix n'est enregistré", () => {
    render(<CookieConsent />);
    expect(banner()).not.toBeNull();
    expect(screen.getByText("Cookies de mesure")).toBeTruthy();
  });

  it("ne s'affiche pas si un choix est déjà enregistré", () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, "declined");
    window.localStorage.setItem(TS_KEY, String(Date.now()));
    render(<CookieConsent />);
    expect(banner()).toBeNull();
  });

  it("se ré-affiche si le consent a expiré (13 mois CNIL)", () => {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, "accepted");
    window.localStorage.setItem(TS_KEY, String(Date.now() - THIRTEEN_MONTHS_MS - 1));
    render(<CookieConsent />);
    expect(banner()).not.toBeNull();
  });
});

describe("<CookieConsent> — choix visiteur", () => {
  it("« Accepter » ferme le banner et persiste en localStorage ET en cookie", async () => {
    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Accepter" }).click());

    expect(banner()).toBeNull();
    expect(window.localStorage.getItem(ANALYTICS_CONSENT_KEY)).toBe("accepted");
    expect(readCookieRaw()).toMatch(/^accepted\|\d+$/);
    expect(readAnalyticsConsent()).toBe("accepted");
  });

  it("« Refuser » ferme le banner et persiste declined", async () => {
    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Refuser" }).click());

    expect(banner()).toBeNull();
    expect(window.localStorage.getItem(ANALYTICS_CONSENT_KEY)).toBe("declined");
    expect(readAnalyticsConsent()).toBe("declined");
  });
});

describe("<CookieConsent> — stockage indisponible", () => {
  // RÉGRESSION : `writeConsent` sortait du catch AVANT de dispatcher l'event
  // et rien n'était persisté ; seul un state React éphémère masquait le
  // banner → il revenait à chaque rechargement, indéfiniment (iOS « Bloquer
  // tous les cookies », quota, navigation privée).
  it("ferme le banner et bascule sur le cookie si localStorage throw", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });

    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Accepter" }).click());

    expect(banner()).toBeNull();
    expect(readCookieRaw()).toMatch(/^accepted\|\d+$/);
  });

  it("ferme le banner même si localStorage ET cookie sont indisponibles", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    const cookieSpy = vi.spyOn(Document.prototype, "cookie", "set").mockImplementation(() => {
      throw new Error("SecurityError");
    });

    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Accepter" }).click());

    expect(banner()).toBeNull();
    expect(readAnalyticsConsent()).toBe("accepted");
    cookieSpy.mockRestore();
  });

  it("relit le choix depuis le cookie quand localStorage est vide (éviction ITP)", () => {
    document.cookie = `${ANALYTICS_CONSENT_KEY}=${encodeURIComponent(`declined|${Date.now()}`)}; path=/`;
    __resetConsentSnapshotForTests();

    render(<CookieConsent />);
    expect(banner()).toBeNull();
    expect(readAnalyticsConsent()).toBe("declined");
  });
});

describe("clé v2 — un « accepté » donné au bandeau Clarity seul ne vaut pas consentement Meta (2026-10-10)", () => {
  const V1 = "axion-cookie-consent-v1";

  afterEach(() => {
    document.cookie = `${V1}=; path=/; max-age=0`;
    document.body.innerHTML = "";
  });

  it("la clé est bien la v2", () => {
    expect(ANALYTICS_CONSENT_KEY).toBe("axion-cookie-consent-v2");
  });

  it("v1 « accepted » seul (stockage local) ⇒ « unknown », bandeau revu", () => {
    window.localStorage.setItem(V1, "accepted");
    window.localStorage.setItem(`${V1}:ts`, String(Date.now()));
    expect(readAnalyticsConsent()).toBe("unknown");
    render(<CookieConsent />);
    expect(banner()).not.toBeNull();
  });

  it("v1 « declined » seul ⇒ « unknown » aussi : un ancien refus ne vaut pas non plus", () => {
    window.localStorage.setItem(V1, "declined");
    window.localStorage.setItem(`${V1}:ts`, String(Date.now()));
    expect(readAnalyticsConsent()).toBe("unknown");
  });

  it("v1 « accepted » dans le cookie de repli ⇒ « unknown »", () => {
    document.cookie = `${V1}=${encodeURIComponent(`accepted|${Date.now()}`)}; path=/`;
    expect(readAnalyticsConsent()).toBe("unknown");
  });

  it("v1 « accepted » ne cache PAS le bandeau avant l'hydratation (script en ligne)", () => {
    window.localStorage.setItem(V1, "accepted");
    window.localStorage.setItem(`${V1}:ts`, String(Date.now()));
    const hote = monterAvantHydratation();
    expect((hote.querySelector("#cookie-consent-banner") as HTMLElement).hidden).toBe(false);
  });

  it("v2 « accepted » frais ⇒ « accepted »", () => {
    window.localStorage.setItem("axion-cookie-consent-v2", "accepted");
    window.localStorage.setItem("axion-cookie-consent-v2:ts", String(Date.now()));
    expect(readAnalyticsConsent()).toBe("accepted");
  });
});

describe("resetAnalyticsConsent — RGPD art. 7.3", () => {
  it("purge le stockage et ré-affiche le banner", async () => {
    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Accepter" }).click());
    expect(banner()).toBeNull();

    await act(async () => resetAnalyticsConsent());

    expect(banner()).not.toBeNull();
    expect(window.localStorage.getItem(ANALYTICS_CONSENT_KEY)).toBeNull();
    expect(readCookieRaw()).toBeNull();
    expect(readAnalyticsConsent()).toBe("unknown");
  });
});

describe("<Clarity> — gate consent", () => {
  it("ne charge RIEN sans choix enregistré", () => {
    render(<Clarity />);
    expect(screen.queryByTestId("ms-clarity")).toBeNull();
  });

  it("ne charge RIEN si le visiteur a refusé", () => {
    writeAnalyticsConsent("declined");
    render(<Clarity />);
    expect(screen.queryByTestId("ms-clarity")).toBeNull();
  });

  it("charge le script une fois le consent accepté", () => {
    writeAnalyticsConsent("accepted");
    render(<Clarity />);
    expect(screen.queryByTestId("ms-clarity")).not.toBeNull();
  });
});

describe("<CookieConsent> — compact au téléphone", () => {
  // Mesuré le 2026-09-02 sur iPhone 375 px : 249 px sur 629, soit 40 % de
  // l'écran, qui recouvraient les deux phrases clés de la page « nous
  // vérifions votre réservation ». La hauteur vient d'abord du TEXTE : on le
  // borne, et on exige des boutons de 44 px (h-11) côte à côte.
  it("🔴 le texte du bandeau tient sous 200 caractères, liens compris", () => {
    render(<CookieConsent />);
    const corps = document.getElementById("cookie-consent-body");
    expect(corps, "le corps du bandeau existe").toBeTruthy();
    expect((corps?.textContent ?? "").trim().length).toBeLessThanOrEqual(200);
  });

  it("🔴 les deux boutons font 44 px de haut et partagent la largeur", () => {
    render(<CookieConsent />);
    for (const nom of ["Refuser", "Accepter"]) {
      const classes = screen.getByRole("button", { name: nom }).className.split(/\s+/);
      expect(classes, `${nom} : h-11`).toContain("h-11");
    }
    const rangee = screen.getByRole("button", { name: "Refuser" }).parentElement;
    expect(rangee?.className.split(/\s+/)).toContain("grid-cols-2");
  });

  it("le titre reste lisible par les lecteurs d'écran (aria-labelledby) même masqué", () => {
    render(<CookieConsent />);
    const titre = document.getElementById("cookie-consent-title");
    expect(titre?.textContent).toBe("Cookies de mesure");
    expect(banner()?.getAttribute("aria-labelledby")).toBe("cookie-consent-title");
  });
});

describe("<CookieConsent> — écrans de fin du parcours d'appel", () => {
  // Aucun script tiers n'y est chargé (Clarity, LinkedIn s'abstiennent via la
  // même fonction), donc rien à consentir : la bannière ne recouvre plus
  // « merci de ne pas réserver à nouveau » sur un téléphone.
  it.each(["/fr/appel/confirme", "/fr/appel/annuler", "/fr/appel/reporter"])(
    "ne s'affiche pas sur %s",
    (p) => {
      cheminCourant = p;
      try {
        render(<CookieConsent />);
        expect(banner()).toBeNull();
      } finally {
        cheminCourant = null;
      }
    },
  );

  it("🔑 CONTRE-TÉMOIN : s'affiche toujours sur /fr/appel, l'entrée de l'entonnoir", () => {
    cheminCourant = "/fr/appel";
    try {
      render(<CookieConsent />);
      expect(banner()).not.toBeNull();
    } finally {
      cheminCourant = null;
    }
  });
});

describe("<CookieConsent> — police système (régression CLS du 2026-09-02)", () => {
  it("🔴 le bandeau n'utilise pas la police de marque : rendu SSR, elle le fait décaler au swap", () => {
    const html = renderToString(<CookieConsent />);
    // Mesuré sur le runner : `p#cookie-consent-body`, cause « Web font loaded »,
    // 0,052 sur /fr, 0,062 sur /contact, 0,049 sur /appel — au-dessus du seuil.
    expect(html).toMatch(/font-family:[^"]*system-ui/);
    expect(html).not.toMatch(/font-family:[^"]*Manrope/);
  });
});

describe("<CookieConsent> — cookie de provenance axion_utm APRÈS consentement (2026-10-26)", () => {
  const ROUTE = "/api/utm-consent";
  let appels: Array<{ url: string; methode: string; corps: unknown }>;

  function adresse(chemin: string) {
    window.history.replaceState(null, "", chemin);
  }

  beforeEach(() => {
    appels = [];
    delete (window as unknown as Record<string, unknown>).__axionProvenanceEnvoyee;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      appels.push({
        url: String(url),
        methode: init?.method ?? "GET",
        corps: init?.body ? JSON.parse(String(init.body)) : null,
      });
      return new Response(null, { status: 204 });
    });
  });

  afterEach(() => {
    adresse("/");
    document.body.innerHTML = "";
  });

  const versLaRoute = () =>
    appels
      .filter((a) => a.url === ROUTE && a.methode === "POST")
      .map(({ url, corps }) => ({ url, corps }));
  const effacements = () => appels.filter((a) => a.url === ROUTE && a.methode === "DELETE");

  it("rien n'est envoyé ni gardé à l'affichage, même avec des utm_* dans l'adresse", () => {
    adresse("/fr/appel?utm_source=linkedin&utm_campaign=tour");
    render(<CookieConsent />);
    expect(versLaRoute()).toHaveLength(0);
    expect(window.sessionStorage.length).toBe(0);
    expect(document.cookie).not.toMatch(/axion_utm/);
  });

  it("« Refuser » ne pose rien et appelle DELETE pour effacer un cookie antérieur", async () => {
    adresse("/fr/appel?utm_source=linkedin&utm_campaign=tour");
    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Refuser" }).click());
    expect(versLaRoute()).toHaveLength(0);
    expect(effacements()).toHaveLength(1);
    expect(document.cookie).not.toMatch(/axion_utm/);
  });

  it("retrait : « Préférences cookies » (réinitialiser) puis « Refuser » appellent DELETE", async () => {
    adresse("/fr/appel?utm_source=linkedin");
    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Accepter" }).click());
    expect(versLaRoute()).toHaveLength(1);
    expect(effacements()).toHaveLength(0);

    // « Réinitialiser mon choix » de la page Préférences cookies.
    act(() => resetAnalyticsConsent());
    expect(effacements()).toHaveLength(1);
    expect(banner()).not.toBeNull();

    await act(async () => screen.getByRole("button", { name: "Refuser" }).click());
    expect(effacements()).toHaveLength(2);
    expect(versLaRoute()).toHaveLength(1);
  });

  it("après un retrait, un nouvel « Accepter » sur la même page renvoie la provenance", async () => {
    adresse("/fr/appel?utm_source=linkedin");
    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Accepter" }).click());
    act(() => resetAnalyticsConsent());
    await act(async () => screen.getByRole("button", { name: "Accepter" }).click());
    expect(versLaRoute()).toHaveLength(2);
  });

  it("« Accepter » envoie les utm_* de l'adresse courante, et seulement eux", async () => {
    adresse("/fr/appel?utm_source=linkedin&utm_campaign=tour&utm_term=ia&autre=x");
    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Accepter" }).click());
    expect(versLaRoute()).toEqual([
      {
        url: ROUTE,
        corps: { utm_source: "linkedin", utm_campaign: "tour", utm_term: "ia", pa: "/fr/appel" },
      },
    ]);
  });

  it("« Accepter » sans utm_* : n'envoie que la page d'arrivée (pa), jamais la requête de l'adresse", async () => {
    adresse("/fr/a-propos?q=secret");
    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Accepter" }).click());
    expect(versLaRoute()).toEqual([{ url: ROUTE, corps: { pa: "/fr/a-propos" } }]);
  });

  it("rh : l'HÔTE du référent seul, jamais son adresse entière", async () => {
    adresse("/fr/a-propos");
    Object.defineProperty(document, "referrer", {
      configurable: true,
      get: () => "https://www.google.com/search?q=mon-nom#x",
    });
    try {
      render(<CookieConsent />);
      await act(async () => screen.getByRole("button", { name: "Accepter" }).click());
      expect(versLaRoute()).toEqual([
        { url: ROUTE, corps: { pa: "/fr/a-propos", rh: "www.google.com" } },
      ]);
    } finally {
      delete (document as unknown as Record<string, unknown>).referrer;
    }
  });

  it("refus : aucun champ n'est envoyé (ni pa ni rh), seulement l'effacement", async () => {
    adresse("/fr/a-propos");
    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Refuser" }).click());
    expect(versLaRoute()).toHaveLength(0);
    expect(appels.filter((a) => a.methode === "DELETE").every((a) => a.corps === null)).toBe(true);
  });

  it("AVANT l'hydratation, le script en ligne envoie après « Accepter », efface après « Refuser »", () => {
    adresse("/fr/appel?utm_source=google");
    let hote = monterAvantHydratation();
    (hote.querySelector('[data-consent="declined"]') as HTMLButtonElement).click();
    expect(versLaRoute()).toHaveLength(0);
    expect(effacements()).toHaveLength(1);

    document.body.innerHTML = "";
    window.localStorage.clear();
    clearCookie();
    hote = monterAvantHydratation();
    (hote.querySelector('[data-consent="accepted"]') as HTMLButtonElement).click();
    expect(versLaRoute()).toEqual([
      { url: ROUTE, corps: { utm_source: "google", pa: "/fr/appel" } },
    ]);
  });

  it("script en ligne puis React sur le même clic : un seul envoi", () => {
    adresse("/fr/appel?utm_source=google");
    const hote = monterAvantHydratation();
    (hote.querySelector('[data-consent="accepted"]') as HTMLButtonElement).click();
    // Ce que fait ensuite le `onClick` React du bandeau hydraté.
    envoyerProvenanceApresAccord();
    expect(versLaRoute()).toHaveLength(1);
  });

  it("le bandeau annonce la mesure de votre provenance (page, canal, campagne)", () => {
    render(<CookieConsent />);
    const texte = banner()?.textContent ?? "";
    expect(texte).toMatch(/mesure de votre provenance \(page, canal, campagne\)/);
    // C7d : sans Meta, le premier niveau d'information nomme toujours l'éditeur et le transfert.
    expect(texte).toMatch(/Microsoft Clarity/);
    expect(texte).toMatch(/UE → États-Unis/);
  });
});

describe("<CookieConsent> — « Personnaliser » : choix par finalité", () => {
  it("🛑 cases « Mesure » et « Provenance » décochées par défaut ; Valider sans rien toucher = refus, aucun envoi", async () => {
    const f = vi.fn(async (..._args: unknown[]) => new Response(null));
    vi.stubGlobal("fetch", f);
    window.history.replaceState({}, "", "/fr?utm_source=x");
    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Personnaliser" }).click());
    expect((screen.getByLabelText(/Mesure/) as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText(/Provenance/) as HTMLInputElement).checked).toBe(false);
    await act(async () => screen.getByRole("button", { name: "Valider mes choix" }).click());
    expect(readAnalyticsConsent()).toBe("declined");
    expect(
      f.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST"),
    ).toHaveLength(0);
    vi.unstubAllGlobals();
  });

  it("mesure acceptée, provenance refusée : accepté, aucun envoi, refus mémorisé, cookie de provenance effacé", async () => {
    const f = vi.fn(async (..._args: unknown[]) => new Response(null));
    vi.stubGlobal("fetch", f);
    window.history.replaceState({}, "", "/fr?utm_source=x");
    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Personnaliser" }).click());
    await act(async () => screen.getByLabelText(/Mesure/).click());
    await act(async () => screen.getByRole("button", { name: "Valider mes choix" }).click());
    expect(readAnalyticsConsent()).toBe("accepted");
    expect(window.localStorage.getItem("axion-cookie-provenance-refusee-v1")).toBe("1");
    const methodes = f.mock.calls.map(([, init]) => (init as RequestInit | undefined)?.method);
    expect(methodes).not.toContain("POST");
    expect(methodes).toContain("DELETE");
    vi.unstubAllGlobals();
  });

  it("« Accepter » et « Refuser » restent inchangés", async () => {
    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Accepter" }).click());
    expect(readAnalyticsConsent()).toBe("accepted");
    expect(window.localStorage.getItem("axion-cookie-provenance-refusee-v1")).toBeNull();
  });

  it("🛑 un « Accepter » global efface le refus de provenance mémorisé", async () => {
    window.localStorage.setItem("axion-cookie-provenance-refusee-v1", "1");
    render(<CookieConsent />);
    await act(async () => screen.getByRole("button", { name: "Accepter" }).click());
    expect(readAnalyticsConsent()).toBe("accepted");
    expect(window.localStorage.getItem("axion-cookie-provenance-refusee-v1")).toBeNull();
  });
});
