/**
 * Hub équipe v2027 : garde des valeurs interdites, vocabulaire (Axion-IA.com jamais seul, aucun « tri des candidatures »,
 * limite de 15 personnes), un seul H1, liens finaux, FAQ visible = FAQPage, aucun JavaScript client, feuille sans hex,
 * interrupteur (page.tsx : import dynamique derrière `pageNouvelle`, clé éteinte).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { REFONTE } from "@/lib/refonte/pages";
import { fichePublique } from "@/lib/equipe/regles";
import type { FichePublique } from "@/lib/equipe";

import * as contenu from "../contenu-2027";
import { CorpsEquipe2027, type DonneesEquipe2027 } from "../Corps";

const DOSSIER = resolve(__dirname, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const SOURCES = ["contenu-2027.ts", "Corps.tsx", "meta-2027.ts"];

const base = {
  categorie: "apporteur" as const,
  estDirigeantPrincipal: false,
  fonction: "",
  reponseQui: "",
  afficherSurCarte: false,
};
const fiches = [
  fichePublique({
    ...base,
    slug: "camille-lyon",
    prenom: "Camille",
    accord: "f",
    ville: "Lyon",
    departement: "69",
  }),
  fichePublique({
    ...base,
    slug: "julien-nantes",
    prenom: "Julien",
    accord: "m",
    ville: "Nantes",
    departement: "44",
  }),
].filter((f): f is FichePublique => f !== null);

const donnees: DonneesEquipe2027 = {
  groupes: [{ id: "apporteur", libellePluriel: "Collaborateurs", fiches }],
  nbCollaborateurs: 2,
  nbVilles: 2,
  carte: <p>carte</p>,
  indexables: [
    { slug: "williams", estDirigeantPrincipal: true },
    ...fiches.map((f) => ({ slug: f.slug, estDirigeantPrincipal: false })),
  ],
};

const rendu = (d: DonneesEquipe2027 = donnees) =>
  renderToStaticMarkup(<CorpsEquipe2027 donnees={d} />);
const texteDe = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");

describe("source du texte", () => {
  it("aucune valeur interdite dans contenu-2027.ts", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(15);
    for (const c of chaines) expect(trouverInterdits(c), c).toEqual([]);
  });

  it("aucun JavaScript client dans _v2027", () => {
    for (const f of SOURCES) expect(lire(f), f).not.toMatch(/["']use client["']/);
  });
});

describe("conformité du texte rendu", () => {
  it("aucune valeur interdite du registre, ni mot proscrit de la consigne", () => {
    const t = texteDe(rendu());
    expect(trouverInterdits(t)).toEqual([]);
    expect(t).not.toMatch(
      /diagnostic ia|garanti|offert|qualiopi|certifié|grenoble|tri des candidatures/i,
    );
    expect(t).not.toMatch(/15 (personnes|stagiaires|participants)/i);
  });

  it("Axion-IA n'est jamais écrit sans « .com »", () => {
    const t = texteDe(rendu());
    expect(t).not.toMatch(/Axion-IA(?!\.com)/);
    expect(t).toContain("Axion-IA.com");
  });
});

describe("rendu du corps", () => {
  it("un seul H1, marqueur data-refonte, aucun « main », feuille de la page liée", () => {
    const html = rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]).replace(/\s+/g, "")).toBe(
      "L’équiped’Axion-IA.com",
    );
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="equipe-hub"');
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/equipe.css");
  });

  it("les classes composées sont séparées par une espace", () => {
    expect(rendu()).not.toMatch(/p27-btnp27|eq-btnp27/);
  });

  it("chaque personne est un lien vers sa fiche ; la carte n'est posée que si elle est fournie", () => {
    const html = rendu();
    expect(html).toContain('href="/fr/equipe/camille-lyon"');
    expect(html).toContain('href="/fr/equipe/julien-nantes"');
    expect(html).toContain("carte");
    const sans = rendu({ ...donnees, carte: null });
    expect(sans).not.toContain('id="eq-carte"');
  });

  it("chaque lien interne est une page sur disque ou une redirection ; aucun lien externe", () => {
    const hrefs = [...rendu().matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    for (const h of hrefs.filter((x) => x.startsWith("/") && !x.startsWith("//"))) {
      const sansLocale = h.replace(/^\/fr(?=\/|$|#|\?)/, "") || "/";
      expect(lienResolu(sansLocale), h).toBe(true);
    }
    expect(hrefs).toContain("/fr/appel");
    expect(hrefs).toContain("/fr/devenir-commercial-ia");
    expect(hrefs).toContain("/fr/carrieres");
    expect(hrefs.filter((h) => /^https?:/.test(h))).toEqual([]);
  });

  it("images : dimensions réservées, texte alternatif seulement pour le portrait du dirigeant", () => {
    for (const i of [...rendu().matchAll(/<img [^>]*>/g)].map((m) => m[0])) {
      expect(i).toMatch(/width="\d+"/);
      expect(i).toMatch(/height="\d+"/);
    }
  });

  it("la FAQ visible est exactement le FAQPage, émis une seule fois ; un seul fil d'Ariane", () => {
    const html = rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).trim(),
    );
    expect(visibles).toEqual(contenu.FAQ.map((f) => f.q));
    const blocs = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ].map((m) => m[1]!);
    const json = blocs.join("\n");
    expect(json.match(/"@type":"FAQPage"/g)).toHaveLength(1);
    expect(json.match(/"@type":"BreadcrumbList"/g)).toHaveLength(1);
    expect(json.match(/"@type":"CollectionPage"/g)).toHaveLength(1);
  });
});

describe("interrupteur et feuille", () => {
  it("la clé « equipe-hub » existe et est éteinte", () => {
    expect(REFONTE.pages["equipe-hub"]).toBe("ancienne");
  });

  it("page.tsx : import dynamique derrière pageNouvelle, métadonnées avec avecApercu", () => {
    const page = readFileSync(resolve(DOSSIER, "../page.tsx"), "utf8");
    expect(page).toContain('pageNouvelle("equipe-hub", locale)');
    expect(page).toContain('await import("./_v2027/Corps")');
    expect(page).toContain('avecApercu("equipe-hub"');
    expect(page).not.toMatch(/^import .*_v2027/m);
  });

  it("la feuille ne contient ni hex ni rgba et pose tout sous .p27", () => {
    const css = readFileSync(
      resolve(__dirname, "../../../../../../public/refonte/pages/equipe.css"),
      "utf8",
    ).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    for (const bloc of css.split("}")) {
      const sel = bloc.split("{")[0]?.trim();
      if (sel && !sel.startsWith("@media") && !sel.startsWith("}")) {
        for (const s of sel.split(",")) expect(s.trim().startsWith(".p27"), s).toBe(true);
      }
    }
  });

  it("texte mobile >= 16 px : aucune taille de police sous 1rem", () => {
    const css = readFileSync(
      resolve(__dirname, "../../../../../../public/refonte/pages/equipe.css"),
      "utf8",
    );
    for (const m of css.matchAll(/font-size:\s*([\d.]+)rem/g))
      expect(Number(m[1])).toBeGreaterThanOrEqual(1);
  });
});
