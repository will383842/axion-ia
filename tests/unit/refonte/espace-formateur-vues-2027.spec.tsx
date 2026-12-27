/**
 * Vues v2027 de l'espace formateur (une idée visuelle par page) : feuilles sans couleur en dur et cloisonnées sous
 * `.p27`, pages branchées derrière l'interrupteur par import à la demande, aucun JavaScript client ajouté, aucun
 * `<main>` en double, et deux vues rendues avec des données factices (aucun montant inventé : ce qui entre ressort).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Suivi2027 } from "@/app/[locale]/espace-formateur/seances/[id]/_v2027/Suivi";
import { Formations2027 } from "@/app/[locale]/espace-formateur/sessions/_v2027/Formations";

const RACINE = resolve(__dirname, "../../..");
const ESPACE = "src/app/[locale]/espace-formateur";
const lire = (f: string) => readFileSync(resolve(RACINE, f), "utf8");
const sansCommentaires = (c: string) => c.replace(/\/\*[\s\S]*?\*\//g, "");

const FEUILLES = [
  "formateur-commun",
  "formateur-a-faire",
  "formateur-formations",
  "formateur-formation",
  "formateur-suivis",
  "formateur-suivi",
  "formateur-honoraires",
  "formateur-dossier",
  "formateur-mission",
  "formateur-mission-accueil",
  "formateur-porte",
];

/** Page, vue chargée à la demande, clé lue. */
const PAGES: ReadonlyArray<[string, string, string]> = [
  ["page.tsx", "./_v2027/AFaire", "espace-formateur"],
  ["page.tsx", "./_v2027/MissionAccueil", "espace-formateur"],
  ["sessions/page.tsx", "./_v2027/Formations", "espace-formateur"],
  ["sessions/[id]/page.tsx", "./_v2027/Formation", "espace-formateur"],
  ["seances/page.tsx", "./_v2027/Suivis", "espace-formateur"],
  ["seances/[id]/page.tsx", "./_v2027/Suivi", "espace-formateur"],
  ["remuneration/page.tsx", "./_v2027/Honoraires", "espace-formateur"],
  ["dossier/page.tsx", "./_v2027/Dossier", "espace-formateur"],
  ["mission/[token]/page.tsx", "./_v2027/Mission", "espace-formateur"],
  ["connexion/page.tsx", "./_v2027/PorteFormateur", "porte-formateur"],
];

function vues(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : vues(p);
    return p.includes("_v2027") && /\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe("feuilles des vues v2027", () => {
  it("suivi : à 320 px, une étape du fil par ligne (la page débordait de 3 px)", () => {
    expect(lire("public/refonte/pages/formateur-suivi.css")).toMatch(
      /@media \(max-width: 379px\) \{\s*\.p27 \.fd \.fd-fil \{\s*grid-template-columns: minmax\(0, 1fr\);/,
    );
  });

  it("fin de formation : bouton brique en pilule, contour des choix à 3:1", () => {
    const css = lire("public/refonte/pages/formateur-formation.css");
    expect(css).toMatch(
      /button\.efb-envoi:not\(\.efb-contour\) \{[^}]*border-radius: var\(--radius-pill\);\s*background: var\(--color-terracotta\);/,
    );
    expect(css).toMatch(
      /input\.peer:not\(:checked\) \+ span \{\s*border-color: var\(--color-border-field\)/,
    );
  });

  it.each(FEUILLES)("%s : aucun hex, aucun rgb, toutes les règles sous .p27", (nom) => {
    const css = sansCommentaires(lire(`public/refonte/pages/${nom}.css`));
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    // Aucun bleu, aucune couleur de marque hors charte : seuls des jetons de globals.css.
    expect(css).not.toMatch(/--color-primary|--color-info|--color-accent-/);
    const selecteurs = [...css.matchAll(/(?:^|[}{])\s*([^{}@%]+)\{/g)]
      .map((m) => m[1]!.trim())
      .filter((s) => s !== "" && !/^(from|to)$/.test(s));
    expect(selecteurs.length).toBeGreaterThan(5);
    for (const bloc of selecteurs) {
      for (const s of bloc.split(/,(?![^()]*\))/)) expect(s.trim(), s).toMatch(/^\.p27\b/);
    }
  });

  it("toute animation est sous prefers-reduced-motion: no-preference", () => {
    for (const nom of FEUILLES) {
      const css = sansCommentaires(lire(`public/refonte/pages/${nom}.css`));
      const hors = css.replace(
        /@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}\n/g,
        "",
      );
      expect(hors, nom).not.toMatch(/\banimation(-name|-timeline)?\s*:/);
    }
  });
});

describe("branchement des pages", () => {
  it.each(PAGES)("%s charge %s à la demande, après pageNouvelle", (page, vue, cle) => {
    const src = lire(`${ESPACE}/${page}`);
    expect(src).toContain(`pageNouvelle("${cle}"`);
    expect(src).toContain(`await import("${vue}")`);
    // L'ancien rendu reste dans la page : clé éteinte, rien ne change.
    expect(src.length).toBeGreaterThan(1500);
  });

  it("aucune vue n'est un module client, aucune n'ouvre un <main> (le layout du site en porte déjà un)", () => {
    const fichiers = vues(resolve(RACINE, ESPACE));
    expect(fichiers.length).toBeGreaterThanOrEqual(11);
    for (const f of fichiers) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(/^["']use client["']/m);
      expect(src.replace(/\{\/\*[\s\S]*?\*\/\}/g, ""), f).not.toMatch(/<main[\s>]/);
    }
  });

  it("les deux clés sont allumées ensemble (lot 10)", async () => {
    const { REFONTE } = await import("@/lib/refonte/pages");
    expect(REFONTE.pages["espace-formateur"]).toBe("nouvelle");
    expect(REFONTE.pages["porte-formateur"]).toBe("nouvelle");
  });
});

describe("rendu de deux vues", () => {
  it("« Mes formations » : un h1, le décompte, chaque formation liée à sa fiche", () => {
    const html = renderToStaticMarkup(
      <Formations2027
        sessions={
          [
            {
              id: "s1",
              numero: "S-1",
              titreSession: "Formation A",
              statut: "planifiee",
              modalite: "presentiel",
              dateDebut: new Date("2027-02-04T08:00:00Z"),
              dateFin: new Date("2027-02-04T16:00:00Z"),
              lieuVille: "Lyon",
              role: "principal",
              nbInscrits: 8,
            },
          ] as never
        }
      />,
    );
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain('aria-label="1 formation"');
    expect(html).toContain('href="/fr/espace-formateur/sessions/s1"');
    expect(html).toContain("8 inscrits");
    expect(html).toContain("formateur-formations.css");
    expect(html).not.toMatch(/<main[\s>]/);
  });

  it("« Mes formations » vide : l'état vide est écrit", () => {
    const html = renderToStaticMarkup(<Formations2027 sessions={[] as never} />);
    expect(html).toContain("Aucune formation collective ne vous est affectée pour le moment.");
  });

  it("fiche de suivi : cinq livrables, l'éditeur rendu tel quel", () => {
    const html = renderToStaticMarkup(
      <Suivi2027
        titre="Accompagnement"
        beneficiaireNom="Karim Haddad"
        beneficiaireEntreprise={null}
        dateLisible="9 décembre 2026"
        etapes={{
          cartographie: true,
          optimisations: 2,
          plan: false,
          comptesRendus: 0,
          journaux: 0,
        }}
      >
        <div data-editeur="" />
      </Suivi2027>,
    );
    expect(html.match(/class="fd-etape( fd-etape--fait)?"/g)).toHaveLength(5);
    expect(html.match(/class="fd-etape fd-etape--fait"/g)).toHaveLength(2);
    expect(html).toContain('<div data-editeur=""></div>');
    expect(html).toContain("KH");
  });
});
