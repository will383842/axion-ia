/**
 * B4 · données personnelles (désabonnement, mes données + export, opposition au vivier) en v2027 : clés éteintes,
 * branchement après `pageNouvelle`, un seul h1, garde-valeurs, aucun JavaScript client ajouté, formulaire et
 * action du désabonnement inchangés, CSS sans couleur en dur.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { trouverInterdits } from "./outils/garde-valeurs";

vi.mock("@/app/[locale]/mes-donnees/export/GdprExportClient", () => ({
  GdprExportClient: () => <div data-test="export-client" />,
}));
vi.mock("../../../src/app/[locale]/mes-donnees/export/GdprExportClient", () => ({
  GdprExportClient: () => <div data-test="export-client" />,
}));

import { Desabonnement2027 } from "@/app/[locale]/desabonnement/_v2027/Desabonnement2027";
import { MesDonnees2027 } from "@/app/[locale]/mes-donnees/_v2027/MesDonnees2027";
import { Export2027 } from "@/app/[locale]/mes-donnees/export/_v2027/Export2027";
import { Vivier2027 } from "@/app/[locale]/vivier-opposition/_v2027/Vivier2027";
import { REFONTE } from "@/lib/refonte/pages";

const RACINE = resolve(__dirname, "../../..");
const lire = (f: string) => readFileSync(resolve(RACINE, f), "utf8");

const INTERDITS_LOT: ReadonlyArray<[string, RegExp]> = [
  ["Qualiopi", /qualiopi/i],
  ["certifié", /certifi/i],
  ["Axion-IA seul", /Axion-IA(?!\.com)/],
  ["offert / garanti", /offert|garanti/i],
  ["Grenoble", /grenoble/i],
  ["jours ouvrés", /jours ouvr/i],
];

const texteDe = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

const echec = { titre: "Ce lien a expiré.", detail: "Écrivez-nous." };

function pages(): Array<[string, string]> {
  const bandeau = { ok: false, title: "Lien invalide.", desc: "Écrivez-nous." };
  return [
    [
      "desabo jeton",
      renderToStaticMarkup(
        <Desabonnement2027 bandeau={null} hasToken status={undefined} estOpposition={false} />,
      ),
    ],
    [
      "desabo opposition",
      renderToStaticMarkup(
        <Desabonnement2027 bandeau={null} hasToken status={undefined} estOpposition />,
      ),
    ],
    [
      "desabo échec",
      renderToStaticMarkup(
        <Desabonnement2027
          bandeau={bandeau}
          hasToken={false}
          status="fail"
          estOpposition={false}
        />,
      ),
    ],
    ["mes données", renderToStaticMarkup(<MesDonnees2027 />)],
    ["export", renderToStaticMarkup(<Export2027 />)],
    ["vivier ok", renderToStaticMarkup(<Vivier2027 ok dejaOppose={false} echec={echec} />)],
    ["vivier ko", renderToStaticMarkup(<Vivier2027 ok={false} dejaOppose={false} echec={echec} />)],
  ];
}

describe("interrupteurs", () => {
  it("les trois clés sont posées et allumées (allumage des pages à jeton)", () => {
    for (const k of ["desabonnement", "mes-donnees", "vivier-opposition"] as const)
      expect(REFONTE.pages[k]).toBe("nouvelle");
  });

  it("chaque page branche le nouveau corps APRÈS pageNouvelle (ancien code gardé)", () => {
    for (const [f, cle] of [
      ["src/app/[locale]/desabonnement/page.tsx", "desabonnement"],
      ["src/app/[locale]/mes-donnees/page.tsx", "mes-donnees"],
      ["src/app/[locale]/mes-donnees/export/page.tsx", "mes-donnees"],
      ["src/app/[locale]/vivier-opposition/page.tsx", "vivier-opposition"],
    ] as const) {
      const src = lire(f);
      expect(src, f).toContain(`pageNouvelle("${cle}"`);
      expect(src, f).toMatch(/await import\("\.\/_v2027/);
    }
  });
});

describe("rendu", () => {
  it("un seul h1, aucune valeur interdite", () => {
    for (const [nom, html] of pages()) {
      expect(html.match(/<h1[\s>]/g) ?? [], nom).toHaveLength(1);
      const t = texteDe(html);
      expect(trouverInterdits(t), nom).toEqual([]);
      for (const [m, re] of INTERDITS_LOT) expect(re.test(t), `${nom} : ${m}`).toBe(false);
    }
  });

  it("le désabonnement garde son action, sa méthode et aucun jeton dans la page", () => {
    const html = pages()[0]![1];
    expect(html).toContain('action="/api/unsubscribe"');
    expect(html).toContain('method="POST"');
    expect(html).not.toMatch(/name="token"|token=/);
    expect(texteDe(pages()[1]![1])).toContain("Ne plus être sollicité");
  });

  it("le bouton de désabonnement n'est dans aucune classe masquée au téléphone", () => {
    const css = lire("public/refonte/pages/legal.css");
    for (const [nom, html] of pages().slice(0, 2)) {
      const avant = html.slice(0, html.indexOf('action="/api/unsubscribe"'));
      const conteneur = avant.match(/<div class="([^"]+)"><form[^>]*$/)?.[1];
      expect(conteneur, nom).toBe("l-gestes");
    }
    expect(css).toContain(".p27 .l-gestes { margin-top");
    expect(css).not.toMatch(/\.l-gestes[^{]*\{[^}]*display:\s*none/);
  });

  it("après une réussite, la page ne réclame plus de lien de désabonnement", () => {
    const rendu = (ok: boolean) =>
      renderToStaticMarkup(
        <Desabonnement2027
          bandeau={{ ok, title: "Résultat", desc: "Texte." }}
          hasToken={false}
          status={ok ? "ok" : "fail"}
          estOpposition={false}
        />,
      );
    expect(rendu(true)).not.toContain("Cette page nécessite un lien");
    expect(rendu(false)).toContain("Cette page nécessite un lien");
  });

  it("l'export garde le composant existant", () => {
    expect(pages()[4]![1]).toContain('data-test="export-client"');
  });

  it("les états d'erreur sont des alertes, les réussites des statuts", () => {
    expect(pages()[2]![1]).toContain('role="alert"');
    expect(pages()[5]![1]).toContain('role="status"');
  });
});

describe("technique", () => {
  it("aucun « use client » ajouté, aucune couleur en dur", () => {
    for (const f of [
      "src/components/pages-2027/donnees/GabaritDonnees.tsx",
      "src/app/[locale]/desabonnement/_v2027/Desabonnement2027.tsx",
      "src/app/[locale]/mes-donnees/_v2027/MesDonnees2027.tsx",
      "src/app/[locale]/mes-donnees/export/_v2027/Export2027.tsx",
      "src/app/[locale]/vivier-opposition/_v2027/Vivier2027.tsx",
    ])
      expect(lire(f), f).not.toMatch(/["']use client["']/);
    expect(lire("public/refonte/pages/donnees-privees.css")).not.toMatch(
      /#[0-9a-fA-F]{3,8}\b|rgba?\(/,
    );
  });
});
