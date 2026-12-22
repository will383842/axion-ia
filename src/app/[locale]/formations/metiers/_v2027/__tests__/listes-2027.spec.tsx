/**
 * Listes « Formations IA par métier » et « par secteur » v2027 : corps serveur, interdits, liens, SEO.
 * Le test lit le catalogue partagé en lecture seule : les anciennes pages ne sont pas modifiées.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { getFormationsV2ByCategorie } from "@/content/formations/catalog-v2";
import { REFONTE } from "@/lib/refonte/pages";
import {
  sansCommentaires,
  trouverInterdits,
} from "../../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { lienResolu } from "../../../../../../../tests/unit/refonte/outils/liens";
import { CorpsMetiers2027 } from "../CorpsMetiers";
import { CorpsSecteurs2027 } from "../../../secteurs/_v2027/CorpsSecteurs";
import { CONFIG_METIERS } from "../contenu-2027";
import { CONFIG_SECTEURS } from "../../../secteurs/_v2027/contenu-2027";
import { metaMetiers2027 } from "../meta-2027";
import { metaSecteurs2027 } from "../../../secteurs/_v2027/meta-2027";

const RACINE = resolve(__dirname, "../../../../../../..");
const texte = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<\/(?:li|p|h\d|dt|dd|summary|div)>/g, ".")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&");
const hrefs = (html: string) => [...html.matchAll(/href="(\/fr[^"#?]*)/g)].map((m) => m[1] ?? "");
const titreDe = (m: Awaited<ReturnType<typeof metaMetiers2027>>) =>
  String(
    m.title && typeof m.title === "object" && "absolute" in m.title ? m.title.absolute : m.title,
  );

const CAS = [
  {
    nom: "métiers",
    cle: "formations-metiers",
    categorie: "metier",
    chemin: "/fr/formations/metiers",
    config: CONFIG_METIERS,
    html: renderToStaticMarkup(<CorpsMetiers2027 />),
    meta: metaMetiers2027,
    dossier: "src/app/[locale]/formations/metiers",
  },
  {
    nom: "secteurs",
    cle: "formations-secteurs",
    categorie: "secteur",
    chemin: "/fr/formations/secteurs",
    config: CONFIG_SECTEURS,
    html: renderToStaticMarkup(<CorpsSecteurs2027 />),
    meta: metaSecteurs2027,
    dossier: "src/app/[locale]/formations/secteurs",
  },
] as const;

describe.each(CAS)("liste par $nom v2027", (c) => {
  it("interrupteur allumé ; la page ne l'importe que dynamiquement", () => {
    // Seule la liste « métiers » est allumée (lot 2) ; les autres listes restent éteintes.
    expect(REFONTE.pages[c.cle]).toBe(c.cle === "formations-metiers" ? "nouvelle" : "ancienne");
    const src = readFileSync(resolve(RACINE, c.dossier, "page.tsx"), "utf8");
    expect(src).not.toMatch(/from\s+["'][^"']*_v2027/);
    expect(src).toMatch(/await import\(["'][^"']*_v2027/);
    expect(src).toContain(`pageNouvelle("${c.cle}"`);
  });

  it("un seul H1, marqueur de bascule, feuilles statiques, héros et appel final illustrés", () => {
    expect(c.html.match(/<h1/g)).toHaveLength(1);
    expect(c.html).toContain('data-refonte="2027"');
    expect(c.html).toContain("/refonte/pages/formations.css");
    expect(c.html).toContain("/refonte/pages/formations-listes.css");
    // Chaque liste a son propre visuel de héros : la carte pour « métiers », la rue des enseignes pour « secteurs ».
    expect(c.html).toContain(
      c.cle === "formations-secteurs"
        ? 'class="fs-enseigne"'
        : "/refonte/pages/formations/carte-formations.svg",
    );
    expect(c.html).toContain("/refonte/pages/formations/nuit-d.svg");
    expect(c.html).toContain("data-en-bref");
  });

  it("aucun interdit, aucune durée, aucun prix", () => {
    const t = texte(c.html);
    expect(trouverInterdits(t)).toEqual([]);
    expect(t).not.toMatch(/\d\s*(?:heures?|h\b|jours?)\b/i);
    expect(t).not.toMatch(/€|\bQualiopi\b|\bAxion-IA\b(?!\.com)/);
  });

  it("une carte par formation du catalogue, liens existants", () => {
    const formations = getFormationsV2ByCategorie(c.categorie);
    expect(formations.length).toBeGreaterThan(0);
    for (const f of formations) {
      expect(c.html, f.slugFr).toContain(`href="/fr/formations/${f.slugFr}"`);
      expect(c.config.cartes[f.slugFr], f.slugFr).toBeDefined();
    }
    expect(c.html).toContain(c.config.chip(formations.length));
    for (const h of new Set(hrefs(c.html))) {
      expect(lienResolu(h.replace(/^\/fr/, "") || "/"), h).toBe(true);
    }
  });

  it("FAQ : texte visible = FAQPage ; JSON-LD CollectionPage + ItemList + BreadcrumbList, sans Offer", () => {
    for (const x of c.config.faq) {
      expect(c.html).toContain(x.q);
      expect(c.html).toContain(`"name":"${x.q}"`);
    }
    expect(c.html).toContain('"@type":"CollectionPage"');
    expect(c.html).toContain('"@type":"ItemList"');
    expect(c.html).toContain('"@type":"FAQPage"');
    expect(c.html).toContain('"@type":"BreadcrumbList"');
    expect(c.html).not.toMatch(/"@type":"(?:Offer|HowTo|AggregateRating)"/);
  });

  it("métadonnées : titre ≤ 60, finit par · Axion-IA.com, description ≤ 155, canonique sur elle-même", async () => {
    const m = await c.meta();
    expect(titreDe(m)).toMatch(/· Axion-IA\.com$/);
    expect(titreDe(m).length).toBeLessThanOrEqual(60);
    expect(String(m.description).length).toBeLessThanOrEqual(155);
    expect(String(m.alternates?.canonical)).toContain(c.chemin);
  });

  it("enseignes : aucun aria-label ne masque le texte visible (WCAG 2.5.3)", () => {
    if (c.cle !== "formations-secteurs") return;
    const enseignes = c.html.match(/<a class="fs-enseigne"[^>]*>/g) ?? [];
    expect(enseignes).toHaveLength(getFormationsV2ByCategorie(c.categorie).length);
    for (const a of enseignes) expect(a).not.toContain("aria-label");
  });

  it("aucun nombre de formations écrit en dur dans le contenu", () => {
    const src = sansCommentaires(
      readFileSync(resolve(RACINE, c.dossier, "_v2027/contenu-2027.ts"), "utf8"),
    );
    expect(src).not.toMatch(/\b(?:9|8|neuf|huit)\s+(?:formations|métiers|secteurs)/i);
  });
});
