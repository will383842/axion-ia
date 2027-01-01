/**
 * REFONTE-516 : l'espace stagiaire a le cadre de l'espace client. Barre latérale à partir de 861 px (donc à 1024),
 * onglets du bas en dessous (donc à 390), mêmes entrées, une seule active, déconnexion atteignable aux deux tailles.
 * La mesure à l'écran est faite par `tests/e2e/qualiopi/parcours/06-stagiaire-mobile.spec.ts` ; ici, le balisage et
 * les règles qui le basculent.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import { ChassisStagiaire, type EntreeNav } from "@/app/[locale]/portail/_v2027/pieces";

const lire = (f: string) => readFileSync(resolve(process.cwd(), f), "utf8");
const barre = lire("public/refonte/pages/chassis-barre.css").replace(/\/\*[\s\S]*?\*\//g, "");
const portail = lire("public/refonte/pages/portail.css").replace(/\/\*[\s\S]*?\*\//g, "");

/** Règles posées hors de toute requête de média (le téléphone d'abord), puis dans `min-width:861px`. */
const base = barre.slice(0, barre.indexOf("@media"));
const ordinateur = [...barre.matchAll(/@media \(min-width:861px\)\{\n([\s\S]*?)\n\}/g)]
  .map((m) => m[1])
  .join("\n");

const NAVIGATION: EntreeNav[] = [
  { cle: "accueil", href: "/a", libelle: "À faire", court: "À faire", icone: "home" },
  { cle: "formations", href: "/f", libelle: "Mes formations", court: "Formations", icone: "cal" },
  { cle: "documents", href: "/d", libelle: "Mes documents", court: "Documents", icone: "doc" },
  {
    cle: "supports",
    href: "/s",
    libelle: "Mes supports",
    court: "Supports",
    icone: "book",
    onglet: false,
  },
  { cle: "compte", href: "/c", libelle: "Mon compte", court: "Compte", icone: "user" },
];

const rendre = (actif: string, actifOnglet?: string) =>
  renderToStaticMarkup(
    <ChassisStagiaire
      navigation={NAVIGATION}
      actif={actif}
      {...(actifOnglet ? { actifOnglet } : {})}
      nom="Prénom Nom"
      sortie={<button type="button">Se déconnecter</button>}
    >
      <p>contenu</p>
    </ChassisStagiaire>,
  ).replace(/<style\b[\s\S]*?<\/style>/g, "");

const bloc = (html: string, classe: string) =>
  new RegExp(`<nav class="${classe}"[^>]*>([\\s\\S]*?)</nav>`).exec(html)![1]!;
const liens = (b: string) => [...b.matchAll(/<a[^>]*href="([^"]+)"/g)].map((m) => m[1]);
const actifs = (b: string) =>
  [...b.matchAll(/<a[^>]*aria-current="page"[^>]*>/g)].map((m) => /href="([^"]+)"/.exec(m[0])![1]);

describe("cadre à barre latérale de l'espace stagiaire", () => {
  it("l'onglet « À faire » du bas porte le même nombre que la barre, et rien à zéro", () => {
    const avec = (n: number) =>
      renderToStaticMarkup(
        <ChassisStagiaire
          navigation={NAVIGATION}
          actif="accueil"
          nom="Prénom Nom"
          sortie={null}
          enAttente={n}
        >
          <p>contenu</p>
        </ChassisStagiaire>,
      ).replace(/<style\b[\s\S]*?<\/style>/g, "");
    const onglets = bloc(avec(3), "tabs-m");
    expect(onglets.match(/class="pastille"/g)).toHaveLength(1);
    expect(onglets.replace(/<[^>]+>/g, "")).toContain("À faire (3)");
    expect(bloc(avec(3), "nav-d").match(/class="pastille"/g)).toHaveLength(1);
    expect(avec(0)).not.toContain('class="pastille"');

    // Chaque règle qui recompte ou masque le nombre de la barre vaut aussi pour l'onglet.
    const regles = lire("public/refonte/pages/espaces-connectes.css")
      .split("\n")
      .filter((l) => l.startsWith(".esp .sh-stag:has(") && l.includes(".ni .pastille"));
    expect(regles).toHaveLength(3);
    for (const r of regles) {
      expect(r.split(".tb .pastille")).toHaveLength(r.split(".ni .pastille").length);
    }
  });

  const html = rendre("formations");

  it("un seul en-tête, qui contient le menu latéral, la personne et la sortie", () => {
    expect(html.match(/<header\b/g)).toHaveLength(1);
    const tete = /<header class="hd">([\s\S]*?)<\/header>/.exec(html)![1]!;
    expect(tete).toContain('class="nav-d"');
    expect(tete).toContain("Espace stagiaire");
    expect(tete).toContain("Prénom Nom");
    expect(tete.match(/Se déconnecter/g)).toHaveLength(1);
    expect(html).toContain('class="sh sh-barre sh-stag avec-menu"');
  });

  it("mêmes entrées en barre et en onglets (« Supports » vit dans « Documents » au téléphone)", () => {
    expect(liens(bloc(html, "nav-d"))).toEqual(["/a", "/f", "/d", "/s", "/c"]);
    expect(liens(bloc(html, "tabs-m"))).toEqual(["/a", "/f", "/d", "/c"]);
  });

  it("une seule entrée active de chaque côté, y compris sur « Supports »", () => {
    expect(actifs(bloc(html, "nav-d"))).toEqual(["/f"]);
    expect(actifs(bloc(html, "tabs-m"))).toEqual(["/f"]);
    const s = rendre("supports", "documents");
    expect(actifs(bloc(s, "nav-d"))).toEqual(["/s"]);
    expect(actifs(bloc(s, "tabs-m"))).toEqual(["/d"]);
  });

  it("à 390 px : menu latéral masqué, onglets fixés en bas, la sortie jamais masquée", () => {
    expect(base).toContain(".esp .sh-barre .nav-d,");
    expect(base).toMatch(/\.sh-barre \.nav-d[^{]*\{display:none\}/);
    expect(base).toMatch(/\.sh-barre \.tabs-m\{position:fixed;[^}]*bottom:0;[^}]*display:grid/);
    for (const css of [barre, portail]) expect(css).not.toMatch(/quit-w[^{]*\{[^}]*display:none/);
  });

  it("à 1024 px : barre à gauche sur toute la hauteur, menu visible, onglets masqués", () => {
    expect(ordinateur).toContain(".esp .sh.sh-barre{display:grid;grid-template-columns:240px");
    expect(ordinateur).toMatch(/\.sh-barre \.hd\{position:sticky;top:0;[^}]*flex-direction:column/);
    expect(ordinateur).toContain(".esp .sh-barre .nav-d{display:grid");
    expect(ordinateur).toContain(".esp .sh-barre .tabs-m{display:none}");
  });

  it("sans navigation (refus d'accès) : ni menu, ni onglets, ni personne", () => {
    const refus = renderToStaticMarkup(
      <ChassisStagiaire navigation={[]} actif="" nom="" sortie={null}>
        <p>Accès impossible</p>
      </ChassisStagiaire>,
    ).replace(/<style\b[\s\S]*?<\/style>/g, "");
    expect(refus).not.toContain('<nav class="nav-d"');
    expect(refus).not.toContain("tabs-m");
    expect(refus).not.toContain("hd-user");
    expect(refus).toContain("Espace stagiaire");
  });

  it("feuille commune : jetons seulement, aucun bleu, tout sous .esp", () => {
    expect(barre).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
    expect(barre).not.toMatch(/--color-primary|--color-info/);
    const selecteurs = [...barre.matchAll(/(?:^|[}{])\s*([^{}@]+)\{/g)].map((m) => m[1]!.trim());
    for (const s of selecteurs.flatMap((b) => b.split(/,(?![^()]*\))/)))
      expect(s.trim()).toMatch(/^\.esp\b/);
  });
});
