/**
 * Secteurs v2027 : garde des valeurs interdites, écart avec la source partagée (`CLIENT_SECTORS`), prix et règle lus des
 * sources, liens sur disque, un seul H1, FAQPage = texte visible, interrupteur, aucun JavaScript client.
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { appelsAttendus, liensAppel } from "../../../../../../tests/unit/refonte/outils/appels";
import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { BRAS_DROIT_IA } from "@/content/bras-droit-ia";
import { REGLE_REMBOURSEMENT } from "@/content/journee-ia-commun";
import { PREMIER_CONTACT } from "@/content/offre";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import { CLIENT_SECTORS } from "@/content/sectors";
import { URL_LICENCE_UNSPLASH_SITE } from "@/lib/licence-images";
import { REFONTE } from "@/lib/refonte/pages";

import * as contenu from "../contenu-2027";
import { CorpsActivite2027, enBrefActivite } from "../CorpsActivite";
import { CorpsHub2027 } from "../CorpsHub";
import { CorpsSecteur2027 } from "../CorpsSecteur";
import { metaActivite, titreActivite } from "../meta-2027";
import { jsonLdHub, jsonLdSecteur } from "../jsonld-2027";

const DOSSIER = resolve(__dirname, "..");
const SECTEURS = resolve(DOSSIER, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
const texteGarde = (html: string) =>
  texteDe(html.replace(/<\/(?:p|li|h[1-6]|summary|div|dt|dd|small|span|b)>/g, ". ")).replace(
    /\s+/g,
    " ",
  );
const norm = (x: string) => x.replace(/\s+/g, "");
const jsonLd = (html: string): Array<Record<string, unknown>> =>
  [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
    (m) => {
      const o = JSON.parse(m[1]!.replace(/&quot;/g, '"')) as unknown;
      const g = (o as { "@graph"?: unknown[] })["@graph"];
      return (g ?? [o]) as Array<Record<string, unknown>>;
    },
  );
const sansPrix = (l: string[]) => l.filter((n) => !n.includes("1 490"));
const mots = (t: string) => t.trim().split(/\s+/).length;
const liens = (html: string) =>
  [...html.matchAll(/href="(\/fr[^"#?]*)(?:[#?][^"]*)?"/g)].map((m) => m[1]!);

const hub = renderToStaticMarkup(<CorpsHub2027 />);
const fiches = contenu.SECTEURS_2027.map((s) => ({
  s,
  html: renderToStaticMarkup(<CorpsSecteur2027 slug={s.slug} />),
}));
const activites = contenu.SECTEURS_2027.flatMap((s) =>
  contenu.ACTIVITES_2027.map((a) => ({
    s,
    a,
    html: renderToStaticMarkup(<CorpsActivite2027 secteur={s.slug} activite={a.slug} />),
  })),
);
/** Les slugs portent des tirets bas (`btp_immobilier`), que le repère de mesure remplace par des tirets ; 60 caractères au plus. */
const repere = (x: string) => x.replaceAll("_", "-").slice(0, 60);
const toutes = [
  {
    nom: "hub",
    html: hub,
    depuis: ["secteurs-hub", "secteurs-hub-final", "secteurs-hub-collee"],
  },
  ...fiches.map((f) => ({
    nom: f.s.slug,
    html: f.html,
    depuis: ["", "-final", "-collee"].map((x) => repere(`secteur-${f.s.slug}${x}`)),
  })),
  ...activites.map((x) => ({
    nom: `${x.s.slug}/${x.a.slug}`,
    html: x.html,
    depuis: ["", "-final", "-collee"].map((y) => repere(`secteur-${x.s.slug}-${x.a.slug}${y}`)),
  })),
];

describe("source du texte", () => {
  it("aucune valeur interdite dans le contenu 2027 (chaîne par chaîne)", () => {
    const chaines = textesDe([contenu.SECTEURS_2027, contenu.ACTIVITES_2027, contenu.HUB]);
    expect(chaines.length).toBeGreaterThan(300);
    for (const c of chaines) expect(trouverInterdits(c), c).toEqual([]);
  });

  it("aucun prix ni durée écrit en dur dans les sources de _v2027", () => {
    const fichiers = readdirSync(DOSSIER).filter((f) => /\.(tsx?|ts)$/.test(f));
    expect(fichiers.length).toBeGreaterThanOrEqual(8);
    for (const f of fichiers) {
      const src = sansCommentaires(lire(f));
      expect(
        trouverInterdits(src).filter((n) => !/trio/.test(n)),
        f,
      ).toEqual([]);
    }
  });

  it("écart avec la source partagée : mêmes dix slugs, mêmes libellés, même ordre que CLIENT_SECTORS", () => {
    expect(contenu.SECTEURS_2027.map((s) => s.slug)).toEqual(CLIENT_SECTORS.map((s) => s.slug));
    expect(contenu.SECTEURS_2027.map((s) => s.label)).toEqual(CLIENT_SECTORS.map((s) => s.labelFr));
  });

  it("chaque secteur : cinq tâches variées, quatre questions, titre ≤ 52 caractères, photos (webp 96, 640, 1200) et texte alternatif", () => {
    for (const s of contenu.SECTEURS_2027) {
      expect(s.taches, s.slug).toHaveLength(5);
      expect(new Set(s.taches.map((t) => t.titre)).size, s.slug).toBe(5);
      expect(s.faq, s.slug).toHaveLength(4);
      expect(s.lexique, s.slug).toHaveLength(5);
      expect(s.titreMeta.length, s.slug).toBeLessThanOrEqual(52 + " · Axion-IA.com".length);
      expect(s.titreMeta, s.slug).toMatch(/ · Axion-IA\.com$/);
      expect(s.alt.length, s.slug).toBeGreaterThan(10);
      for (const t of s.taches) expect(`${t.titre} ${t.avant} ${t.apres}`).not.toMatch(/\d/);
      for (const v of ["96", "640", "1200"])
        expect(
          existsSync(resolve(SECTEURS, `../../../../public/refonte/secteurs/${s.slug}-${v}.webp`)),
          `${s.slug}-${v}`,
        ).toBe(true);
      expect(
        existsSync(resolve(SECTEURS, `../../../../public/refonte/secteurs/og/${s.slug}.jpg`)),
      ).toBe(true);
    }
  });

  it("la réponse directe (« En bref ») tient en 40 mots au plus", () => {
    for (const s of contenu.SECTEURS_2027) expect(mots(s.reponse), s.slug).toBeLessThanOrEqual(40);
    expect(mots(contenu.HUB.enBref)).toBeLessThanOrEqual(45);
  });
});

describe("pages rendues", () => {
  it("une seule page de 61 : un seul H1 par page, un H1 par fiche propre au secteur", () => {
    expect(toutes).toHaveLength(1 + 10 + 50);
    for (const { nom, html } of toutes) expect(html.match(/<h1[ >]/g), nom).toHaveLength(1);
    const h1 = fiches.map((f) => f.html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)![1]);
    expect(new Set(h1).size).toBe(10);
  });

  it("fiche : le texte du H1 est exactement `s.h1`, espace insécable avant les deux-points comprise", () => {
    for (const { s, html } of fiches) {
      const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)![1]!.replace(/<[^>]+>/g, "");
      expect(h1, s.slug).toBe(s.h1);
      expect(h1, s.slug).toContain("\u00a0:");
    }
  });

  it("fiche : ligne d'appui et pied du tableau, sans l'ancien slogan ni ses variantes dans le premier écran", () => {
    for (const { s, html } of fiches) {
      const heros = html.match(/<section class="sf-hero"[\s\S]*?<\/section>/)![0];
      expect(heros, s.slug).toContain(
        "Les tâches de votre métier, préparées pour vous\u00a0: vous gardez la main.",
      );
      expect(heros, s.slug).toContain("Vous gardez la main sur chaque décision");
      expect(heros, s.slug).not.toMatch(/IA prépare|vous (?:validez|relisez|décidez)/i);
    }
  });

  it("aucune valeur interdite dans le texte rendu (prix lu de pricing.ts exclu)", () => {
    for (const { nom, html } of toutes)
      expect(sansPrix(trouverInterdits(texteGarde(html))), nom).toEqual([]);
  });

  it("le prix et la règle de remboursement sont LUS des sources sur la fiche et sur l'activité", () => {
    const prix = norm(formatTierPrice(JOURNEE_IA_TIER));
    for (const { s, html } of [...fiches, ...activites.slice(0, 5)]) {
      const t = norm(texteDe(html));
      expect(t, s.slug).toContain(prix);
      // Fiches et activités : la phrase commune ENTIÈRE, avec sa réserve (décision du 23/12/2026), jamais retapée.
      expect(t, s.slug).toContain(norm(REGLE_REMBOURSEMENT.phrase));
      expect(t, s.slug).toContain(norm("hors heures de dépassement ; conditions : CGV art. 47.10"));
      expect(t, s.slug).not.toContain(norm("Sinon, la journée est remboursée intégralement"));
      expect(t, s.slug).toContain(norm(REGLE_REMBOURSEMENT.condition));
    }
    expect(texteDe(hub)).not.toContain(prix);
  });

  it("le Bras droit IA est la ligne validée, sans aucune fonction citée", () => {
    for (const { s, html } of fiches) {
      const t = texteDe(html).replace(/\s+/g, " ");
      expect(t, s.slug).toContain(BRAS_DROIT_IA.ligne);
    }
  });

  it("le premier contact est lu de PREMIER_CONTACT, jamais une durée", () => {
    const attendu = norm(`${PREMIER_CONTACT.charAt(0).toUpperCase()}${PREMIER_CONTACT.slice(1)}.`);
    // hub et fiches : formule des maquettes (registre : « gratuit et sans engagement »)
    const maquette = norm("Un échange, en visio ou par téléphone, gratuit et sans engagement.");
    for (const { nom, html } of toutes)
      expect(norm(texteDe(html)), nom).toContain(
        html.includes('class="p27-nuit"') ? maquette : attendu,
      );
  });

  it("chaque lien interne existe sur disque (ou est la source d'une redirection) et ne passe pas par /fr/fr", () => {
    const vus = new Set<string>();
    for (const { nom, html } of toutes) {
      for (const l of liens(html)) {
        expect(l, nom).not.toMatch(/^\/fr\/fr/);
        const sans = l.replace(/^\/fr/, "") || "/";
        if (vus.has(sans)) continue;
        vus.add(sans);
        expect(lienResolu(sans), `${nom} → ${l}`).toBe(true);
      }
    }
    expect(vus.size).toBeGreaterThan(20);
  });

  it("une seule adresse d'appel préchargée par page (prefetch désactivé) et aucun lien d'appel avec « ?depuis= » (H10)", () => {
    for (const { nom, html, depuis } of toutes) {
      // H10 : lien nu ; l'emplacement exact part dans l'événement Plausible « Appel clic » du même lien.
      expect(liensAppel(html), nom).toEqual(appelsAttendus(...depuis));
    }
  });

  it("FAQPage = texte visible (hub : 4 questions ; fiche : 4 ; activité : aucune)", () => {
    const faqHub = jsonLd(hub).filter((n) => n["@type"] === "FAQPage");
    expect(faqHub).toHaveLength(1);
    const q = (faqHub[0]!["mainEntity"] as Array<{ name: string }>).map((x) => x.name);
    expect(q).toHaveLength(4);
    // le texte visible porte des espaces autour des balises (mots insécables en <span>) : comparaison sans espaces
    for (const n of q) expect(norm(texteDe(hub))).toContain(norm(n));
    const reponses = (faqHub[0]!["mainEntity"] as Array<{ acceptedAnswer: { text: string } }>).map(
      (x) => x.acceptedAnswer.text,
    );
    for (const r of reponses) expect(norm(texteDe(hub))).toContain(norm(r));
    for (const { s, html } of fiches)
      for (const x of s.faq) {
        expect(norm(texteDe(html)), s.slug).toContain(norm(x.q));
        expect(norm(texteDe(html)), s.slug).toContain(norm(x.r));
      }
    for (const { s, html } of fiches) {
      const f = jsonLd(html).filter((n) => n["@type"] === "FAQPage");
      expect(f, s.slug).toHaveLength(1);
      expect((f[0]!["mainEntity"] as unknown[]).length, s.slug).toBe(4);
    }
    for (const { html } of activites)
      expect(jsonLd(html).some((n) => n["@type"] === "FAQPage")).toBe(false);
  });

  it("données structurées : hub = CollectionPage + ItemList (10) ; fiche = Service + WebPage + ItemList (5) ; activité = fil seulement ; ImageObject au hub seulement", () => {
    const types = (html: string) => jsonLd(html).map((n) => n["@type"]);
    expect(types(hub)).toEqual(
      expect.arrayContaining(["CollectionPage", "ItemList", "FAQPage", "BreadcrumbList"]),
    );
    const liste = jsonLdHub().find((n) => n["@type"] === "ItemList");
    expect((liste as Record<string, unknown> | undefined)?.["numberOfItems"]).toBe(10);
    for (const { s, html } of fiches) {
      expect(types(html), s.slug).toEqual(
        expect.arrayContaining(["Service", "WebPage", "ItemList", "FAQPage", "BreadcrumbList"]),
      );
      expect(JSON.stringify(jsonLdSecteur(s))).not.toContain("ImageObject");
    }
    for (const { html } of activites) expect(types(html)).toEqual(["BreadcrumbList"]);
    for (const { nom, html } of toutes)
      if (nom !== "hub") expect(html, nom).not.toContain("ImageObject");
  });

  it("hub : un ImageObject par photo de vignette, avec la licence et le crédit Unsplash", () => {
    // L'image de page (fichier de la galerie, origine non prouvée) est jugée par ses propres essais.
    const images = jsonLd(hub)
      .filter((n) => n["@type"] === "ImageObject")
      .filter((n) => !String(n["contentUrl"]).includes("/images/"));
    const attendues = contenu.SECTEURS_2027.map(
      (s) => `/refonte/secteurs/${s.slug}-1200.webp`,
    ).sort();
    const chemins = images.map((n) => new URL(String(n["contentUrl"])).pathname);
    expect(chemins.sort()).toEqual(attendues);
    // Les fichiers déclarés sont bien ceux que la page affiche (`srcSet` des vignettes).
    for (const src of attendues) expect(hub).toContain(`${src} 1200w`);
    for (const n of images) {
      expect(n["license"]).toBe(URL_LICENCE_UNSPLASH_SITE);
      expect(String(n["creditText"])).toMatch(/Unsplash$/);
      // Photo d'un tiers : aucune page d'achat de licence chez nous, et le photographe seul.
      expect(n["acquireLicensePage"]).toBe(URL_LICENCE_UNSPLASH_SITE);
      const nom = /^Photo : (.+) \/ Unsplash$/.exec(String(n["creditText"]))?.[1];
      expect(nom).toBeTruthy();
      expect(n["creator"]).toEqual({ "@type": "Person", name: nom });
      expect(n["copyrightHolder"]).toEqual(n["creator"]);
      expect(n["copyrightNotice"]).toBe(`© ${nom}`);
    }
  });

  it("fil d'Ariane visible ; photo de fiche avec texte alternatif, dimensions fixes ; rien de déformé", () => {
    for (const { nom, html } of toutes)
      expect(html, nom).toMatch(/class="(?:p27-fil|sc-fil(?: long)?)"/);
    // Passe du 22/12/2026 : la fiche n'a plus de photo Unsplash. Son visuel est le tableau de bord du métier,
    // dessiné aux jetons de la charte, qui liste les vraies tâches de la fiche (décor, masqué aux lecteurs d'écran).
    for (const { s, html } of fiches) {
      expect(html, s.slug).toContain('class="sf-tb" aria-hidden="true"');
      expect(html, s.slug).toContain(`<b>${s.taches[0]!.titre}</b>`);
      expect(html, s.slug).not.toMatch(/\/refonte\/secteurs\/[a-z_]+-(?:96|640|1200)\.webp/);
      expect(html, s.slug).not.toMatch(/unsplash/i);
      expect(html, s.slug).toContain("/refonte/pages/secteur-fiche.css");
    }
    for (const img of hub.match(/<img[^>]*>/g) ?? []) {
      expect(img).toMatch(/width="\d+"/);
      expect(img).toMatch(/height="\d+"/);
    }
  });

  it("aucune couleur « menthe », aucune balise main imbriquée (le gabarit en pose une), pas de script dans le corps", () => {
    for (const { nom, html } of toutes) {
      expect(html, nom).not.toMatch(/menthe/i);
      expect(html, nom).not.toContain(`<${"main"}`);
      expect(
        html.replace(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g, ""),
        nom,
      ).not.toContain("<script");
      expect(html, nom).toContain('data-refonte="2027"');
      expect(html, nom).toContain("/refonte/pages/secteurs.css");
    }
  });
});

describe("conformité à la maquette du 19/12", () => {
  const ordre = (html: string, ids: string[]) => ids.map((i) => html.indexOf(`id="${i}"`));
  it("fiche secteur : tâches, avant-après, vos mots ; titre « Le vocabulaire du … tel quel »", () => {
    for (const { s, html } of fiches) {
      const [t, ap, m] = ordre(html, ["taches", "avant-apres", "vos-mots"]);
      expect(t, s.slug).toBeGreaterThan(-1);
      expect(t, s.slug).toBeLessThan(ap!);
      expect(ap, s.slug).toBeLessThan(m!);
      expect(texteGarde(html), s.slug).toMatch(
        /Le vocabulaire (?:du|de la|de l’|des) .*, tel quel/,
      );
      // maquette BTP : prix puis Bras droit IA, puis FAQ, puis autres secteurs
      const [o, bd, f, a] = ordre(html, ["offre", "bras-droit", "faq", "autres"]);
      expect(o, s.slug).toBeGreaterThan(m!);
      expect(bd, s.slug).toBeGreaterThan(o!);
      expect(f, s.slug).toBeGreaterThan(bd!);
      expect(a, s.slug).toBeGreaterThan(f!);
    }
  });
  it("fiche activité : « Un exemple, avant et après » entre tâches et lexique", () => {
    for (const { s, a, html } of activites) {
      const [t, ap, l] = ordre(html, ["taches", "avant-apres", "lexique"]);
      expect(ap, `${s.slug}/${a.slug}`).toBeGreaterThan(t!);
      expect(ap, `${s.slug}/${a.slug}`).toBeLessThan(l!);
      expect(texteGarde(html)).toContain("Un exemple, avant et après");
    }
  });
  it("titre final de maquette, signature « Qui est derrière », aucun crédit Unsplash", () => {
    for (const { nom, html } of toutes) {
      expect(texteGarde(html), nom).toContain("Des heures rendues dans votre métier ? Parlons-en.");
      expect(texteGarde(html), nom).toContain("sous la responsabilité de Williams Jullin");
      expect(html, nom).toContain('href="/fr/equipe/williams"');
      // Seule la vue d'ensemble garde des photos, donc leurs crédits ; fiches et activités n'en ont plus.
      if (nom === "hub") expect(html, nom).toMatch(/Crédits photos \(Unsplash\)/);
      else expect(html, nom).not.toMatch(/unsplash|Crédits photos/i);
    }
  });
});

describe("interrupteur et poids", () => {
  it("secteurs et secteur sont « nouvelle » ; secteur-activite (pages en 301 vers le pilier) reste « ancienne »", () => {
    for (const k of ["secteurs", "secteur"] as const) expect(REFONTE.pages[k]).toBe("nouvelle");
    expect(REFONTE.pages["secteur-activite"]).toBe("ancienne");
  });

  it("aucun « use client », aucun import statique de _v2027 dans les pages, nouveau corps chargé à la demande", () => {
    for (const f of readdirSync(DOSSIER).filter((n) => /\.tsx?$/.test(n)))
      expect(lire(f), f).not.toMatch(/^["']use client["']/m);
    const pages = ["page.tsx", "[secteur]/page.tsx", "[secteur]/[activite]/page.tsx"].map((p) =>
      readFileSync(resolve(SECTEURS, p), "utf8"),
    );
    for (const src of pages) {
      expect(src).not.toMatch(/^import[^\n]*_v2027/m);
      expect(src).toMatch(/await import\("\.{1,2}(?:\/\.\.)?\/_v2027\//);
    }
  });

  it("la feuille de la famille : sous .p27, aucun hex, aucun rgba, texte ≥ 16 px", () => {
    const css = readFileSync(
      resolve(SECTEURS, "../../../../public/refonte/pages/secteurs.css"),
      "utf8",
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/rgba?\(/);
    expect(css).not.toMatch(/menthe/i);
    const sansMedia = css.replace(/@media[^{]*\{/g, "");
    for (const sel of sansMedia.match(/(^|\})\s*[^{}@/]+(?=\{)/g) ?? [])
      for (const s of sel.replace(/^\}/, "").split(",")) {
        const t = s.trim();
        if (t && !/^(?:from|to)$/.test(t)) expect(t.startsWith(".p27"), t).toBe(true);
      }
    // taille mini de chaque `font-size` / `font:` : 1 rem (16 px) ; un `clamp()` est lu par sa borne basse
    const tailles = [
      ...css.matchAll(/font(?:-size)?:\s*(?:\d{3}\s+)?(?:clamp\()?([\d.]+)(rem|px)/g),
    ].map((m) => (m[2] === "rem" ? Number(m[1]) * 16 : Number(m[1])));
    expect(tailles.length).toBeGreaterThan(20);
    for (const px of tailles) expect(px).toBeGreaterThanOrEqual(16);
  });
});

describe("hub au téléphone : une image dans le premier écran", () => {
  it("sous 900 px, le collage passe avant le bouton à l'écran, sans changer l'ordre du HTML", () => {
    const { html } = toutes.find((p) => p.nom === "hub")!;
    const rang = (motif: string) => html.indexOf(motif);
    expect(rang("sc-hero sc-hub")).toBeGreaterThan(-1);
    expect(rang("data-en-bref")).toBeLessThan(rang('class="sc-act"'));
    expect(rang('class="sc-act"')).toBeLessThan(rang('class="sc-collage"'));
    expect(html.match(/<img[^>]*fetchPriority="high"[^>]*>/gi) ?? []).toHaveLength(1);
    const css = readFileSync(
      resolve(SECTEURS, "../../../../public/refonte/pages/secteurs.css"),
      "utf8",
    );
    const bloc = css.slice(css.indexOf("@media(max-width:899px){\n.p27 .sc-pg .sc-hub"));
    expect(bloc).toContain(".sc-hub .in>div:first-child{display:contents}");
    expect(bloc).toContain(".sc-hub .sc-collage{order:1;display:block;");
    expect(bloc).toContain(".sc-hub .sc-act{order:2}");
  });
});

describe("secteur × activité : finition au niveau de la fiche", () => {
  const nomDe = (x: (typeof activites)[number]) => `${x.s.slug}/${x.a.slug}`;

  it("titres sans saut de niveau (H1, H2, puis H3) et H1 à l'échelle de la fiche", () => {
    for (const x of activites) {
      const niveaux = [...x.html.matchAll(/<h([1-6])[ >]/g)].map((m) => Number(m[1]));
      expect(niveaux[0], nomDe(x)).toBe(1);
      niveaux.reduce((avant, n) => {
        expect(n - avant, nomDe(x)).toBeLessThanOrEqual(1);
        return n;
      });
      expect(x.html, nomDe(x)).toContain('<h1 class="sc-h1 long" id="hero-heading">');
    }
  });

  it("aucune couleur en dur : ni dans les sources de _v2027, ni dans le HTML des 50 pages", () => {
    const couleur = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/;
    for (const f of readdirSync(DOSSIER).filter((n) => /\.tsx$/.test(n)))
      expect(sansCommentaires(lire(f)), f).not.toMatch(couleur);
    for (const x of activites)
      for (const m of x.html
        .replace(/<style[\s\S]*?<\/style>/g, "")
        .matchAll(/\b(?:fill|stroke|style|color)="([^"]*)"/g))
        expect(m[1], nomDe(x)).not.toMatch(couleur);
  });

  it("titre ≤ 60 signes, description ≤ 150 signes, propres à chaque page ; canonique vers la fiche, noindex", async () => {
    const titres = new Set<string>();
    for (const x of activites) {
      const m = await metaActivite(x.s.slug, x.a.slug);
      const titre = (m.title as { absolute: string }).absolute;
      titres.add(titre);
      expect(titre, nomDe(x)).toBe(titreActivite(x.a.nom, x.s.dans));
      expect(titre.length, titre).toBeLessThanOrEqual(60);
      expect(m.description!.length, m.description!).toBeLessThanOrEqual(150);
      expect(trouverInterdits(`${titre}. ${m.description}`), nomDe(x)).toEqual([]);
      expect(String(m.alternates?.canonical), nomDe(x)).toMatch(
        new RegExp(`/fr/secteurs/${x.s.slug}$`),
      );
      expect(m.robots, nomDe(x)).toEqual({ index: false, follow: true });
    }
    expect(titres.size).toBe(50);
  });

  it("« En bref » : trois phrases, 50 mots au plus, visible et propre à la page", () => {
    const vus = new Set<string>();
    for (const x of activites) {
      const t = enBrefActivite(x.s, x.a);
      vus.add(t);
      expect(mots(t), nomDe(x)).toBeLessThanOrEqual(50);
      expect(t, nomDe(x)).not.toMatch(/\bia\b/);
      expect(t.replaceAll("Axion-IA.com", "").match(/\./g), nomDe(x)).toHaveLength(3);
      expect(norm(texteDe(x.html)), nomDe(x)).toContain(norm(t));
    }
    expect(vus.size).toBe(50);
  });

  it("visuel d'en-tête, fil à quatre niveaux, liens vers le secteur parent et vers l'offre", () => {
    for (const x of activites) {
      expect(x.html, nomDe(x)).toContain('class="sf-tb" aria-hidden="true"');
      expect(x.html, nomDe(x)).toContain('<ol class="sc-fil long">');
      expect(liens(x.html), nomDe(x)).toContain(`/fr/secteurs/${x.s.slug}`);
      expect(liens(x.html), nomDe(x)).toContain(`/fr${x.a.href}`);
      // Classes du premier jet, sans règle dans les feuilles (flèche géante, héros empilé à l'ordinateur).
      expect(x.html, nomDe(x)).not.toMatch(/class="sc-(?:hero|lien|nuit|btn-p)[ "]/);
    }
  });
});
