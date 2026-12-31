/**
 * Ce que la mesure d'audience envoie réellement : rien depuis la console ni depuis une page à
 * jeton, au chargement direct comme après une navigation interne.
 */
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { cleanup, render } from "@testing-library/react";

let chemin = "/fr";
vi.mock("next/navigation", () => ({ usePathname: () => chemin }));
const scripts: string[] = [];
vi.mock("next/script", () => ({
  default: (p: { src?: string }) => {
    scripts.push(p.src ?? "");
    return null;
  },
}));

import { Plausible, trackEvent } from "../Plausible";
import { NAVIGATEUR } from "@/lib/analytics/garde-navigation";
import { installerGardePlausible } from "@/lib/analytics/mesure-plausible";

type Appel = [string, { u?: string; props?: Record<string, string> }?];
let envois: Appel[] = [];
const vues = () => envois.filter(([n]) => n === "pageview").map(([, o]) => o?.u);
const origine = () => window.location.origin;

function aller(url: string) {
  window.history.pushState(null, "", url);
  chemin = window.location.pathname;
}

function clic(html: string, selecteur = "a") {
  const bloc = document.createElement("div");
  bloc.innerHTML = html;
  bloc.addEventListener("click", (e) => e.preventDefault());
  document.body.appendChild(bloc);
  bloc.querySelector<HTMLElement>(selecteur)!.click();
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_PLAUSIBLE_DOMAIN", "axion-ia.com");
  envois = [];
  scripts.length = 0;
  (window as unknown as { plausible: unknown }).plausible = (...a: Appel) => envois.push(a);
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  delete (window as unknown as { plausible?: unknown }).plausible;
  vi.unstubAllEnvs();
});

const monter = (url: string) => {
  aller(url);
  const rendu = render(<Plausible />);
  return {
    naviguer(u: string) {
      aller(u);
      rendu.rerender(<Plausible />);
    },
    ...rendu,
  };
};

describe("pages vues", () => {
  it("charge la variante manuelle et compte la page publique initiale une seule fois", () => {
    const r = monter("/fr/formations?utm_source=x&token=abc#ancre");
    r.rerender(<Plausible />);
    expect(scripts.at(-1)).toMatch(/\/js\/script\.manual\.js$/);
    expect(vues()).toEqual([`${origine()}/fr/formations?utm_source=x`]);
  });

  it.each(["/fr/kx7-admin/factures", "/fr/portail/emarger/a.b", "/fr/verifier-attestation/a.b"])(
    "direct sur %s : rien, ni script ni événement",
    (url) => {
      monter(url);
      trackEvent("Essai");
      clic('<a href="https://exemple.org/x">x</a>');
      expect(envois).toEqual([]);
      expect(scripts).toEqual([]);
    },
  );

  it("console reconnue à sa coquille quand le préfixe n'annonce rien", () => {
    for (const classe of ["admin-layout-v2", "admin-layout", "cc-app"]) {
      document.body.innerHTML = `<div class="${classe}"></div>`;
      monter("/fr/zq81/tableau");
      trackEvent("Essai");
      expect(envois).toEqual([]);
      cleanup();
    }
  });

  it("public → privé : ni page vue, ni clic sortant, ni téléchargement, ni événement", () => {
    const r = monter("/fr");
    envois = [];
    for (const url of ["/fr/kx7-admin", "/fr/espace-client/acces/secret"]) {
      r.naviguer(url);
      trackEvent("Essai");
      clic('<a href="https://exemple.org/x">x</a>');
      clic('<a href="/doc.pdf">d</a>');
      clic('<a class="plausible-event-name=Appel+clic" href="/fr/appel">a</a>');
    }
    expect(envois).toEqual([]);
  });

  it("privé → public : une page vue ; retour arrière compté, page privée jamais", () => {
    const r = monter("/fr/kx7-admin");
    r.naviguer("/fr/formations");
    expect(vues()).toEqual([`${origine()}/fr/formations`]);
    r.naviguer("/fr/portail");
    r.naviguer("/fr/formations");
    expect(vues()).toHaveLength(2);
    expect(JSON.stringify(envois)).not.toContain("portail");
  });

  it("retour du cache arrière : la page publique restaurée est recomptée", () => {
    monter("/fr/formations");
    const e = new Event("pageshow");
    Object.defineProperty(e, "persisted", { value: true });
    window.dispatchEvent(e);
    expect(vues()).toHaveLength(2);
  });

  it("aucune écriture dans localStorage", () => {
    const ecrire = vi.spyOn(Storage.prototype, "setItem");
    monter("/fr").naviguer("/fr/formations");
    expect(ecrire).not.toHaveBeenCalled();
    ecrire.mockRestore();
  });
});

describe("clics", () => {
  it("lien sortant signé : envoyé sans paramètres", () => {
    monter("/fr");
    envois = [];
    clic('<a href="https://exemple.org/f?signature=abc#t=1">x</a>');
    expect(envois).toEqual([
      ["Outbound Link: Click", { props: { url: "https://exemple.org/f" }, u: `${origine()}/fr` }],
    ]);
  });

  it("téléchargement : envoyé sans paramètres", () => {
    monter("/fr");
    envois = [];
    clic('<a href="/doc.pdf?token=abc">d</a>');
    expect(envois[0]?.[0]).toBe("File Download");
    expect(envois[0]?.[1]?.props).toEqual({ url: `${origine()}/doc.pdf` });
  });

  it("classes plausible-event-* : un seul événement, propriétés gardées", () => {
    monter("/fr");
    envois = [];
    clic(
      '<a class="plausible-event-name=Appel+clic plausible-event-depuis=entete" href="https://exemple.org/r?k=1"><span>r</span></a>',
      "span",
    );
    expect(envois).toHaveLength(1);
    expect(envois[0]?.[0]).toBe("Appel clic");
    expect(envois[0]?.[1]?.props).toEqual({ depuis: "entete", url: "https://exemple.org/r" });
  });

  it("carte de la page /appel : « Appel choix » avec le rendez-vous et l'emplacement", () => {
    monter("/fr/appel");
    envois = [];
    clic(
      '<a class="plausible-event-name=Appel+choix plausible-event-rdv=diagnostic plausible-event-depuis=accueil" href="/fr/appel/diagnostic">c</a>',
    );
    expect(envois).toHaveLength(1);
    expect(envois[0]?.[0]).toBe("Appel choix");
    expect(envois[0]?.[1]?.props).toEqual({
      rdv: "diagnostic",
      depuis: "accueil",
      url: `${origine()}/fr/appel/diagnostic`,
    });
  });

  it("lien tagué vers une page à jeton : l'adresse de la cible ne part pas", () => {
    monter("/fr");
    envois = [];
    clic('<a class="plausible-event-name=Acces" href="/fr/portail/acces/secret">p</a>');
    expect(envois[0]?.[1]?.props).toEqual({});
  });
});

describe("file d'attente avant le chargement du script", () => {
  it("le script rejoue la file, puis reste derrière la garde", () => {
    delete (window as unknown as { plausible?: unknown }).plausible;
    monter("/fr");
    const w = window as unknown as { plausible: ((...a: Appel) => void) & { q?: Appel[] } };
    const file = w.plausible.q ?? [];
    expect(file.map(([n]) => n)).toEqual(["pageview"]);
    // Ce que fait le script à son chargement.
    w.plausible = ((...a: Appel) => envois.push(a)) as typeof w.plausible;
    trackEvent("Essai");
    aller("/fr/portail");
    trackEvent("Essai");
    expect(envois.map(([n]) => n)).toEqual(["Essai"]);
  });
});

describe("préchargement et bloqueurs", () => {
  it("page préparée d'avance : rien avant l'affichage, tout à l'affichage", () => {
    const doc = document as unknown as { prerendering?: boolean };
    Object.defineProperty(doc, "prerendering", { configurable: true, value: true });
    monter("/fr/contact");
    trackEvent("Page Referer Source");
    expect(envois).toEqual([]);
    Object.defineProperty(doc, "prerendering", { configurable: true, value: false });
    document.dispatchEvent(new Event("prerenderingchange"));
    expect(envois.map(([n]) => n)).toEqual(["pageview", "Page Referer Source"]);
    document.dispatchEvent(new Event("prerenderingchange"));
    expect(envois).toHaveLength(2);
    Reflect.deleteProperty(doc, "prerendering");
  });

  it("`window.plausible` verrouillé par une extension : aucune erreur", () => {
    const definir = Object.defineProperty;
    let erreur: unknown = null;
    Object.defineProperty = () => {
      throw new TypeError("Cannot redefine property: plausible");
    };
    try {
      installerGardePlausible();
    } catch (e) {
      erreur = e;
    } finally {
      Object.defineProperty = definir;
    }
    expect(erreur).toBeNull();
  });

  it("un accesseur posé par une extension ne passe pas pour le nôtre", () => {
    const recus: Appel[] = [];
    Object.defineProperty(window, "plausible", {
      configurable: true,
      get:
        () =>
        (...a: Appel) =>
          recus.push(a),
    });
    monter("/fr/portail/acces/secret");
    trackEvent("Essai");
    expect(recus).toEqual([]);
  });
});

describe("traceur tiers chargé, entrée sur la console", () => {
  const w = window as unknown as { clarity?: unknown };
  let recharger: MockInstance;
  beforeEach(() => {
    recharger = vi.spyOn(NAVIGATEUR, "recharger").mockImplementation(() => {});
    vi.stubGlobal("clarity", vi.fn());
  });
  afterEach(() => {
    recharger.mockRestore();
    vi.unstubAllGlobals();
  });

  it("navigation retenue : la page affichée d'avance ne relance pas l'ancienne adresse", () => {
    expect(w.clarity).toBeDefined();
    const r = monter("/fr");
    // La garde a retenu l'adresse : React affiche déjà la console, l'adresse est encore publique.
    chemin = "/fr/kx7-admin";
    document.body.insertAdjacentHTML("beforeend", '<div class="admin-layout-v2"></div>');
    r.rerender(<Plausible />);
    expect(recharger).not.toHaveBeenCalled();
  });

  it("console au préfixe discret, adresse déjà changée : un seul rechargement", () => {
    const r = monter("/fr");
    History.prototype.pushState.call(window.history, null, "", "/fr/zq81");
    chemin = "/fr/zq81";
    document.body.insertAdjacentHTML("beforeend", '<div class="admin-layout-v2"></div>');
    r.rerender(<Plausible />);
    r.rerender(<Plausible />);
    expect(recharger).toHaveBeenCalledOnce();
  });
});
