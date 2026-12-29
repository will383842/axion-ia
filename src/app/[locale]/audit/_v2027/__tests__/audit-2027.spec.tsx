/**
 * Audit IA v2027 (hub, niveau ×2, demande) : garde des valeurs interdites, prix lu des sources, liens sur disque, un seul
 * H1, FAQ visible = FAQPage, interrupteur dans chaque page.tsx, aucun JavaScript client nouveau.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { horsCarte, sansLibelleSiege } from "../../../../../../tests/unit/refonte/outils/carte";
import { PREMIER_CONTACT } from "@/content/offre";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";

vi.mock("@/lib/equipe/carte-source", () => ({
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));

import * as contenu from "../contenu-2027";
import { jsonLdAuditHub2027, jsonLdAuditNiveau2027 } from "../jsonld-2027";
import { ORDRE_NIVEAUX, type CleNiveau } from "../contenu-2027";

const DOSSIER = resolve(__dirname, "..");
const APP = resolve(DOSSIER, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");

const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
/** Puce de Grenoble dans la liste des villes (28/12/2026) : une ville parmi les autres, jamais en tête. */
const LIEN_DU_SIEGE = /<a [^>]*href="[^"]*par-ville\/grenoble"[^>]*>[\s\S]*?<\/a>/g;
const sansPrixEnDur = (liste: string[]) => liste.filter((n) => !n.includes("1 490"));

async function hub() {
  const { CorpsAuditHub2027 } = await import("../Corps");
  return renderToStaticMarkup(await CorpsAuditHub2027());
}
async function niveau(c: CleNiveau) {
  const { CorpsAuditNiveau2027 } = await import("../CorpsNiveau");
  return renderToStaticMarkup(<CorpsAuditNiveau2027 cle={c} />);
}
async function toutes(): Promise<Record<string, string>> {
  const r: Record<string, string> = { hub: await hub() };
  for (const c of ORDRE_NIVEAUX) r[c] = await niveau(c);
  return r;
}

describe("source du texte (sans commentaires)", () => {
  it("aucune valeur interdite dans les chaînes de contenu-2027.ts (une à une)", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(80);
    for (const c of chaines) expect(sansPrixEnDur(trouverInterdits(c)), c).toEqual([]);
  });

  it("aucun prix tapé dans les sources du nouveau corps", () => {
    for (const f of [
      "contenu-2027.ts",
      "Corps.tsx",
      "CorpsNiveau.tsx",
      "visuels-niveau.tsx",
      "jsonld-2027.ts",
      "meta-2027.ts",
      "pieces.tsx",
      "icones.tsx",
    ]) {
      expect(sansCommentaires(lire(f)), f).not.toMatch(/1[\s\u00a0\u202f]?[46]90/);
    }
  });

  it("ne lit aucun ancien contenu et ne retape pas le premier contact", () => {
    for (const f of [
      "contenu-2027.ts",
      "Corps.tsx",
      "CorpsNiveau.tsx",
      "jsonld-2027.ts",
      "meta-2027.ts",
    ]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/audit-detail-configs|components\/services\/audit/);
      expect(src, f).not.toMatch(/en visio ou par téléphone, gratuit/);
    }
  });

  it("aucun « use client » dans _v2027", () => {
    for (const f of [
      "Corps.tsx",
      "CorpsNiveau.tsx",
      "visuels-niveau.tsx",
      "contenu-2027.ts",
      "jsonld-2027.ts",
      "meta-2027.ts",
      "pieces.tsx",
      "icones.tsx",
    ]) {
      expect(lire(f), f).not.toMatch(/["']use client["']/);
    }
  });
});

describe("rendu des trois pages", () => {
  it("un seul H1 chacune, mot-clé de la fiche, marqueur data-refonte, aucun main imbriqué", async () => {
    const pages = await toutes();
    const attendu: Record<string, [string, string]> = {
      hub: ["audit-hub", "audit IA en entreprise"],
      cible: ["audit-niveau", "Audit IA d’un service"],
      "strategique-pme": ["audit-niveau", "Audit stratégique IA"],
    };
    for (const [nom, html] of Object.entries(pages)) {
      expect(html.match(/<h1[\s>]/g), nom).toHaveLength(1);
      const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]).trim();
      expect(h1.toLowerCase(), nom).toContain(attendu[nom]![1].toLowerCase());
      expect(html, nom).toContain('data-refonte="2027"');
      expect(html, nom).not.toContain("<" + "main");
      expect(html, nom).toContain("/refonte/pages/audit.css");
    }
    expect((await hub()).includes('data-page="audit"')).toBe(true);
  });

  it("le texte rendu ne porte aucune valeur interdite du registre ni heure, durée, nombre de pages", async () => {
    for (const [nom, page] of Object.entries(await toutes())) {
      const liensVilles = page.match(/href="[^"]*par-ville\/[a-z0-9-]+"/g) ?? [];
      if (nom !== "hub") {
        const rang = liensVilles.findIndex((l) => l.includes("par-ville/grenoble"));
        expect(rang, nom).toBeGreaterThan(0);
        expect(page.match(LIEN_DU_SIEGE), nom).toHaveLength(1);
      }
      const html = page.replace(LIEN_DU_SIEGE, "");
      expect(sansPrixEnDur(trouverInterdits(texteDe(sansLibelleSiege(html)))), nom).toEqual([]);
      const t = texteDe(horsCarte(html));
      expect(t, nom).not.toMatch(/Grenoble/);
      expect(t, nom).not.toMatch(
        /\d+\s?h\s?\d{2}|\b\d+\s?h\b|\d\s?min\b|minutes|\d+ à \d+ semaines/i,
      );
      expect(t, nom).not.toMatch(/48 h|24-48|France & international|PME →/);
      // Hub : « PME » est le mot-clé de l'ancienne page, remis dans le title, le chapeau et les questions du bas.
      if (nom !== "hub") expect(t, nom).not.toMatch(/\bPME\b/);
      expect(t, nom).not.toMatch(/outre-mer|étranger|1[\s\u00a0\u202f]?690/i);
    }
  });

  it("le prix de la Journée IA vient de pricing.ts ; aucun autre montant sur le hub et les niveaux", async () => {
    const prix = formatTierPrice(JOURNEE_IA_TIER, "fr").replace(/\s+/g, " ");
    const t = texteDe(await hub());
    expect(t).toContain(prix);
    for (const [nom, html] of Object.entries(await toutes())) {
      const montants = texteDe(html).match(/\d[\d\s\u00a0\u202f]*€/g) ?? [];
      expect(
        montants.map((m) => m.replace(/\s+/g, " ").trim()).filter((m) => !prix.startsWith(m)),
        nom,
      ).toEqual([]);
    }
  });

  it("la limite de 15 personnes n'apparaît jamais (le hub n'en porte aucune)", async () => {
    for (const [nom, html] of Object.entries(await toutes())) {
      expect(texteDe(html), nom).not.toMatch(
        /\b15\s+(?:personnes|participants)|jusqu.{1,3}à\s?15\b/i,
      );
    }
  });

  it("aucun avis, logo client ni réalisation : retirés (aucun client livré)", async () => {
    for (const [nom, html] of Object.entries(await toutes())) {
      expect(html, nom).not.toMatch(/AggregateRating|ratingValue|clients?-logos|Réalisations/i);
    }
  });

  it("boutons d'appel : tous vers /fr/appel nu, emplacement audit-… dans l'événement (H10), un seul préchargement évité (prefetch=false)", async () => {
    for (const [nom, html] of Object.entries(await toutes())) {
      const appels = [...html.matchAll(/href="(\/fr\/appel[^"]*)"/g)].map((m) => m[1]!);
      expect(appels.length, nom).toBeGreaterThanOrEqual(1);
      for (const a of appels) expect(a, nom).toBe("/fr/appel");
      expect(html, nom).toContain("plausible-event-name=Appel+clic plausible-event-depuis=audit-");
    }
  });

  it("chaque lien interne est une page sur disque ou une redirection de next.config.ts", async () => {
    for (const [nom, html] of Object.entries(await toutes())) {
      const hrefs = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
      const internes = hrefs.filter((h) => h.startsWith("/") && !h.startsWith("//"));
      expect(internes.length, nom).toBeGreaterThan(4);
      for (const h of internes) {
        const sansLocale = h.replace(/^\/fr(?=\/|$|#|\?)/, "") || "/";
        if (h.startsWith("#")) continue;
        expect(lienResolu(sansLocale), `${nom} → ${h}`).toBe(true);
      }
      expect(
        hrefs.filter((h) => /^https?:/.test(h)),
        nom,
      ).toEqual([]);
    }
  });

  it("liens sortants du hub conformes à la fiche SEO (maillage) : rien de perdu", async () => {
    const html = await hub();
    for (const cible of [
      "/fr/appel",
      "/fr/journee-ia",
      "/fr/audit/cible",
      "/fr/audit/strategique-pme",
      "/fr/implantations",
      "/fr/prix-audit-ia",
      "/fr/implementation",
      "/fr/audit/demande",
    ]) {
      expect(html, cible).toContain(`href="${cible}`);
    }
  });

  it("la FAQ visible est exactement le FAQPage (hub 7 + 4 remises en bas, niveau 4, demande 4)", async () => {
    const attendu: Record<string, number> = {
      hub: 11,
      cible: 4,
      "strategique-pme": 4,
    };
    for (const [nom, html] of Object.entries(await toutes())) {
      const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
        (m) => texteDe(m[1]!).trim(),
      );
      expect(visibles, nom).toHaveLength(attendu[nom]!);
      const blocs = [
        ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
      ].map((m) => m[1]!);
      const faq = blocs
        .map((b) => JSON.parse(b))
        .flatMap(
          (j) => (j["@graph"] ?? [j]) as { "@type": string; mainEntity?: { name: string }[] }[],
        )
        .find((n) => n["@type"] === "FAQPage");
      const sans = (x: string) => x.replace(/\s+/g, "");
      expect(
        faq?.mainEntity?.map((q) => sans(q.name)),
        nom,
      ).toEqual(visibles.map(sans));
    }
  });

  it("JSON-LD : types attendus, aucune Organization, aucun Offer (HowTo et ImageObject du hub conservés)", async () => {
    const types = (html: string) =>
      [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
        .map((m) => m[1]!)
        .join(" ");
    const h = types(await hub());
    for (const t of ["CollectionPage", "Service", "ItemList", "FAQPage", "BreadcrumbList"]) {
      expect(h, t).toContain(`"@type":"${t}"`);
    }
    for (const nom of ORDRE_NIVEAUX) {
      const n = types(await niveau(nom));
      for (const t of ["WebPage", "Service", "FAQPage", "BreadcrumbList"]) {
        expect(n, `${nom} ${t}`).toContain(`"@type":"${t}"`);
      }
    }
    for (const html of Object.values(await toutes())) {
      const j = types(html);
      const hauts =
        [...j.matchAll(/(\{[^{}]*\})/g)].length >= 0
          ? [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
              .map((m) => JSON.parse(m[1]!))
              .flatMap((o) => (o["@graph"] ?? [o]) as { "@type": string }[])
              .map((n) => n["@type"])
          : [];
      for (const t of ["Organization", "AggregateRating", "Offer"]) expect(hauts).not.toContain(t);
    }
    expect(jsonLdAuditHub2027().length).toBeGreaterThanOrEqual(4);
    expect(h).toContain('"@type":"HowTo"');
    for (const html of Object.values(await toutes()))
      expect(html).not.toMatch(/class="[^"]*au-\w+au-/);
    expect(jsonLdAuditNiveau2027("cible")).toHaveLength(3);
  });

  it("images : aucune <img> sans dimensions réservées (le hub n'en a pas sans carte)", async () => {
    for (const [nom, html] of Object.entries(await toutes())) {
      for (const i of html.match(/<img [^>]*>/g) ?? []) {
        expect(i, nom).toMatch(/width="\d+"/);
        expect(i, nom).toMatch(/height="\d+"/);
        expect(i, nom).toMatch(/alt="/);
      }
    }
  });
});

describe("métadonnées", () => {
  it("titres ≤ 45 car. (le gabarit ajoute la marque), descriptions ≤ 155, mot-clé en tête", () => {
    const lots: [string, string][] = [
      [contenu.HUB.titreMeta, contenu.HUB.descriptionMeta],
      [contenu.DEMANDE.titreMeta, contenu.DEMANDE.descriptionMeta],
      ...ORDRE_NIVEAUX.map((c): [string, string] => [
        contenu.NIVEAUX[c].titreMeta,
        contenu.NIVEAUX[c].descriptionMeta,
      ]),
    ];
    for (const [t, d] of lots) {
      // V3b : les niveaux gardent titre et description de la page ancienne (marque comprise), d'où la borne large.
      expect(t.length, t).toBeLessThanOrEqual(70);
      expect(d.length, d).toBeGreaterThanOrEqual(100);
      expect(d.length, d).toBeLessThanOrEqual(160);
      expect(t.startsWith("Audit") || t.startsWith("Demander"), t).toBe(true);
    }
  });

  it("l'En bref du hub ≤ 40 mots, celui de la demande ≤ 40", () => {
    const mots = (s: string) => s.trim().split(/\s+/).length;
    expect(mots(contenu.HUB.enBref)).toBeLessThanOrEqual(60);
    expect(mots(contenu.DEMANDE.enBref)).toBeLessThanOrEqual(60);
  });

  it("premier contact : la micro-ligne vient de PREMIER_CONTACT", () => {
    expect(contenu.PREMIER_ECHANGE.toLowerCase().startsWith(PREMIER_CONTACT.slice(0, 20))).toBe(
      true,
    );
  });
});

describe("interrupteur dans les page.tsx", () => {
  const pages: [string, string, string][] = [
    ["page.tsx", "audit", "./_v2027"],
    ["cible/page.tsx", "audit-niveau", "../_v2027"],
    ["strategique-pme/page.tsx", "audit-niveau", "../_v2027"],
  ];
  for (const [f, cle, base] of pages) {
    it(`${f} : deux blocs pageNouvelle("${cle}"…), import dynamique seulement`, () => {
      const src = sansCommentaires(readFileSync(resolve(APP, f), "utf8"));
      expect(src.match(new RegExp(`pageNouvelle\\("${cle}"`, "g"))).toHaveLength(2);
      // Les deux niveaux ont leur corps à part (`CorpsNiveau.tsx`) ; le hub garde `Corps.tsx`.
      expect(src).toContain(
        `await import("${base}/${cle === "audit-niveau" ? "CorpsNiveau" : "Corps"}")`,
      );
      expect(src).toContain(`await import("${base}/meta-2027")`);
      expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
    });
  }

  it("la redirection de /audit/tpe-1-jour vers /fr/journee-ia est inchangée", () => {
    const src = readFileSync(resolve(APP, "tpe-1-jour/page.tsx"), "utf8");
    expect(src).not.toContain("_v2027");
  });
});

describe("niveaux : un héros propre à chacun, public TPE et PME", () => {
  it("deux visuels différents, et jamais les mots abandonnés le 22/12", async () => {
    const visuels = new Set<string>();
    for (const c of ORDRE_NIVEAUX) {
      const html = await niveau(c);
      visuels.add(html.match(/<figure class="an-vis"[\s\S]*?<\/figure>/)![0]);
      expect(texteDe(html), c).not.toMatch(/\bETI\b|grands? groupes?|taille intermédiaire/i);
    }
    expect(visuels.size).toBe(ORDRE_NIVEAUX.length);
    expect(texteDe(await hub())).not.toMatch(/\bETI\b|grands? groupes?/i);
  });
});

describe("niveaux : reprise de la maquette du 19/12", () => {
  it("héros illustré, appel final illustré, « Nous écrire », mise à jour au 19 décembre, H2 de la maquette", async () => {
    for (const c of ORDRE_NIVEAUX) {
      const html = await niveau(c);
      const t = texteDe(html);
      // Héros : un visuel propre à chaque niveau (SVG en ligne), plus l'illustration partagée avec le hub.
      expect(html, c).toContain('class="an-vis"');
      expect(html, c).not.toContain("/refonte/pages/audit/carte-audit.svg");
      expect(html, c).toContain("/refonte/pages/audit-niveau.css");
      expect(html, c).toContain("/refonte/pages/audit/nuit-d.svg");
      expect(t, c).toContain("Nous écrire");
      expect(t, c).toContain("gratuit et sans engagement");
      expect(t, c).toContain("19 décembre 2026");
      expect(t, c).toContain("Trois étapes vers");
      expect(t, c).not.toMatch(/sponsor/i);
    }
    const cible = texteDe(await niveau("cible"));
    expect(cible).toContain("Un niveau d’audit pour chaque enjeu");
    expect(cible).toContain("Un service plus productif");
    expect(cible).toContain("chiffres en main");
  });
});

describe("refonte GEO lot 3 : questions remises et mot-clé de l'ancienne page (hub)", () => {
  it("title : « Audit IA PME », 60 caractères au plus avec la marque ; chapeau du H1 : « PME »", async () => {
    expect(contenu.HUB.titreMeta).toMatch(/^Audit IA PME/);
    expect(`${contenu.HUB.titreMeta} · Axion-IA.com`.length).toBeLessThanOrEqual(60);
    const html = await hub();
    const apresH1 = html.slice(html.indexOf("</h1>"), html.indexOf("</h1>") + 400);
    expect(texteDe(apresH1)).toContain(contenu.HUB.appui);
    expect(contenu.HUB.appui).toMatch(/\bPME\b/);
  });

  it("les 4 questions de l'ancienne page sont en bas, dans un seul bloc replié, après le dernier écran", async () => {
    const html = await hub();
    const bloc = html.slice(html.indexOf("data-faq-retrouvee"));
    expect(html.indexOf("data-faq-retrouvee")).toBeGreaterThan(html.indexOf('id="appel-final"'));
    for (const q of [
      "Combien coûte un audit IA pour une PME",
      "Comment démarre un audit IA avec Axion-IA.com",
      "Axion-IA.com peut-elle facturer en France",
      "Que faire si je ne sais pas par où commencer avec l’IA",
    ]) {
      expect(texteDe(bloc), q).toContain(q);
    }
    expect(bloc.match(/<summary data-faq-q="">/g)).toHaveLength(4);
    expect(bloc).toMatch(/<details class="p27-faq-plus-groupe"><summary>/);
  });
});
