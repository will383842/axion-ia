/**
 * Landings d'annonce, Tour France IA, QR inactif et portes formateur / apporteur (refonte 2027) : garde des valeurs
 * interdites, un seul h1, vocabulaire (« Axion-IA.com » jamais seul, rémunération « sur chaque Journée IA payée »),
 * aucun JavaScript client ajouté, interrupteurs éteints = ancienne page (mock de `@/lib/refonte/choix`).
 */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { textesDe, trouverInterdits } from "./outils/garde-valeurs";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: vi.fn(async () => true),
  avecApercu: (_id: string, m: unknown) => m,
}));
vi.mock("@/components/recrutement/landings/SuiviClicsLanding", () => ({
  SuiviClicsLanding: () => null,
}));
vi.mock("@/app/tour-france-ia/_composants/PiloteCta", () => ({ PiloteCta: () => null }));
vi.mock("@/components/espace-formateur/FormateurLoginForm", () => ({
  FormateurLoginForm: () => <form data-test="formateur" />,
}));
vi.mock("@/app/apporteur/dossier/retrouver/FormulaireRetrouver", () => ({
  FormulaireRetrouver: ({ apresEnvoi }: { apresEnvoi?: React.ReactNode }) => (
    <>
      <form data-test="apporteur" />
      <div data-test="apres-envoi">{apresEnvoi}</div>
    </>
  ),
}));

import * as annonce from "@/app/[locale]/indeed/_v2027/contenu-2027";
import { CorpsAnnonce2027 } from "@/app/[locale]/indeed/_v2027/Corps";
import { metaAnnonce2027 } from "@/app/[locale]/indeed/_v2027/meta-2027";
import * as tour from "@/app/tour-france-ia/_v2027/contenu-2027";
import { CorpsTour2027 } from "@/app/tour-france-ia/_v2027/Corps";
import * as qr from "@/app/qr/[slug]/_v2027/contenu-2027";
import { htmlQrInactif } from "@/app/qr/[slug]/_v2027/html-qr";
import * as formateur from "@/app/[locale]/espace-formateur/connexion/_v2027/contenu-2027";
import { PorteFormateur2027 } from "@/app/[locale]/espace-formateur/connexion/_v2027/PorteFormateur";
import * as apporteur from "@/app/apporteur/dossier/retrouver/_v2027/contenu-2027";
import { PorteApporteur2027 } from "@/app/apporteur/dossier/retrouver/_v2027/PorteApporteur";
import { SITE_URL } from "@/lib/seo";
import { REFONTE } from "@/lib/refonte/pages";

const RACINE = resolve(__dirname, "../../..");
const lire = (f: string) => readFileSync(resolve(RACINE, f), "utf8");

const DOSSIERS = [
  "src/app/[locale]/indeed/_v2027",
  "src/app/tour-france-ia/_v2027",
  "src/app/qr/[slug]/_v2027",
  "src/app/[locale]/espace-formateur/connexion/_v2027",
  "src/app/apporteur/dossier/retrouver/_v2027",
];
const FICHIERS = [
  "src/app/[locale]/indeed/_v2027/contenu-2027.ts",
  "src/app/[locale]/indeed/_v2027/Corps.tsx",
  "src/app/[locale]/indeed/_v2027/meta-2027.ts",
  "src/app/[locale]/indeed/_v2027/PageAnnonce.tsx",
  "src/app/tour-france-ia/_v2027/contenu-2027.ts",
  "src/app/tour-france-ia/_v2027/Corps.tsx",
  "src/app/qr/[slug]/_v2027/contenu-2027.ts",
  "src/app/qr/[slug]/_v2027/PageQrInactif.tsx",
  "src/app/qr/[slug]/_v2027/html-qr.tsx",
  "src/components/pages-2027/portes/CartePorte2027.tsx",
  "src/app/[locale]/espace-formateur/connexion/_v2027/PorteFormateur.tsx",
  "src/app/apporteur/dossier/retrouver/_v2027/PorteApporteur.tsx",
];

/** Interdits propres à ce lot, en plus du registre commun. */
const INTERDITS_LOT: ReadonlyArray<[string, RegExp]> = [
  ["Qualiopi", /qualiopi/i],
  ["certifié", /certifi/i],
  ["tri des candidatures", /tri des candidatures/i],
  ["Axion-IA seul", /Axion-IA(?!\.com)/],
  ["offert / garanti", /offert|garanti/i],
  ["Grenoble", /grenoble/i],
];

const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");

function pages(): Array<[string, string]> {
  return [
    ["indeed", renderToStaticMarkup(CorpsAnnonce2027({ source: "indeed" }))],
    ["leboncoin", renderToStaticMarkup(CorpsAnnonce2027({ source: "leboncoin" }))],
    ["tour", renderToStaticMarkup(CorpsTour2027({}))],
    ["qr", htmlQrInactif("affiche-1")],
    ["porte formateur", renderToStaticMarkup(PorteFormateur2027({ erreur: "session" }))],
    ["porte apporteur", renderToStaticMarkup(PorteApporteur2027({ deconnecte: true }))],
  ];
}

describe("interrupteurs", () => {
  it("les annonces (lot 5), les portes formateur (lot 10) et apporteur (lot 11) et le QR inactif (lot 12) sont allumés, le Tour reste éteint", () => {
    expect(REFONTE.pages["landing-annonce"]).toBe("nouvelle");
    expect(REFONTE.pages["porte-formateur"]).toBe("nouvelle");
    expect(REFONTE.pages["porte-apporteur"]).toBe("nouvelle");
    expect(REFONTE.pages["landing-qr"]).toBe("nouvelle");
    expect(REFONTE.pages["landing-tour"]).toBe("ancienne");
  });

  it("la clé « landing » n'est lue par aucune route : elle reste éteinte tant qu'aucune page ne la porte", () => {
    expect(REFONTE.pages.landing).toBe("ancienne");
    const lecteurs = readdirSync(resolve(RACINE, "src"), { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f) && !/__tests__|\.(?:spec|test)\./.test(f))
      .filter((f) =>
        /(?:pageNouvelle|avecApercu)\(\s*["']landing["']|REFONTE\.pages(?:\.landing\b|\[["']landing["']\])|\bcle=["']landing["']/.test(
          lire(`src/${f}`),
        ),
      );
    expect(lecteurs).toEqual([]);
  });

  it("chaque route branche le nouveau corps APRÈS pageNouvelle (ancien code gardé)", () => {
    for (const [f, cle] of [
      ["src/app/[locale]/indeed/page.tsx", "landing-annonce"],
      ["src/app/[locale]/leboncoin/page.tsx", "landing-annonce"],
      ["src/app/tour-france-ia/page.tsx", "landing-tour"],
      ["src/app/qr/[slug]/route.ts", "landing-qr"],
      ["src/app/[locale]/espace-formateur/connexion/page.tsx", "porte-formateur"],
      ["src/app/apporteur/dossier/retrouver/page.tsx", "porte-apporteur"],
    ] as const) {
      const src = lire(f);
      expect(src, f).toContain(`pageNouvelle("${cle}"`);
      expect(src, f).toMatch(/await import\("[^"]*_v2027/);
    }
    expect(lire("src/app/qr/[slug]/route.ts")).toContain("QR code introuvable ou désactivé.");
    expect(lire("src/app/qr/[slug]/route.ts")).toContain("status: 404");
  });
});

describe("textes", () => {
  it("aucune valeur interdite dans les chaînes de contenu", () => {
    const toutes = [annonce, tour, qr, formateur, apporteur].flatMap((m) =>
      textesDe(Object.fromEntries(Object.entries(m).filter(([, v]) => typeof v !== "function"))),
    );
    expect(toutes.length).toBeGreaterThan(60);
    for (const c of toutes) {
      expect(trouverInterdits(c), c).toEqual([]);
      for (const [nom, motif] of INTERDITS_LOT) expect(motif.test(c), `${nom} : ${c}`).toBe(false);
    }
  });

  it("le HTML rendu respecte les mêmes règles, un seul h1, texte courant lisible", () => {
    for (const [nom, html] of pages()) {
      expect(html.match(/<h1[\s>]/g) ?? [], nom).toHaveLength(1);
      const t = texteDe(html);
      expect(trouverInterdits(t), nom).toEqual([]);
      for (const [motif, re] of INTERDITS_LOT) expect(re.test(t), `${nom} : ${motif}`).toBe(false);
    }
  });

  it("la rémunération des apporteurs se dit toujours « sur chaque Journée IA payée », sans montant", () => {
    for (const source of ["indeed", "leboncoin"] as const) {
      const t = texteDe(renderToStaticMarkup(CorpsAnnonce2027({ source })));
      expect(t).toContain("sur chaque Journée IA payée");
      expect(t).not.toMatch(/\d\s?(?:€|euros)|\d\s?%/);
    }
  });

  it("les landings d'annonce restent hors du crawl : noindex, follow, titre absolu", () => {
    for (const source of ["indeed", "leboncoin"] as const) {
      const m = metaAnnonce2027(source);
      expect(m.robots).toEqual({ index: false, follow: true });
      expect(m.title).toEqual({ absolute: expect.stringMatching(/Axion-IA\.com$/) });
      expect(String(m.description).length).toBeLessThanOrEqual(160);
    }
  });

  it("la page QR inactive est un document noindex, sans montant ni script exécutable", () => {
    const html = htmlQrInactif("affiche-1");
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain('name="robots" content="noindex, nofollow"');
    expect(html).not.toMatch(/<script(?! type="application\/ld\+json">)/);
    expect(html).toContain("plus actif");
    expect(html).toContain(`<link rel="canonical" href="${SITE_URL}/qr/affiche-1"/>`);
    const ld = JSON.parse(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "null",
    );
    expect(ld["@graph"][0]).toMatchObject({
      "@type": "WebPage",
      url: `${SITE_URL}/qr/affiche-1`,
    });
  });

  it("page QR : l'adresse demandée ne peut rien injecter dans le document", () => {
    const html = htmlQrInactif(`"></script><img src=x onerror=alert(1)>`);
    // Une seule image : le logo. Celle de l'adresse piégée n'entre jamais.
    expect(html.match(/<img\b/g)).toHaveLength(1);
    expect(html).not.toContain("<img src=x");
    expect(html.match(/<\/script>/g)).toHaveLength(1);
  });

  it("page QR (sans globals.css) : box-sizing posé, et chaque couleur égale au jeton de globals.css", () => {
    const css = lire("public/refonte/pages/landing-qr.css");
    expect(htmlQrInactif("a")).toContain("/refonte/pages/landing-qr.css");
    expect(css).toContain("box-sizing: border-box");
    const jetons = [...css.matchAll(/(--color-[\w-]+): (#[0-9a-f]{6});/g)];
    expect(jetons.length).toBeGreaterThan(5);
    const globals = lire("src/app/globals.css");
    for (const [, nom, valeur] of jetons) expect(globals, nom).toContain(`${nom}: ${valeur};`);
  });

  it("les portes montrent le formulaire existant et leurs messages d'état", () => {
    const f = renderToStaticMarkup(PorteFormateur2027({ erreur: "lien_invalide" }));
    expect(f).toContain('data-test="formateur"');
    expect(texteDe(f)).toContain("invalide ou a expiré");
    const sans = renderToStaticMarkup(PorteFormateur2027({}));
    // La feuille est écrite dans le HTML (`<style>`) : seul le balisage est contrôlé.
    expect(sans.replace(/<style[\s\S]*?<\/style>/g, "")).not.toContain("lp-alerte");
    const a = renderToStaticMarkup(PorteApporteur2027({ deconnecte: false }));
    expect(a).toContain('data-test="apporteur"');
    expect(a.replace(/<style[\s\S]*?<\/style>/g, "")).not.toContain("lp-alerte");
  });
});

describe("porte apporteur : rien de l'ancienne page n'est perdu", () => {
  const rendre = (deconnecte: boolean) => renderToStaticMarkup(PorteApporteur2027({ deconnecte }));

  it("la marque en tête mène à l'accueil, à qui s'adresse la page, adresse d'aide cliquable", () => {
    const html = rendre(false);
    expect(html).toMatch(
      /<header[^>]*>[\s\S]*?<a [^>]*href="\/fr"[\s\S]*?alt="Axion-IA\.com, accueil"/,
    );
    expect(html.match(/<main[\s>]/g)).toHaveLength(1);
    const t = texteDe(html);
    expect(t).toContain("Vous êtes apporteur d’affaires du réseau Axion-IA.com");
    expect(t).toContain("vous ne retrouvez plus le lien de votre espace");
    expect(html).toContain('href="mailto:contact@axion-ia.com"');
  });

  it("après l'envoi : « Pas de message ? », indésirables, renvoyer le lien, nous écrire", () => {
    const apres = rendre(false).split('data-test="apres-envoi"')[1] ?? "";
    for (const m of ["Pas de message ?", "indésirables", "Renvoyer le lien", "Nous écrire"])
      expect(apres).toContain(m);
    expect(apres).toContain('href="/apporteur/dossier/retrouver"');
  });

  it("après une déconnexion : message d'état et titre de reconnexion ; sinon ni l'un ni l'autre", () => {
    const oui = rendre(true);
    expect(oui).toMatch(
      /role="status"[^>]*>Vous êtes déconnecté\. Le lien que vous utilisiez ne fonctionne plus\./,
    );
    expect(texteDe(oui)).toContain("Recevoir mon lien de connexion");
    const non = texteDe(rendre(false));
    expect(non).toContain("Retrouver mon espace");
    expect(non).not.toContain("Vous êtes déconnecté");
    expect(non).not.toContain("Recevoir mon lien de connexion");
  });
});

describe("technique", () => {
  it("aucun « use client » ajouté, aucun montant tapé, aucune couleur en dur", () => {
    for (const f of FICHIERS) {
      const src = lire(f);
      expect(src, f).not.toMatch(/["']use client["']/);
    }
    for (const feuille of [
      "landings-portes",
      "landing-indeed",
      "landing-leboncoin",
      "landing-tour",
    ]) {
      const css = lire(`public/refonte/pages/${feuille}.css`);
      expect(css, feuille).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    }
    expect(DOSSIERS.length).toBe(5);
  });

  it("annonces : deux pages distinctes, boutons suivis (`a.btn` dans `.lp-app`), emplacements gardés", () => {
    const indeed = renderToStaticMarkup(CorpsAnnonce2027({ source: "indeed" }));
    const leboncoin = renderToStaticMarkup(CorpsAnnonce2027({ source: "leboncoin" }));
    expect(indeed).toContain("li-hero");
    expect(leboncoin).toContain("lb-hero");
    for (const html of [indeed, leboncoin]) {
      const boutons = html.match(/<a [^>]*class="[^"]*\bbtn\b[^"]*"[^>]*>/g) ?? [];
      expect(boutons).toHaveLength(2);
      for (const b of boutons) expect(b).toMatch(/\blp-app\b/);
      expect(html).toContain("depuis=annonce-haut");
      expect(html).toContain('depuis=annonce"');
      expect(html).not.toMatch(/parrain/i);
    }
  });

  it("le Tour garde les emplacements mesurés et la mesure des utm", () => {
    const html = renderToStaticMarkup(CorpsTour2027({}));
    expect(html).toContain("depuis=tdf-heros");
    expect(html).toContain("depuis=tdf-final");
    expect(html).toContain("depuis=tdf-collant");
    expect(html.match(/data-tdf-cta/g)).toHaveLength(3);
    // La carte est celle du site, réutilisée : le dossier `carte-france` n'est pas recopié dans la page.
    expect(lire("src/app/tour-france-ia/_v2027/visuels.tsx")).toContain(
      'from "@/components/carte-france/CarteFranceUnique"',
    );
    expect(html).toContain('"@type":"FAQPage"');
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).not.toContain('"@type":"HowTo"');
  });
});
