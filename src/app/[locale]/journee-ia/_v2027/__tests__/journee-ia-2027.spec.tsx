/**
 * La Journée IA v2027 : garde des valeurs interdites, prix et règles lus des sources, liens sur disque,
 * un seul H1, FAQ visible = FAQPage, interrupteur (page.tsx), aucun JavaScript client.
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
import {
  REGLE_REMBOURSEMENT,
  CONDITION_GARANTIE,
  prixJourneeTtcEur,
  SEUIL_DEVIS_DEDUCTION_EUR,
} from "@/content/journee-ia-commun";
import { PREMIER_CONTACT } from "@/content/offre";
import { JOURNEE_IA_TIER, formatAmount, formatTierPrice } from "@/content/pricing";

vi.mock("@/lib/equipe/carte-source", () => ({
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));

import * as contenu from "../contenu-2027";
import { FAQ_RETROUVEE_JOURNEE } from "../faq-retrouvee-2027";
import { jsonLdJourneeIa2027 } from "../jsonld-2027";

const DOSSIER = resolve(__dirname, "..");
const PAGE = resolve(DOSSIER, "../page.tsx");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");

async function rendu(): Promise<string> {
  const { CorpsJourneeIA2027 } = await import("../Corps");
  return renderToStaticMarkup(await CorpsJourneeIA2027());
}
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&");
/**
 * L'étiquette du siège, posée par la carte partagée : même exception que l'accueil, écrite en entier et DANS la figure
 * de la carte seulement (charte, B11 bis : « le siège (Grenoble) reste visible et nommé »). Ailleurs, « Grenoble »
 * reste interdit.
 */
const FIGURE_CARTE = /<figure[^>]*data-carte-france-unique[\s\S]*?<\/figure>/g;
const sansLibelleSiege = (html: string) =>
  html.replace(FIGURE_CARTE, (carte) => carte.split("Siège · Grenoble").join(" "));
/** Le prix écrit EST lu dans pricing.ts : l'interdit « 1 490 en dur » ne vise que les sources. */
const sansPrixEnDur = (liste: string[]) => liste.filter((n) => !n.includes("1 490"));

describe("source du texte (sans commentaires)", () => {
  it("aucune valeur interdite dans les chaînes de contenu-2027.ts (une à une)", () => {
    const chaines = textesDe(
      Object.fromEntries(Object.entries(contenu).filter(([, v]) => typeof v !== "function")),
    );
    expect(chaines.length).toBeGreaterThan(50);
    for (const c of chaines) expect(sansPrixEnDur(trouverInterdits(c)), c).toEqual([]);
  });

  it("aucun prix tapé : ni 1 490, ni 1 690, ni montant de la règle, dans les sources du nouveau corps", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(
        /1[\s\u00a0\u202f]?[46]90|10[\s\u00a0\u202f]?000|1[\s\u00a0\u202f]?788/,
      );
    }
  });

  it("ne lit pas l'ancien contenu.ts de la page, et ne retape pas le premier contact", () => {
    for (const f of ["contenu-2027.ts", "Corps.tsx", "jsonld-2027.ts", "meta-2027.ts"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(
        /from\s+["']\.\.\/contenu["']|from\s+["']\.\.\/jsonld["']|journee-ia\/contenu/,
      );
      expect(src, f).not.toMatch(/en visio ou par téléphone, gratuit/);
    }
  });
});

describe("rendu du corps", () => {
  it("un seul H1, mot-clé de la fiche, marqueur data-refonte, aucun « main » imbriqué", async () => {
    const html = await rendu();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]).replace(/\s+/g, " ");
    expect(h1).toContain("La Journée IA, dans votre entreprise");
    expect(h1).toContain("En une journée, trouvez où gagner plus et mettez vos équipes à l’IA.");
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="journee-ia"');
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/journee-ia.css");
  });

  it("le texte rendu ne porte aucune valeur interdite du registre", async () => {
    const html = await rendu();
    expect(html.replace(FIGURE_CARTE, " ")).not.toContain("Grenoble");
    const t = texteDe(sansLibelleSiege(html)).replace(/\s+/g, " ");
    expect(sansPrixEnDur(trouverInterdits(t))).toEqual([]);
    expect(t).not.toMatch(/williams/i);
    expect(t).toContain(
      "Un spécialiste de l’équipe Axion-IA.com vient dans vos locaux, partout en France.",
    );
    expect(t).not.toMatch(/1[\s\u00a0\u202f]?690|outre-mer|étranger/i);
  });

  it("aucune heure du déroulé, aucun multiple, aucune durée du premier échange", async () => {
    const t = texteDe(await rendu()).replace(/\s+/g, " ");
    expect(t).not.toMatch(/\d+\s?h\s?\d{2}/);
    expect(t).not.toMatch(/\d+ à \d+\s?h\b/);
    expect(t).not.toMatch(/\d+\s?heures de formation|\b\d+\s?h de formation/i);
    expect(t).not.toMatch(/\d\s?min\b|minutes/i);
  });

  it("prix, TTC, seuil, règle de remboursement et condition sont lus des sources", async () => {
    const html = await rendu();
    const t = texteDe(html).replace(/\s+/g, " ");
    const norm = (x: string) => x.replace(/\s+/g, " ");
    const prix = norm(formatTierPrice(JOURNEE_IA_TIER, "fr"));
    expect(t).toContain(prix);
    expect(t).toContain(norm(`${formatAmount(prixJourneeTtcEur(), "fr", { compact: true })} TTC`));
    expect(t).toContain(norm(REGLE_REMBOURSEMENT.phrase));
    expect(t).toContain(norm(CONDITION_GARANTIE));
    expect(t).toContain("Moins de 100 € HT par personne formée");
    // « sur devis » : le prix n'est jamais « prix ferme », « garanti », « tout compris ».
    expect(t).not.toMatch(/prix ferme|garanti|tout compris/i);
  });

  it("une règle de remboursement jamais dite sans sa condition ni son renvoi aux CGV", async () => {
    const t = texteDe(await rendu()).replace(/\s+/g, " ");
    expect(t).toContain("CGV art. 47.10");
    expect(t).toContain("sur demande écrite");
    expect(t).toMatch(/sans réponse de notre part sous 15 jours/);
    expect(t).toMatch(/Demande écrite dans les 30 jours/);
    expect(t).toMatch(/une seule fois par entreprise et par groupe/);
  });

  it("le Bras droit IA : la phrase validée, aucune fonction, aucun prix ni durée", async () => {
    const t = texteDe(await rendu()).replace(/\s+/g, " ");
    expect(t).toContain(
      "mis à votre disposition dès la fin de votre Journée IA, pour vous faire gagner des heures chaque semaine",
    );
    expect(t).toContain("de nouveaux outils s’y ajoutent au fil du temps");
    for (const m of t.matchAll(/bras droit/gi)) {
      const i = m.index ?? 0;
      const voisinage = t.slice(Math.max(0, i - 120), i + 140);
      expect(voisinage).not.toMatch(
        /devis|relance|comptes? rendus?|courrier|synth[eè]se|gratuit|payant|offert|illimité|bientôt/i,
      );
    }
  });

  it("ordre des sections (dessin en ligne, REFONTE-434) : haut, entreprise, Bras droit, gains, déroulé, avant, structures, qui vient, questions", async () => {
    // La feuille de la page est écrite dans le HTML (`<style>`, en tête) : la position se mesure sur le balisage.
    const html = (await rendu()).replace(/<style[\s\S]*?<\/style>/g, "");
    const ordre = [
      "journee-ia",
      "regard",
      "bras-droit",
      "gains",
      "deroule",
      "avant",
      "conditions",
      "structures",
      "qui-vient",
      "faq",
      "autres-questions",
      "appel-final",
    ].map((id) => html.indexOf(` id="${id}"`));
    expect(ordre.every((i) => i >= 0)).toBe(true);
    expect(ordre).toEqual([...ordre].sort((a, b) => a - b));
  });

  it("deux boutons d'appel dans le corps + un dans le héros, tous vers /fr/appel nu ; l'emplacement part dans l'événement (H10)", async () => {
    const html = await rendu();
    const appels = [...html.matchAll(/href="(\/fr\/appel[^"]*)"/g)].map((m) => m[1]);
    expect(appels).toHaveLength(3);
    for (const a of appels) expect(a).toBe("/fr/appel");
    for (const depuis of ["journee-ia-heros", "journee-ia-recevez", "journee-ia-fin"]) {
      expect(html, depuis).toContain(
        `plausible-event-name=Appel+clic plausible-event-depuis=${depuis}"`,
      );
    }
  });

  it("chaque lien interne est une page sur disque ou une redirection de next.config.ts", async () => {
    const html = await rendu();
    const hrefs = [...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    const internes = hrefs.filter((h) => h.startsWith("/") && !h.startsWith("//"));
    expect(internes.length).toBeGreaterThan(15);
    for (const h of internes) {
      const sansLocale = h.replace(/^\/fr(?=\/|$|#|\?)/, "") || "/";
      expect(lienResolu(sansLocale), h).toBe(true);
    }
    const externes = hrefs.filter((h) => /^https?:/.test(h));
    expect(externes).toEqual([]);
  });

  it("la FAQ visible est exactement le FAQPage (8 questions en haut, 6 remises en bas, même texte)", async () => {
    const html = await rendu();
    const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
      (m) => texteDe(m[1]!).replace(/\s+/g, " ").trim(),
    );
    expect(visibles).toHaveLength(14);
    // Les 8 questions du haut restent dans leur section ; les 6 remises sont en bas de page (refonte GEO lot 3).
    expect(html.match(/"@type":"FAQPage"/g)).toHaveLength(1);
    const bas = html.slice(html.indexOf("data-faq-retrouvee"));
    expect(html.indexOf("data-faq-retrouvee")).toBeGreaterThan(html.indexOf('id="faq"'));
    expect(bas.match(/<summary data-faq-q="">/g)).toHaveLength(6);
    const haut = html.slice(0, html.indexOf("data-faq-retrouvee"));
    expect(haut.match(/<summary data-faq-q="[^"]*">/g)).toHaveLength(8);
    const faq = jsonLdJourneeIa2027()[2] as {
      mainEntity: { name: string; acceptedAnswer: { text: string } }[];
    };
    const sansEspaces = (x: string) => x.replace(/\s+/g, "");
    expect(faq.mainEntity.map((q) => sansEspaces(q.name))).toEqual(visibles.map(sansEspaces));
    const reponses = [
      ...html.matchAll(/<(?:div class="reponse"|p) data-faq-a="[^"]*">([\s\S]*?)<\/(?:div|p)>/g),
    ].map((m) => texteDe(m[1]!));
    expect(reponses.map(sansEspaces)).toEqual(
      faq.mainEntity.map((q) => sansEspaces(q.acceptedAnswer.text)),
    );
  });

  it("JSON-LD dans le HTML : Service + Offer (prix de pricing.ts), WebPage, FAQPage, fil d'Ariane ; aucune Organization", async () => {
    const html = await rendu();
    const blocs = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ].map((m) => m[1]!);
    const types = blocs.join(" ");
    for (const t of ["Service", "Offer", "WebPage", "FAQPage", "BreadcrumbList"]) {
      expect(types, t).toContain(`"@type":"${t}"`);
    }
    expect(types).not.toContain('"@type":"Organization"');
    expect(types).toContain(`"price":"${JOURNEE_IA_TIER.priceFlat}"`);
    expect(types).not.toMatch(/prix unique|2 à 4/);
  });

  it("images : dimensions réservées, texte alternatif sur chaque scène", async () => {
    const html = await rendu();
    const imgs = [...html.matchAll(/<img [^>]*>/g)].map((m) => m[0]);
    expect(imgs.length).toBeGreaterThan(8);
    for (const i of imgs) {
      expect(i, i).toMatch(/width="\d+"/);
      expect(i, i).toMatch(/height="\d+"/);
      expect(i, i).toMatch(/alt="/);
    }
    for (const s of [
      "scene-matin",
      "scene-apres-midi",
      "scene-soir",
      "scene-apres",
      "scene-avant",
      "scene-structures",
    ]) {
      const img = imgs.find((i) => i.includes(s));
      expect(img, s).toBeDefined();
      expect(img, s).not.toMatch(/alt=""/);
    }
  });
});

describe("textes validés le 29/12/2026", () => {
  const plat = async () => texteDe(await rendu()).replace(/\s+/g, " ");

  it("ni « 3 à 5 » ni « jamais un gain à l’avance » sur la page, balisage compris", async () => {
    const html = await rendu();
    for (const t of [texteDe(html), JSON.stringify(jsonLdJourneeIa2027())]) {
      expect(t).not.toMatch(/\b3\s?(à|-)\s?5\b/);
      expect(t).not.toMatch(/jamais un gain/i);
    }
  });

  it("la promesse des 10 000 € n'est écrite qu'une fois dans le corps visible", async () => {
    // Hors conditions et questions (les métadonnées et le balisage sont retirés par `texteDe`).
    const corps = (await rendu())
      .replace(/<details class="repli">[\s\S]*?<\/details>/, " ")
      .replace(/<section class="band faq"[\s\S]*?<\/section>/, " ");
    const t = texteDe(corps.slice(0, corps.indexOf("data-faq-retrouvee"))).replace(/\s+/g, " ");
    expect(
      t.match(/10 000 € HT de gains identifiés par an au moins, sinon remboursée/g),
    ).toHaveLength(1);
    expect(t).not.toMatch(/remboursée intégralement/);
    expect(await plat()).toContain("elles ne comptent pas dans les 10 000 €.");
  });

  it("les ancres visées existent", async () => {
    const html = await rendu();
    for (const id of [
      "conditions",
      "bras-droit",
      "gains",
      "deroule",
      "faq",
      "appel-final",
      "qui-vient",
    ]) {
      expect(html, id).toContain(` id="${id}"`);
    }
  });

  it("l’astérisque ouvre les conditions : l’ancre est DANS le bloc replié, pas sur lui", async () => {
    const html = await rendu();
    expect(html).toMatch(
      /<details class="repli"><summary>[^<]*<\/summary><div class="cont" id="conditions">/,
    );
  });

  it("déduction : le seuil du devis est dans la ligne visible au téléphone, une seule fois", async () => {
    const html = await rendu();
    const seuil = `d’au moins ${formatAmount(SEUIL_DEVIS_DEDUCTION_EUR, "fr", { compact: true })} HT`;
    const ligne = [...html.matchAll(/<li class="ligne">[\s\S]*?<\/li>/g)]
      .map((m) => m[0])
      .find((l) => l.includes("déduits de la suite"))!;
    expect(ligne).toContain(seuil);
    const note = html.match(/<p class="g-note">[\s\S]*?<\/p>/)![0];
    expect(note).not.toMatch(/5\s000/);
  });

  it("AI Act : bloc formation et question, jamais dans le titre ni les métadonnées", async () => {
    const html = await rendu();
    expect(html.match(/<article class="chap inv" id="aprem"[\s\S]*?<\/article>/)![0]).toContain(
      "(AI Act)",
    );
    expect(FAQ_RETROUVEE_JOURNEE.some((f) => f.r.includes(contenu.PHRASE_AI_ACT))).toBe(true);
    const horsTexte = [
      contenu.TITRE_META,
      contenu.DESCRIPTION_META,
      contenu.OG_IMAGE_ALT,
      ...html.match(/<h[1-3][\s\S]*?<\/h[1-3]>/g)!,
    ].join(" ");
    expect(horsTexte).not.toMatch(/AI Act|règlement européen/i);
    expect(await plat()).not.toMatch(/conforme|obligatoire|amende\b/i);
  });
});

describe("classes et carte", () => {
  it("classes composées bien séparées ; carte partagée au style apporteurs", async () => {
    const html = await rendu();
    expect(html).toContain("chap inv");
    expect(html).toContain("nd sg");
    expect(html).not.toMatch(/chapinv|ndsg/);
    const src = lire("Corps.tsx");
    expect(src).toContain('<CarteFranceUnique usage="collaborateurs"');
    expect(src).not.toContain("<CarteHub");
  });

  it("sans fiche (base absente ou vide) : la carte de référence, comme à l'accueil, jamais un bloc vide", async () => {
    const html = await rendu();
    const bloc = html.match(/<section class="band vient"[\s\S]*?<\/section>/)![0];
    expect(bloc).toContain('<div class="carte-j">');
    expect(bloc).toContain("data-carte-france-unique");
    expect(bloc).toContain("data-carte-reference");
    expect(bloc).toContain('class="vient-c"');
    expect(html).not.toContain("vient-c--seul");
  });
});

describe("métadonnées et interrupteur", () => {
  it("titre ≤ 45 caractères (le gabarit ajoute la marque), description 120 à 160, mot-clé en tête", () => {
    expect(contenu.TITRE_META.length).toBeLessThanOrEqual(45);
    expect(contenu.TITRE_META.startsWith("Journée IA")).toBe(true);
    expect(contenu.DESCRIPTION_META.length).toBeGreaterThanOrEqual(120);
    expect(contenu.DESCRIPTION_META.length).toBeLessThanOrEqual(160);
  });

  it('page.tsx : deux blocs pageNouvelle("journee-ia"…), import dynamique de _v2027, aucun import statique', () => {
    const src = sansCommentaires(readFileSync(PAGE, "utf8"));
    expect(src.match(/pageNouvelle\("journee-ia"/g)).toHaveLength(2);
    expect(src).toContain('await import("./_v2027/Corps")');
    expect(src).toContain('await import("./_v2027/meta-2027")');
    expect(src).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
  });

  it("premier contact : la micro-ligne vient de PREMIER_CONTACT", () => {
    expect(contenu.PREMIER_ECHANGE.toLowerCase().startsWith(PREMIER_CONTACT.slice(0, 20))).toBe(
      true,
    );
  });

  it("aucun « use client » dans _v2027", () => {
    for (const f of ["Corps.tsx", "contenu-2027.ts", "jsonld-2027.ts", "meta-2027.ts"]) {
      expect(lire(f), f).not.toMatch(/["']use client["']/);
    }
  });
});

describe("finition visuelle (22/12/2026)", () => {
  const PUBLIC = resolve(DOSSIER, "../../../../../public/refonte/pages");
  const feuille = readFileSync(resolve(PUBLIC, "journee-ia.css"), "utf8");

  it("titre à mot d'accent souligné ; la carte brique garde le montant d'un seul tenant", async () => {
    const html = await rendu();
    const h1 = html.match(/<h1[\s\S]*?<\/h1>/)![0];
    expect(h1).toContain(`<span class="soul"><em class="acc">${contenu.H1.accent}</em><svg`);
    expect(html).toContain(`<b>${contenu.SEUIL_EUR}</b>`);
  });

  it("haut illustré (REFONTE-434) : image prioritaire aux deux cadrages, prix sur l'image, plus de sceau", async () => {
    const html = await rendu();
    const image = html.match(/<picture>[\s\S]*?<\/picture>/)![0];
    expect(image).toContain("hero-journee-m.svg");
    expect(image).toContain("hero-journee-d.svg");
    expect(image).toMatch(/fetchpriority="high"/i);
    expect(image).not.toContain('loading="lazy"');
    expect(image).not.toContain('alt=""');
    for (const f of ["hero-journee-d.svg", "hero-journee-m.svg"]) {
      expect(readFileSync(resolve(PUBLIC, "journee-ia", f), "utf8")).toContain("<svg");
    }
    const prix = html.match(/<p class="hj-prix">[\s\S]*?<\/p>/)![0];
    expect(prix).toContain(contenu.PRIX_HT);
    expect(html).not.toContain('class="tampon"');
    expect(html).toContain("/refonte/pages/accueil/visuels/dir-a/hero-d.svg");
  });

  it("renvois « * » en ligne (jamais seuls en début de ligne), contour de focus lisible sur fond sombre", () => {
    expect(feuille).toMatch(/\.p27 a\.ast,[\s\S]*?display: inline;/);
    expect(feuille).toMatch(
      /\.p27 \.encre :focus-visible,[\s\S]*?outline-color: var\(--color-pep-safran\)/,
    );
  });

  it("« recevez » : sans le détail (téléphone), aucune ligne ne finit par une virgule ou un deux-points", async () => {
    for (const l of contenu.RECEVEZ.lignes) expect(l.fort, l.fort).not.toMatch(/[,:]\s*$/);
    // À l'ordinateur, la phrase entière est inchangée ; la virgule disparaît avec le détail.
    const lignes = [...(await rendu()).matchAll(/<li class="ligne">[\s\S]*?<\/li>/g)].map((m) =>
      m[0].replace(/<[^>]+>/g, "").trim(),
    );
    expect(lignes).toContain("Votre entreprise sur Axion-IA.com, avec votre accord écrit.");
    expect(feuille).toMatch(
      /@media \(max-width: 767px\) \{\s*\.p27 \.ligne p b \.liaison \{\s*display: none;/,
    );
  });

  it("la police des titres est préchargée (premier écran sans glissement)", () => {
    expect(sansCommentaires(lire("Corps.tsx"))).toContain(
      'preload("/refonte/polices/manrope-latin-var.woff2"',
    );
  });
});
