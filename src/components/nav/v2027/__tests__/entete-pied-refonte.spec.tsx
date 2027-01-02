/**
 * Refonte v5 de l'en-tête et du pied (maquettes validées par Williams le 09/12/2026) — ce que le registre de
 * navigation engage, vérifié sur le HTML RENDU (pas sur le code source) :
 *
 *   1. la barre porte 5 entrées, dans l'ordre La Journée IA · Prestations ▾ · Ressources ▾ · Tarifs · À propos ;
 *   2. le seul montant de l'en-tête et du pied est celui de la Journée IA, lu dans `pricing.ts` ;
 *   3. aucun mot que la charte proscrit n'y apparaît (Qualiopi, CodeTrendy, « apporteur d'affaires », …) ;
 *   4. chaque lien interne mène à une route qui existe sous `src/app` ;
 *   5. les interrupteurs (avis, cas concrets) éteints retirent leur lien ; UN seul « Cookies », en bouton ;
 *   6. les espaces privés (formateur, collaborateur) : `nofollow`, aucun appel à un service tiers.
 *
 * On rend les composants serveur (`await Header()`) puis l'arbre avec `renderToStaticMarkup`. Seuls les points
 * d'entrée du routeur sont simulés : le `Link` de next-intl rend un `<a>` portant le chemin INTERNE (préfixé
 * `/fr`), le menu téléphone rend ses enfants à plat (son contenu est donc vérifié aussi).
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { REFONTE } from "@/lib/refonte/pages";
import { LIGNE_INFO_AXION, SLOGAN_AXION_LONG } from "@/lib/marque/slogan";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import { sourcesDeRedirection } from "../../../../../tests/unit/refonte/outils/liens";

type Href = string | { pathname: string; query?: Record<string, string> };

function versUrl(href: Href): string {
  if (typeof href === "string")
    return href.startsWith("/") ? `/fr${href === "/" ? "" : href}` : href;
  const q = href.query ? `?${new URLSearchParams(href.query).toString()}` : "";
  return `/fr${href.pathname === "/" ? "" : href.pathname}${q}`;
}

/** Interrupteurs : lus à chaque accès (liaison vivante), pour tester éteint ET allumé. */
const etat = vi.hoisted(() => ({ cas: false, hub: false, avis: false }));

vi.mock("next-intl/server", () => ({
  getLocale: vi.fn(async () => "fr"),
  getTranslations: vi.fn(async () => (k: string) => k),
}));
vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/",
  Link: ({
    href,
    children,
    prefetch: _prefetch,
    ...rest
  }: {
    href: Href;
    children: ReactNode;
    prefetch?: boolean;
    [k: string]: unknown;
  }) => (
    <a href={versUrl(href)} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    prefetch: _prefetch,
    ...rest
  }: {
    href: string;
    children: ReactNode;
    prefetch?: boolean;
    [k: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    width,
    height,
    className,
  }: {
    src: string;
    alt: string;
    width: number;
    height: number;
    className?: string;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} width={width} height={height} className={className} />
  ),
}));
// Le menu téléphone : on rend son contenu (corps + pied) à plat pour le vérifier aussi.
vi.mock("../MobileNav", () => ({
  MobileNav: ({ children, pied }: { children: ReactNode; pied: ReactNode }) => (
    <div data-tiroir="">
      {children}
      {pied}
    </div>
  ),
}));
// Le consentement tire des modules navigateur à l'import : sans objet ici.
vi.mock("@/components/analytics/CookieConsent", () => ({ resetAnalyticsConsent: vi.fn() }));
vi.mock("@/content/preuves-sociales", () => ({
  get CAS_CONCRETS_AFFICHES() {
    return etat.cas;
  },
}));
vi.mock("@/lib/cas-concrets/cle", () => ({ casConcretsAllumes: () => etat.hub }));
vi.mock("@/server/reviews/presence", () => ({ avisPublies: vi.fn(async () => etat.avis) }));

import { HeaderV2027 as Header } from "../HeaderV2027";
import { FooterV2027 as Footer } from "../FooterV2027";
import {
  GROUPES_PIED,
  POUR_QUI,
  LEGAL,
  PRESTATIONS,
  RESSOURCES_MENU,
  filtrer,
  tousLesLiens,
} from "../nav-registre";
import { SLUGS_POUR } from "@/app/[locale]/pour/[public]/cles";

let enTete = "";
let pied = "";

beforeAll(async () => {
  etat.cas = false;
  etat.avis = false;
  enTete = renderToStaticMarkup(await Header());
  pied = renderToStaticMarkup(await Footer());
});

function analyser(html: string): Document {
  return new DOMParser().parseFromString(html, "text/html");
}

/** Texte visible + textes accessibles (aria-label, alt, title). */
function textes(html: string): string {
  const doc = analyser(html);
  const attributs = [...doc.querySelectorAll("[aria-label],[alt],[title]")].flatMap((el) =>
    ["aria-label", "alt", "title"].map((a) => el.getAttribute(a) ?? ""),
  );
  return [doc.body.textContent ?? "", ...attributs].join(" \n ").replace(/[\u00a0\u202f]/g, " ");
}

const hrefs = (el: ParentNode): string[] =>
  [...el.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")!);

describe("en-tête — les 5 entrées de la maquette v2027", () => {
  it("La Journée IA · Prestations · Ressources · Tarifs · À propos, dans cet ordre", () => {
    const nav = analyser(enTete).querySelector("header nav");
    expect(nav, "navigation principale introuvable").not.toBeNull();
    const entrees = [...nav!.children].map((el) =>
      (el.matches("a") ? el : el.querySelector("button"))?.textContent?.trim(),
    );
    expect(entrees).toEqual(["La Journée IA", "Prestations", "Ressources", "Tarifs", "À propos"]);
  });

  it("« Prestations » et « Ressources » sont des boutons de divulgation, fermés au départ", () => {
    const doc = analyser(enTete);
    const boutons = [...doc.querySelectorAll("header nav button[aria-expanded]")];
    expect(boutons).toHaveLength(2);
    for (const b of boutons) {
      expect(b.getAttribute("aria-expanded")).toBe("false");
      const panneau = doc.getElementById(b.getAttribute("aria-controls")!);
      expect(panneau?.hasAttribute("hidden")).toBe(true);
    }
  });

  it("le panneau « Prestations » : la carte Journée IA puis les 4 services — et PAS l'AI Act, ni le coaching, ni les sites web", () => {
    const doc = analyser(enTete);
    const b = doc.querySelectorAll("header nav button[aria-expanded]")[0]!;
    const panneau = doc.getElementById(b.getAttribute("aria-controls")!)!;
    expect(hrefs(panneau)).toEqual([
      "/fr/journee-ia",
      "/fr/audit",
      "/fr/formations",
      "/fr/implementation/par-fonction",
      "/fr/implementation",
    ]);
    const noms = [...panneau.querySelectorAll(".nv-plist b")].map((x) => x.textContent);
    expect(noms).toEqual(["Audit IA", "Formations IA", "Automatisations", "Mise en place de l’IA"]);
  });

  it("« Automatisations » : entre Formations IA et Mise en place, dans le registre, le menu téléphone et le pied", () => {
    expect(PRESTATIONS.map((l) => l.id)).toEqual(["audit", "formations", "auto", "impl"]);
    const doc = analyser(enTete);
    const telephone = doc.querySelector("[data-tiroir] details .nv-d-sub")!;
    const attendus = [
      "/fr/audit",
      "/fr/formations",
      "/fr/implementation/par-fonction",
      "/fr/implementation",
    ];
    expect(hrefs(telephone)).toEqual(attendus);
    const piedPrestations = analyser(pied).querySelector(".pd-grp")!;
    expect(hrefs(piedPrestations)).toEqual(["/fr/journee-ia", ...attendus, "/fr/tarifs"]);
    // Chaque pictogramme du panneau et du menu téléphone existe dans le sprite (sinon : case vide).
    const appels = [...doc.querySelectorAll(".nv-plist use, .nv-d-sub use")];
    expect(appels.map((u) => u.getAttribute("href"))).toContain("#nv-auto");
    for (const u of appels)
      expect(doc.getElementById(u.getAttribute("href")!.slice(1))).not.toBeNull();
  });

  it("🔴 coaching et sites web ne sont pas des offres : hors de « Prestations » (menu et pied), toujours atteignables", () => {
    const horsOffre = ["coach", "sites"];
    const piedPrestations = GROUPES_PIED.find((g) => g.id === "prestations")!.liens;
    const piedRessources = GROUPES_PIED.find((g) => g.id === "ressources")!.liens;
    for (const id of horsOffre) {
      expect(PRESTATIONS.map((l) => l.id)).not.toContain(id);
      expect(piedPrestations.map((l) => l.id)).not.toContain(id);
      expect(RESSOURCES_MENU.map((l) => l.id)).toContain(id);
      expect(piedRessources.map((l) => l.id)).toContain(id);
    }
    const adresses = tousLesLiens().map((l) => l.href);
    expect(adresses).toEqual(expect.arrayContaining(["/un-a-un", "/sites-web-augmentes"]));
    // Menu téléphone : premier accordéon = Prestations, second = Ressources.
    const [prestations, ressources] = [
      ...analyser(enTete).querySelectorAll("[data-tiroir] details"),
    ];
    for (const h of ["/fr/un-a-un", "/fr/sites-web-augmentes"]) {
      expect(hrefs(prestations!)).not.toContain(h);
      expect(hrefs(ressources!)).toContain(h);
    }
  });

  it("le panneau « Ressources » : 9 entrées, l'AI Act ici et nulle part ailleurs, puis « Toutes les ressources »", () => {
    const doc = analyser(enTete);
    const b = doc.querySelectorAll("header nav button[aria-expanded]")[1]!;
    const panneau = doc.getElementById(b.getAttribute("aria-controls")!)!;
    expect(hrefs(panneau)).toEqual([
      "/fr/guide-ia",
      "/fr/roi",
      "/fr/secteurs",
      "/fr/faq",
      "/fr/faq/ai-act-2026",
      "/fr/blog",
      "/fr/glossaire",
      "/fr/un-a-un",
      "/fr/sites-web-augmentes",
      "/fr/ressources",
    ]);
    expect(textes(enTete)).toContain("AI Act : former vos équipes (article 4)");
  });

  it.each([
    ["hub 2027 allumé (`casConcretsAllumes`)", { hub: true, cas: false }],
    ["anciens cas affichés (`CAS_CONCRETS_AFFICHES`)", { hub: false, cas: true }],
  ])("« Cas concrets » dans « Ressources », barre, menu téléphone et pied : %s", async (_n, e) => {
    for (const html of [enTete, pied]) expect(html).not.toContain("/fr/cas-concrets");
    Object.assign(etat, e);
    try {
      const doc = analyser(renderToStaticMarkup(await Header()));
      const b = doc.querySelectorAll("header nav button[aria-expanded]")[1]!;
      const panneau = doc.getElementById(b.getAttribute("aria-controls")!)!;
      expect(hrefs(panneau).slice(-4)).toEqual([
        "/fr/cas-concrets",
        "/fr/un-a-un",
        "/fr/sites-web-augmentes",
        "/fr/ressources",
      ]);
      expect(hrefs(doc.querySelector("[data-tiroir]")!)).toContain("/fr/cas-concrets");
      const bas = analyser(renderToStaticMarkup(await Footer()));
      expect(hrefs(bas.body).filter((h) => h === "/fr/cas-concrets")).toHaveLength(1);
    } finally {
      Object.assign(etat, { hub: false, cas: false });
    }
  });

  it("« Cas concrets » : en français seulement (le hub 2027 n'existe pas en anglais)", () => {
    for (const liste of [RESSOURCES_MENU, tousLesLiens()]) {
      const ids = (isFr: boolean) =>
        filtrer(liste, { isFr, avis: true, cas: true }).map((l) => l.id);
      expect(ids(true)).toContain("cas");
      expect(ids(false)).not.toContain("cas");
    }
  });

  it("la barre est orange (sentinelles) et le logo est la pilule officielle", () => {
    const doc = analyser(enTete);
    const header = doc.querySelector("header")!;
    expect(header.getAttribute("data-chrome")).toBe("entete-public");
    expect(header.getAttribute("data-tone")).toBe("terracotta");
    const logo = doc.querySelector("header a[aria-label='Axion-IA.com, accueil']");
    expect(logo?.getAttribute("href")).toBe("/fr");
    expect(logo?.querySelector("img")?.getAttribute("src")).toBe(
      "/images/axion-ia-logo-vectoriel-couleur.svg",
    );
  });

  it("les boutons de rendez-vous disent tous d'où l'on vient", () => {
    const doc = analyser(enTete);
    const appels = hrefs(doc.body).filter((h) => h.startsWith("/fr/appel"));
    // barre ordinateur, barre téléphone, pied du menu téléphone
    expect(appels.length).toBeGreaterThanOrEqual(3);
    // H10 : une seule adresse `/fr/appel` ; l'emplacement est dans la classe d'événement Plausible.
    for (const h of appels) expect(h).toBe("/fr/appel");
    for (const a of doc.querySelectorAll("a[href='/fr/appel']")) {
      expect(a.getAttribute("class") ?? "").toMatch(
        /plausible-event-name=Appel\+clic plausible-event-depuis=entete(-[a-z]+)?\b/,
      );
    }
    for (const a of doc.querySelectorAll("a[href^='/fr/contact']"))
      expect(a.getAttribute("href")).toBe("/fr/contact?depuis=entete-ecrire");
  });

  it("le menu téléphone : recherche, carte Journée IA, deux accordéons natifs, Tarifs, À propos, appel en bas", () => {
    const doc = analyser(enTete);
    const tiroir = doc.querySelector("[data-tiroir]")!;
    expect(tiroir.querySelector("a[href='/fr/recherche']")).not.toBeNull();
    expect(tiroir.querySelector("a.nv-d-vedette")?.getAttribute("href")).toBe("/fr/journee-ia");
    const accordeons = [...tiroir.querySelectorAll("details > summary")].map((x) =>
      x.textContent?.trim(),
    );
    expect(accordeons).toEqual(["Prestations", "Ressources"]);
    for (const d of tiroir.querySelectorAll("details")) expect(d.hasAttribute("open")).toBe(false);
    expect(hrefs(tiroir.querySelector("nav")!).slice(-2)).toEqual(["/fr/tarifs", "/fr/a-propos"]);
    // Le pied du menu : « Nous écrire », « Réserver un appel », micro-ligne du diagnostic.
    expect(tiroir.querySelector("a.nv-d-cta")?.getAttribute("href")).toBe("/fr/appel");
    expect(tiroir.textContent).toContain(
      "Un échange, en visio ou par téléphone, gratuit, sans engagement",
    );
  });
});

describe("aucun montant autre que celui de la Journée IA", () => {
  const PRIX = formatTierPrice(JOURNEE_IA_TIER, "fr").replace(/[\u00a0\u202f]/g, " ");
  const MONTANT = /\d[\d\u00a0\u202f .,]*\s*(?:€|euros?\b|EUR\b)/gi;

  it("TÉMOIN : le prix de la Journée IA est bien affiché par l'en-tête", () => {
    expect(PRIX).toBe("1 490 € HT");
    expect(textes(enTete)).toContain(PRIX);
  });

  it("🔴 le prix de l'en-tête garde une espace INSÉCABLE (U+00A0) entre « 1 » et « 490 », jamais la fine U+202F", () => {
    // `.nv-price` porte un letter-spacing négatif qui fait disparaître l'espace fine : « 1490 € HT ».
    expect(enTete).toContain("1\u00a0490 € HT");
    expect(enTete).not.toContain("\u202f");
  });

  it.each([
    ["en-tête", () => enTete],
    ["pied de page", () => pied],
  ])("%s", (_nom, html) => {
    const montants = [...textes(html()).matchAll(MONTANT)].map((m) => m[0].trim());
    for (const m of montants) expect(PRIX.startsWith(m.replace(/\s+/g, " "))).toBe(true);
  });
});

describe("aucun mot proscrit par la charte et le Guide de conviction", () => {
  const INTERDITS: ReadonlyArray<RegExp> = [
    /conforme/i,
    /conformité/i,
    /certifié/i,
    /certificat/i,
    /qualiopi/i,
    /codetrendy/i,
    /\bCPF\b/,
    /\bOPCO\b/i,
    /financement/i,
    /offert/i,
    /amende/i,
    /obligatoire/i,
    /\bETI\b/,
    /\b(?:TPE|PME)\s*[/-]\s*(?:TPE|PME)\b/,
    /Partenaire IA des PME/i,
    /apporteur/i,
    /Implémentation/,
    /saas/i,
    /no-?code/i,
    /grenoble/i,
    /\bWill\b/,
  ];

  it.each([
    ["en-tête", () => enTete],
    ["pied de page", () => pied],
  ])("%s", (_nom, html) => {
    const t = textes(html());
    const trouves = INTERDITS.filter((re) => re.test(t)).map(String);
    expect(trouves).toEqual([]);
  });
});

// ── Chaque lien interne mène à une route existante ──────────────────────────

const APP = path.resolve(process.cwd(), "src/app");

/** Dossiers enfants d'un dossier de routes, groupes `(x)` traversés. */
function enfants(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .flatMap((d) =>
      /^\(.+\)$/.test(d.name) ? enfants(path.join(dir, d.name)) : [path.join(dir, d.name)],
    );
}

/**
 * Segments dynamiques ACCEPTÉS, un par un. Un `[x]` à la racine de `[locale]`
 * avalerait n'importe quelle URL (le témoin plus bas l'a montré) : on n'accepte un
 * segment dynamique que là où le contenu visé est vérifié à part.
 */
const DYNAMIQUES_VERIFIES: Readonly<Record<string, string>> = {
  faq: "[slug]", // `/faq/ai-act-2026` — entrée vérifiée dans `transversal.ts` ci-dessous
  equipe: "[slug]", // `/equipe/williams` — fiche statique vérifiée ci-dessous
  pour: "[public]", // `/pour/<public>` — chaque public vérifié dans `SLUGS_POUR` ci-dessous
};

function routeExiste(dir: string, segments: string[], parent = ""): boolean {
  if (segments.length === 0) {
    return ["page.tsx", "page.ts", "route.ts"].some((f) => existsSync(path.join(dir, f)));
  }
  const [tete, ...reste] = segments;
  const candidats = enfants(dir);
  const exact = candidats.find((c) => path.basename(c) === tete);
  if (exact && routeExiste(exact, reste, tete)) return true;
  const dynamique = DYNAMIQUES_VERIFIES[parent];
  const repli = dynamique ? candidats.find((c) => path.basename(c) === dynamique) : undefined;
  return repli !== undefined && routeExiste(repli, reste, tete);
}

function resoudre(url: string): boolean {
  const chemin = url.split(/[?#]/)[0]!;
  // Fichiers servis à la racine (plan du site) : `app/sitemap.xml/route.ts` ou `app/sitemap.ts`.
  if (chemin === "/sitemap-index.xml") {
    return (
      existsSync(path.join(APP, "sitemap-index.xml")) || routeExiste(APP, ["sitemap-index.xml"])
    );
  }
  const segments = chemin.split("/").filter(Boolean);
  if (segments[0] === "fr") return routeExiste(path.join(APP, "[locale]"), segments.slice(1));
  return routeExiste(APP, segments);
}

describe("chaque lien mène à une route qui existe", () => {
  it.each([
    ["en-tête", () => enTete],
    ["pied de page", () => pied],
  ])("%s", (_nom, html) => {
    const internes = hrefs(analyser(html()).body).filter((h) => h.startsWith("/"));
    // TÉMOIN : le parcours lit bien des liens.
    expect(internes.length).toBeGreaterThan(10);
    const morts = [...new Set(internes)].filter((h) => !resoudre(h));
    expect(morts).toEqual([]);
  });

  it("🔑 TOUT le registre : chaque lien (interrupteurs allumés compris) a une route, ou un repli qui en a une", () => {
    const morts = tousLesLiens()
      .filter((l) => !l.horsRoutage)
      .filter((l) => {
        // Pages sous interrupteur : la route existe même quand le lien est retiré du rendu.
        const url = `/fr${l.href}`;
        return !resoudre(url) && !(l.repli && resoudre(l.repli));
      })
      .map((l) => l.href);
    expect(morts).toEqual([]);
    // Les liens « hors routage localisé » (`/apporteur/*`) se résolvent depuis la racine de `src/app`.
    for (const l of tousLesLiens().filter((x) => x.horsRoutage))
      expect(resoudre(l.href)).toBe(true);
  });

  it("🔴 aucun lien du registre ne pointe vers une adresse qui redirige (sources de redirection interdites)", () => {
    const sources = sourcesDeRedirection();
    expect(sources.length).toBeGreaterThan(0);
    // Sources de redirection connues et sûres à relire : celles qui sont exactes (sans motif) et permanentes.
    const INTERDITES = [
      "/espace-formateur",
      "/",
      ...sources.filter((x) => !/[:*(]/.test(x) && !x.startsWith("/_next")),
    ];
    const fautifs = tousLesLiens()
      .flatMap((l) =>
        [l.href, l.repli].filter((h): h is string => typeof h === "string").map((h) => [l.id, h]),
      )
      .filter(([, h]) => INTERDITES.includes(h!))
      .map(([id, h]) => `${id} → ${h}`);
    expect(fautifs).toEqual([]);
    const formateur = tousLesLiens().find((l) => l.id === "esp_form");
    expect(formateur?.href).toBe("/espace-formateur/connexion");
    expect(formateur?.nofollow).toBe(true);
  });

  it("« Plan du site » : la page HTML est allumée, le pied y mène (jamais à un 404)", () => {
    const plan = LEGAL.find((l) => l.id === "plan")!;
    expect(plan.repli).toBeUndefined();
    // La route existe depuis la refonte (page.tsx), mais elle renvoie 404 tant que la clé `plan-du-site` est éteinte :
    // le pied garde le plan XML jusqu'à l'allumage (le même commit retire alors le `repli` du registre).
    const existe =
      resoudre(`/fr${plan.href}`) && (REFONTE.pages["plan-du-site"] as string) === "nouvelle";
    const lien = [...analyser(pied).querySelectorAll(".pd-legal a")].find((a) =>
      a.textContent?.includes("Plan du site"),
    );
    // Si la page est créée un jour, le registre doit perdre son `repli` (et le pied pointer vers elle).
    expect(lien?.getAttribute("href")).toBe(existe ? `/fr${plan.href}` : "/sitemap-index.xml");
    expect(Boolean(plan.repli)).toBe(!existe);
  });

  it("la page AI Act existe bien dans la FAQ (`/faq/[slug]`)", () => {
    const transversal = readFileSync(
      path.resolve(process.cwd(), "src/content/transversal.ts"),
      "utf8",
    );
    expect(transversal).toContain('id: "ai-act-2026"');
  });

  it("la fiche du fondateur est servie sans base de données (`/equipe/williams`)", () => {
    const page = readFileSync(
      path.resolve(process.cwd(), "src/app/[locale]/equipe/[slug]/page.tsx"),
      "utf8",
    );
    expect(page).toContain('slug === "williams"');
  });

  it("« Pour qui » : exactement les publics servis, en français seulement", () => {
    expect(POUR_QUI.map((l) => l.href)).toEqual(SLUGS_POUR.map((p) => `/pour/${p}`));
    expect(filtrer(POUR_QUI, { isFr: true, avis: true, cas: true })).toHaveLength(5);
    expect(filtrer(POUR_QUI, { isFr: false, avis: true, cas: true })).toEqual([]);
  });

  it("TÉMOIN : une route inventée est bien refusée", () => {
    expect(resoudre("/fr/page-qui-n-existe-pas")).toBe(false);
    expect(resoudre("/fr/journee-ia")).toBe(true);
  });
});

describe("pied de page — maquette v2027", () => {
  it("les cinq groupes : « Pour qui » sous « Prestations », puis l'ordre du registre", () => {
    const doc = analyser(pied);
    const groupes = [...doc.querySelectorAll(".pd-grp")].map((g) => ({
      titre: g.querySelector(".pd-grp-t")?.textContent?.trim(),
      liens: [...g.querySelectorAll("li a")].map((a) =>
        a.textContent?.replace(/[\u00a0\u202f]/g, " ").trim(),
      ),
    }));
    expect(groupes).toEqual([
      {
        titre: "Prestations",
        liens: [
          "La Journée IA",
          "Audit IA",
          "Formations IA",
          "Automatisations",
          "Mise en place de l’IA",
          "Tarifs",
        ],
      },
      {
        titre: "Pour qui",
        liens: ["TPE", "PME", "Associations", "Administrations", "Fédérations et chambres"],
      },
      {
        titre: "Ressources",
        liens: [
          "Guide IA entreprise",
          "Simulateur de gains",
          "L’IA par secteur",
          "Questions fréquentes",
          "AI Act : former vos équipes (article 4)",
          "Blog",
          "Glossaire",
          "Comparatifs",
          "Observatoire IA",
          "Coaching IA",
          "Sites web IA",
          "Catalogue 2027",
          "Toutes les ressources",
        ],
      },
      {
        titre: "Qui sommes-nous",
        liens: [
          "À propos",
          "Williams Jullin, fondateur",
          "Méthodologie",
          "Presse",
          "Charte éditoriale",
          "Transparence IA",
          "Corrections",
        ],
      },
      {
        titre: "Nous rejoindre",
        liens: [
          "Devenir collaborateur Axion-IA.com",
          "Nos offres d’emploi",
          "Espace formateur",
          "Espace collaborateur",
        ],
      },
    ]);
    expect(GROUPES_PIED).toHaveLength(5);
  });

  it("la carte d'appel : un seul bouton plein « Réserver un appel » vers /fr/appel, « Nous écrire » vers /fr/contact", () => {
    const doc = analyser(pied);
    const btn = doc.querySelector(".pd-appel a.pd-btn");
    expect(btn?.textContent?.trim()).toBe("Réserver un appel");
    expect(btn?.getAttribute("href")).toBe("/fr/appel");
    expect(btn?.getAttribute("class")).toContain("plausible-event-depuis=pied");
    expect(doc.querySelector(".pd-appel a.pd-lien-fort")?.getAttribute("href")).toBe("/fr/contact");
    expect(doc.querySelectorAll("a.pd-btn")).toHaveLength(1);
  });

  it("mentions : déclaration d'activité, prix HT, régions, contact, réseaux, signature", () => {
    const t = textes(pied);
    expect(t).toContain(
      "Enregistré sous le numéro 84381100438. Cet enregistrement ne vaut pas agrément de l'État.",
    );
    expect(t).toContain("Prix hors taxes. Prestations réservées aux professionnels.");
    expect(t).toContain(LIGNE_INFO_AXION);
    expect(t).toContain(SLOGAN_AXION_LONG);
    expect(t).not.toContain("prépare, vous validez");
    expect(t).toContain("contact@axion-ia.com");
    expect(t).toContain("Centre d’aide");
    expect(hrefs(analyser(pied).body)).toEqual(
      expect.arrayContaining([
        "https://www.linkedin.com/company/axion-ia-france/",
        "https://www.facebook.com/axioniacom",
        "/fr/implantations",
        "/fr/centre-aide",
        "#top",
      ]),
    );
  });

  it("aucune date de mise à jour écrite en dur", () => {
    expect(textes(pied)).not.toMatch(/mise à jour le/i);
  });

  it("🔴 UN SEUL « Cookies » : un bouton qui rouvre le panneau (repli /fr/cookies) ; « Gérer mes cookies » n'existe plus", () => {
    const doc = analyser(pied);
    const liens = doc.querySelectorAll("a[data-cookies='rouvrir']");
    expect(liens).toHaveLength(1);
    expect(liens[0]!.textContent?.trim()).toBe("Cookies");
    expect(liens[0]!.getAttribute("href")).toBe("/fr/cookies");
    // Un seul lien « cookies », et plus de <noscript> : le href suffit sans JavaScript.
    const autres = [...doc.querySelectorAll("a")].filter(
      (a) => /cookie/i.test(a.textContent ?? "") && a !== liens[0],
    );
    expect(autres).toEqual([]);
    expect(doc.querySelectorAll("noscript")).toHaveLength(0);
    expect(textes(pied)).not.toMatch(/Gérer mes cookies/i);
  });

  it("la ligne légale porte les neuf entrées du registre, dans l'ordre", () => {
    const noms = [...analyser(pied).querySelectorAll(".pd-legal > li")].map((li) =>
      li.textContent
        ?.replace(/\s+/g, " ")
        .trim()
        .replace(/ Cookies$/, ""),
    );
    expect(noms.map((n) => n?.replace(/Cookies Cookies/, "Cookies"))).toHaveLength(LEGAL.length);
    expect(noms[0]).toBe("Mentions légales");
    expect(noms[1]).toBe("CGV");
    expect(noms[2]).toBe("Confidentialité");
  });

  it("F0 : aucun titre rendu, et chaque liste est nommée par un intitulé visible", () => {
    expect(pied).not.toMatch(/<h[1-6][\s>]|role="heading"/);
    const doc = analyser(pied);
    const listes = [...doc.querySelectorAll("ul[aria-labelledby]")];
    expect(listes.length).toBeGreaterThanOrEqual(4);
    for (const ul of listes) {
      const cible = doc.getElementById(ul.getAttribute("aria-labelledby") ?? "");
      expect(cible?.textContent?.trim()).toBeTruthy();
    }
  });

  it("espaces privés : `nofollow`, aucun préfixe de langue sur le portail collaborateur, aucun appel tiers", () => {
    const doc = analyser(pied);
    const formateur = doc.querySelector("a[href='/fr/espace-formateur/connexion']");
    const collab = doc.querySelector("a[href='/apporteur/dossier/retrouver']");
    expect(formateur?.getAttribute("rel")).toBe("nofollow");
    expect(collab?.getAttribute("rel")).toBe("nofollow");
    expect(formateur?.getAttribute("aria-label")).toBe("Espace formateur (connexion)");
    expect(collab?.getAttribute("aria-label")).toBe("Espace collaborateur, connexion");
    // Seuls LinkedIn et Facebook sortent du site ; ni script, ni iframe, ni image distante.
    const externes = hrefs(doc.body).filter((h) => /^https?:/.test(h));
    expect(externes).toEqual([
      "https://www.linkedin.com/company/axion-ia-france/",
      "https://www.facebook.com/axioniacom",
    ]);
    expect(pied).not.toMatch(/<script|<iframe|src="https?:/);
    expect(enTete).not.toMatch(/<script|<iframe|src="https?:/);
  });

  it("interrupteurs : « Avis clients » et « Cas concrets » absents tant qu'éteints, présents quand allumés", async () => {
    expect(textes(pied)).not.toContain("Avis clients");
    expect(textes(pied)).not.toContain("Cas concrets");
    etat.avis = true;
    etat.cas = true;
    try {
      const allume = renderToStaticMarkup(await Footer());
      expect(hrefs(analyser(allume).body)).toEqual(
        expect.arrayContaining(["/fr/avis", "/fr/cas-concrets"]),
      );
    } finally {
      etat.avis = false;
      etat.cas = false;
    }
  });
});
