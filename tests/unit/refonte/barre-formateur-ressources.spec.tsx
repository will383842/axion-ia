/**
 * REFONTE-519 : les espaces formateur et ressources ont le cadre à barre latérale (`chassis-barre.css`). Ici le
 * balisage et les règles ; les droits, les données et les routes ne sont pas concernés.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CoquilleFormateur2027 } from "@/app/[locale]/espace-formateur/_coquille-2027";
import { Chassis } from "@/components/espace-ressources/v2027/Chassis";
import { feuillesDe } from "./outils/eteint-allume";

const lire = (f: string) =>
  readFileSync(resolve(process.cwd(), f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const sansFeuilles = (html: string) => html.replace(/<style\b[\s\S]*?<\/style>/g, "");
const Icone = () => <svg />;
const nav = (html: string, classe: string) =>
  new RegExp(`<nav class="${classe}"[^>]*>([\\s\\S]*?)</nav>`).exec(html)?.[1];
const liens = (bloc: string) => [...bloc.matchAll(/<a[^>]*href="([^"]+)"/g)].map((m) => m[1]);

const formateur = renderToStaticMarkup(
  <CoquilleFormateur2027
    navigation={[
      { cle: "accueil", href: "/a", label: "À faire", icone: Icone, enAttente: 1 },
      { cle: "formations", href: "/f", label: "Mes formations", icone: Icone },
    ]}
    sectionActive="formations"
    nom="Prénom Nom"
    actionSortie={<button type="submit">Se déconnecter</button>}
  >
    <h1>Contenu</h1>
  </CoquilleFormateur2027>,
);

const ressources = (avecMesRessources: boolean, barre = true) =>
  renderToStaticMarkup(
    <Chassis
      cle="espace-ressources"
      libelle="Espace ressources"
      courant="documents"
      avecMesRessources={avecMesRessources}
      barre={barre}
      personne="a@exemple-fictif.fr"
    >
      <p>contenu</p>
    </Chassis>,
  );

describe("cadre à barre de l'espace formateur", () => {
  const html = sansFeuilles(formateur);

  it("lie la feuille commune puis la sienne, sans celle des espaces connectés", () => {
    expect(feuillesDe(formateur).filter((f) => f.includes("/pages/"))).toEqual([
      "/refonte/pages/chassis-barre.css",
      "/refonte/pages/espace-formateur.css",
    ]);
  });

  it("un seul en-tête : logo, menu, personne et sortie", () => {
    expect(html.match(/<header\b/g)).toHaveLength(1);
    const tete = /<header class="hd">([\s\S]*?)<\/header>/.exec(html)![1]!;
    for (const attendu of ['class="logo"', 'class="nav-d"', "Prénom Nom", "Se déconnecter"])
      expect(tete).toContain(attendu);
  });

  it("mêmes entrées en barre et en onglets, pictos teintés, une seule courante, décompte dit", () => {
    for (const classe of ["nav-d", "tabs-m"]) {
      const bloc = nav(html, classe)!;
      expect(liens(bloc)).toEqual(["/a", "/f"]);
      expect(bloc.match(/aria-current="page"/g)).toHaveLength(1);
      expect(bloc).toContain("1 à signer");
    }
    expect(nav(html, "nav-d")).toContain("ni t-or");
    expect(nav(html, "nav-d")).toContain("ni t-prune");
  });

  it("le pied du site masqué : légal, accessibilité et choix des cookies restent atteignables", () => {
    expect(liens(nav(html, "ft-l")!)).toEqual([
      "/fr/contact",
      "/fr/mentions-legales",
      "/fr/politique-confidentialite",
      "/fr/mes-donnees",
      "/fr/accessibilite",
      "/fr/preferences-cookies",
    ]);
    const css = lire("public/refonte/pages/espace-formateur.css");
    expect(css).toContain('[data-chrome="entete-public"]');
    // Le bandeau de consentement, lui, reste affiché : la mesure de l'espace n'a pas changé.
    expect(css).not.toContain("data-cookies-2027");
  });

  it("alias de jetons : les mêmes que dans la feuille des espaces connectés", () => {
    const commun = lire("public/refonte/pages/espaces-connectes.css").replace(/\s/g, "");
    const alias = lire("public/refonte/pages/espace-formateur.css")
      .replace(/\s/g, "")
      .match(/--[a-z-]+:var\(--[a-z0-9-]+\)/g)!;
    expect(alias.length).toBeGreaterThanOrEqual(12);
    for (const a of alias) expect(commun).toContain(a);
  });

  it("feuille : aucun hex, aucune couleur en dur, aucun bleu", () => {
    const css = lire("public/refonte/pages/espace-formateur.css");
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|--color-primary|--color-info/);
  });
});

describe("cadre à barre de l'espace ressources (variante)", () => {
  it("sous 480 px, l'étiquette du formateur et des ressources n'est plus que lue", () => {
    const css = lire("public/refonte/pages/chassis-barre.css");
    expect(css).toMatch(
      /@media \(max-width:479px\)\{\n\.esp :is\(\.sh-for,\.sh-res\) \.lab\{position:absolute;width:1px;height:1px/,
    );
  });

  it("deux entrées : barre et onglets", () => {
    const html = sansFeuilles(ressources(true));
    for (const classe of ["nav-d", "tabs-m"])
      expect(liens(nav(html, classe)!)).toEqual(["/fr/espace-ressources", "/fr/mes-ressources"]);
    expect(html.match(/<header\b/g)).toHaveLength(1);
    expect(feuillesDe(ressources(true))).toContain("/refonte/pages/chassis-barre.css");
  });

  it("une seule entrée : la barre, sans onglets", () => {
    const html = sansFeuilles(ressources(false));
    expect(liens(nav(html, "nav-d")!)).toEqual(["/fr/espace-ressources"]);
    expect(html).not.toContain("tabs-m");
  });

  it("sans la variante, rien ne change : ni feuille commune, ni barre", () => {
    expect(feuillesDe(ressources(true, false))).not.toContain("/refonte/pages/chassis-barre.css");
    const html = sansFeuilles(ressources(true, false));
    expect(html).not.toContain("sh-barre");
    expect(html).toContain('class="nav-d n2"');
  });

  it("seules « Mes documents » et « Mes ressources » prennent la variante", () => {
    const avec = (f: string) =>
      /<Chassis\s+barre\b/.test(readFileSync(resolve(process.cwd(), f), "utf8"));
    expect(avec("src/app/[locale]/espace-ressources/_v2027/MesDocuments.tsx")).toBe(true);
    expect(avec("src/app/[locale]/mes-ressources/_v2027/MesRessources.tsx")).toBe(true);
    expect(avec("src/app/[locale]/espace-ressources/connexion/_v2027/Connexion.tsx")).toBe(false);
    expect(avec("src/app/[locale]/verifier-attestation/[token]/_v2027/CadreVerification.tsx")).toBe(
      false,
    );
    expect(avec("src/app/questionnaire/[id]/[jeton]/_v2027/Coquille2027.tsx")).toBe(false);
  });
});
