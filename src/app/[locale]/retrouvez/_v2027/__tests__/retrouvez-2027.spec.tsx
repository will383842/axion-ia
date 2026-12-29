/**
 * « Retrouvez Axion-IA.com » v2027 : valeurs interdites, un seul H1, aucun lien sur une carte « Bientôt », liens externes
 * sans nofollow, JSON-LD limité aux fiches en ligne, interrupteur fermé, aucun JavaScript client, feuille sans hex.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import * as contenu from "../contenu-2027";
import { CODES, FICHES, TECHNOLOGIES, extraitCode } from "../donnees";
import { fichesEnLigne, jsonLdRetrouvez2027 } from "../jsonld-2027";
import { CorpsRetrouvez2027 } from "../Corps";

const DOSSIER = resolve(__dirname, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");

describe("Retrouvez Axion-IA.com v2027", () => {
  const html = renderToStaticMarkup(<CorpsRetrouvez2027 />);
  const texte = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ");

  it("n'a qu'un seul H1 et les quatre H2 de la fiche SEO", () => {
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html.match(/<h2[ >]/g)).toHaveLength(5);
  });

  it("ne contient aucune valeur interdite", () => {
    expect(trouverInterdits(textesDe(contenu).join("\n"))).toEqual([]);
    expect(trouverInterdits(texte)).toEqual([]);
    expect(texte).not.toMatch(/Qualiopi|garanti|offert|certifié|Diagnostic IA/i);
    expect(texte.replace(/Axion-IA\.com/g, "")).not.toMatch(/Axion-IA\b/);
    expect(texte).not.toMatch(/Mistral/);
    expect(texte).not.toMatch(/AXION IA SAS/);
  });

  it("une carte « Bientôt » n'a aucun lien ; une carte « En ligne » en a un, sans nofollow", () => {
    for (const f of FICHES) {
      const lie = f.url !== null && html.includes(`href="${f.url}"`);
      expect(lie, f.id).toBe(f.statut === "en-ligne");
    }
    const externes = html.match(/<a [^>]*target="_blank"[^>]*>/g) ?? [];
    expect(externes.length).toBeGreaterThan(0);
    for (const a of externes) {
      expect(a).toContain("noopener");
      expect(a).not.toContain("nofollow");
    }
  });

  it("les fiches en ligne ont une adresse https vérifiable, sans doublon", () => {
    const urls = fichesEnLigne().map((f) => f.url as string);
    for (const u of urls) expect(u).toMatch(/^https:\/\//);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("le JSON-LD ne liste que les fiches en ligne", () => {
    const liste = jsonLdRetrouvez2027()[1];
    expect(liste.numberOfItems).toBe(fichesEnLigne().length);
    const urls = liste.itemListElement.map((i) => i.url);
    for (const f of FICHES.filter((x) => x.statut !== "en-ligne" && x.url)) {
      expect(urls).not.toContain(f.url);
    }
  });

  it("cite les technologies confirmées et le code Gralon à l'identique", () => {
    for (const t of TECHNOLOGIES) expect(texte).toContain(t.nom);
    const gralon = CODES[0]!;
    expect(extraitCode(gralon)).toBe(
      "<a href='https://www.gralon.net/annuaire/enseignement-et-formation/formation/formation-professionnelle.html' target='_blank' rel='noopener'>Formation professionnelle</a>",
    );
    expect(html).toContain("gralon.net/annuaire/enseignement-et-formation");
  });

  it("la FAQ visible et le FAQPage portent les quatre mêmes questions", () => {
    expect(html.match(/<summary data-faq-q/g)).toHaveLength(4);
    expect(html).toContain("FAQPage");
  });

  it("Répertoire Formations est en ligne, avec son lien, et n'est plus cité comme en attente", () => {
    const url =
      "https://www.repertoire-formations.fr/annuaire/organismes-de-formation/axion-ia-com.html";
    const fiche = FICHES.find((f) => f.id === "repertoire-formations");
    expect(fiche?.statut).toBe("en-ligne");
    expect(fiche?.url).toBe(url);
    expect(html).toContain(`href="${url}"`);
    const attente = contenu.FAQ.find((q) => q.q.includes("Bientôt"));
    expect(attente?.r).toContain("comme Gralon,");
    expect(attente?.r).not.toContain("Répertoire Formations");
  });

  it("Kompass, F6S et Crunchbase sont en ligne avec leur lien ; Gralon est la seule fiche « Bientôt »", () => {
    for (const id of ["kompass", "f6s", "crunchbase"]) {
      const fiche = FICHES.find((f) => f.id === id);
      expect(fiche?.statut, id).toBe("en-ligne");
      expect(html, id).toContain(`href="${fiche?.url}"`);
    }
    expect(FICHES.filter((f) => f.statut === "bientot").map((f) => f.id)).toEqual(["gralon"]);
    expect(FICHES.find((f) => f.id === "gralon")?.url).toBeNull();
  });

  it("aucun JavaScript client", () => {
    expect(html).not.toContain("<script src");
    for (const f of ["Corps.tsx", "visuels.tsx", "../page.tsx"])
      expect(sansCommentaires(lire(f))).not.toMatch(/["']use client["']/);
  });

  it("clé allumée (lot 5) ; la page garde son 404 si la clé repasse à « ancienne »", () => {
    const page = lire("../page.tsx");
    expect(page).toContain("pageNouvelle(CLE");
    expect(page).toContain("notFound()");
    const pages = readFileSync(resolve(DOSSIER, "../../../../lib/refonte/pages.ts"), "utf8");
    expect(pages).toMatch(/retrouvez:\s*"nouvelle"/);
  });

  it("la feuille n'a ni hex ni rgba", () => {
    const css = readFileSync(
      resolve(DOSSIER, "../../../../../public/refonte/pages/retrouvez.css"),
      "utf8",
    );
    expect(css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
});
