/**
 * Une feuille de PAGE n'est écrite qu'UNE fois par page.
 *
 * Depuis que la feuille de page est un `<style data-feuille>` ordinaire (démonté avec la page, cf.
 * `src/components/pages-2027/socle/feuille-en-ligne.tsx`), React ne la dédoublonne plus : un composant posé deux fois,
 * ou deux composants qui partagent une feuille, l'écrivaient en entier à chaque fois (`maillage.css` deux fois sur les
 * briques de mise en place et les niveaux d'audit ; `partenaires.css`, 7 Ko, une fois par encart).
 * Règle : la page écrit la feuille une fois, avant le premier composant, et passe `feuille={false}` aux composants.
 * Par défaut, un composant posé seul écrit encore sa feuille (il ne peut pas s'afficher sans style).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Chassis } from "@/components/espace-ressources/v2027/Chassis";
import {
  Actions2027,
  FeuilleMaillage2027,
  Maillage2027,
} from "@/components/pages-2027/maillage/Maillage2027";
import { EncartSystemeIo } from "@/components/partenaires/EncartSystemeIo";
import {
  BarreParrainage,
  EncartParrainage,
  FeuillePartenaires,
  FinParrainage,
} from "@/components/partenaires/EncartsParrainage";
import { doublons, feuillesDe } from "./outils/eteint-allume";

const MAILLAGE = "/refonte/pages/maillage.css";
const PARTENAIRES = "/refonte/pages/partenaires.css";
const NOW = new Date("2026-12-20T12:00:00Z");
const feuilles = (n: ReactElement): string[] => feuillesDe(renderToStaticMarkup(n));
/** Le balisage sans les feuilles : sert à prouver que `feuille={false}` ne change rien d'autre. */
const sansFeuilles = (n: ReactElement): string =>
  renderToStaticMarkup(n).replace(/<style\b[\s\S]*?<\/style>/g, "");

const ACTIONS = [{ nom: "Un échange", libelle: "Décrire mon besoin", href: "/fr/contact" }];
const TERMES = [{ slug: "agent-ia", term: "Agent IA" }];
const TITRE = { avant: "Passer à ", accent: "l’action" };

describe("maillage.css", () => {
  it("posé seul, chaque composant écrit sa feuille, avant sa section", () => {
    const actions = renderToStaticMarkup(<Actions2027 id="a" titre={TITRE} actions={ACTIONS} />);
    const maillage = renderToStaticMarkup(<Maillage2027 termes={TERMES} />);
    for (const html of [actions, maillage]) {
      expect(feuillesDe(html)).toEqual([MAILLAGE]);
      expect(html.indexOf("<style")).toBeLessThan(html.indexOf("<section"));
    }
  });

  it("les deux dans une page : une seule feuille, écrite avant le premier, même balisage", () => {
    const page = (
      <>
        <FeuilleMaillage2027 />
        <Actions2027 feuille={false} id="a" titre={TITRE} actions={ACTIONS} />
        <Maillage2027 feuille={false} termes={TERMES} />
      </>
    );
    const html = renderToStaticMarkup(page);
    expect(feuillesDe(html)).toEqual([MAILLAGE]);
    expect(html.indexOf("<style")).toBeLessThan(html.indexOf("<section"));
    expect(sansFeuilles(page)).toBe(
      sansFeuilles(
        <>
          <Actions2027 id="a" titre={TITRE} actions={ACTIONS} />
          <Maillage2027 termes={TERMES} />
        </>,
      ),
    );
  });

  it("un bloc vide ne rend rien, feuille comprise", () => {
    expect(renderToStaticMarkup(<Actions2027 id="a" titre={TITRE} actions={[]} />)).toBe("");
    expect(renderToStaticMarkup(<Maillage2027 />)).toBe("");
  });

  it("toute page qui pose Actions2027 ET Maillage2027 écrit la feuille une fois et la coupe dans les deux", () => {
    const fautes: string[] = [];
    const parcourir = (dossier: string): void => {
      for (const nom of readdirSync(dossier)) {
        const chemin = join(dossier, nom);
        if (statSync(chemin).isDirectory()) {
          if (nom !== "__tests__" && nom !== "node_modules") parcourir(chemin);
          continue;
        }
        if (!nom.endsWith(".tsx") || /\.(?:spec|test)\.tsx$/.test(nom)) continue;
        const source = readFileSync(chemin, "utf8");
        const blocs = [...source.matchAll(/<(Actions2027|Maillage2027)\b([\s\S]*?)\/>/g)];
        if (blocs.length < 2) continue;
        const coupes = blocs.every((b) => /\bfeuille=\{false\}/.test(b[2] ?? ""));
        const uneFeuille = (source.match(/<FeuilleMaillage2027\s*\/>/g) ?? []).length === 1;
        const avant =
          source.indexOf("<FeuilleMaillage2027") !== -1 &&
          source.indexOf("<FeuilleMaillage2027") < (blocs[0]?.index ?? -1);
        if (!coupes || !uneFeuille || !avant)
          fautes.push(relative(process.cwd(), chemin).replace(/\\/g, "/"));
      }
    };
    parcourir(join(process.cwd(), "src", "app"));
    parcourir(join(process.cwd(), "src", "components"));
    expect(fautes).toEqual([]);
  });
});

describe("partenaires.css", () => {
  const encarts = (feuille: boolean): ReactElement => (
    <>
      <EncartParrainage maintenant={NOW} feuille={feuille} />
      <EncartSystemeIo maintenant={NOW} feuille={feuille} />
      <FinParrainage maintenant={NOW} feuille={feuille} />
      <BarreParrainage maintenant={NOW} feuille={feuille} />
    </>
  );

  it("posé seul, chaque encart écrit sa feuille", () => {
    expect(feuilles(<EncartParrainage maintenant={NOW} />)).toEqual([PARTENAIRES]);
    expect(feuilles(<EncartSystemeIo maintenant={NOW} />)).toEqual([PARTENAIRES]);
    expect(feuilles(<FinParrainage maintenant={NOW} />)).toEqual([PARTENAIRES]);
    expect(feuilles(<BarreParrainage maintenant={NOW} />)).toEqual([PARTENAIRES]);
  });

  it("quatre encarts dans une page : une seule feuille, écrite avant le premier, même balisage", () => {
    const page = (
      <>
        <FeuillePartenaires />
        {encarts(false)}
      </>
    );
    const html = renderToStaticMarkup(page);
    expect(feuillesDe(html)).toEqual([PARTENAIRES]);
    expect(html.startsWith("<style")).toBe(true);
    // Témoin : sans la règle, la même feuille est écrite quatre fois.
    expect(feuilles(encarts(true))).toEqual([PARTENAIRES, PARTENAIRES, PARTENAIRES, PARTENAIRES]);
    expect(sansFeuilles(page)).toBe(sansFeuilles(encarts(true)));
  });
});

describe("châssis des espaces connectés", () => {
  const rendu = (feuillesEnPlus?: string[]): string[] =>
    feuilles(
      <Chassis cle="espace-ressources" libelle="Mon espace" feuillesEnPlus={feuillesEnPlus ?? []}>
        <p>Contenu</p>
      </Chassis>,
    );

  it("la feuille du châssis d'abord, puis les feuilles en plus dans l'ordre donné, puis celle des scènes", () => {
    expect(rendu()).toEqual([
      "/refonte/pages/espaces-connectes.css",
      "/refonte/pages/pages-usage.css",
    ]);
    expect(rendu(["ressources-attestation"])).toEqual([
      "/refonte/pages/espaces-connectes.css",
      "/refonte/pages/ressources-attestation.css",
      "/refonte/pages/pages-usage.css",
    ]);
  });

  it("une feuille demandée deux fois, ou celle du châssis redemandée, n'est écrite qu'une fois", () => {
    const f = rendu([
      "ressources-attestation",
      "espaces-connectes",
      "portail",
      "ressources-attestation",
    ]);
    expect(doublons(f)).toEqual([]);
    expect(f).toEqual([
      "/refonte/pages/espaces-connectes.css",
      "/refonte/pages/ressources-attestation.css",
      "/refonte/pages/portail.css",
      "/refonte/pages/pages-usage.css",
    ]);
  });
});
