/**
 * Pages de cas À CONTENU ENRICHI (spécification GEO, lot A de la série 1) : les trois champs annoncés
 * (`definition`, `demonstration.sortie.titre`, `chiffre_public`), le rendu dans les cinq gabarits, le JSON-LD
 * cohérent avec le texte visible. Rendu serveur (HTML statique) : ce que reçoit un moteur sans JavaScript.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _p, ...reste }: Record<string, unknown>) => (
    <a href={String(href)} {...reste}>
      {children as React.ReactNode}
    </a>
  ),
}));

import { PageCas } from "@/app/[locale]/cas-concrets/_v2027/PageCas";
import * as textes from "@/app/[locale]/cas-concrets/_v2027/textes";
import { tousLesCas } from "@/lib/cas-concrets/chargeur";
import {
  enrichiParId,
  idsEnrichis,
  idsPretsAPublier,
  validerEnrichis,
} from "@/lib/cas-concrets/chargeur-enrichis";
import {
  AUTEUR_CAS,
  avecTextesReecrits,
  cheminImageExemple,
  textesPublicsEnrichi,
  tournuresInterditesEnrichi,
} from "@/lib/cas-concrets/enrichi";
import { secteursDuCas } from "@/lib/cas-concrets/facettes";
import { gabaritDuGain } from "@/lib/cas-concrets/gabarits";
import { versCarte } from "@/lib/cas-concrets/liste";
import { TOURNURES_INTERDITES, tournuresInterdites } from "@/lib/cas-concrets/mots-interdits";
import {
  MENTION_EXEMPLE,
  descriptionMeta,
  imagePartage,
  jsonLdCas,
  titreMeta,
  urlCas,
} from "@/lib/cas-concrets/seo";
import {
  GAINS,
  type CasConcret,
  type CasEnrichi,
  type ChiffrePublic,
} from "@/lib/cas-concrets/types";
import { VAGUES } from "@/lib/cas-concrets/vagues-config";
import { SITE_URL } from "@/lib/site-url";

const RACINE = path.resolve(__dirname, "../../../../../..");
const catalogue = tousLesCas();
const parId = new Map(catalogue.map((c) => [c.id, c]));
const dates = { publication: "2027-01-12", modification: "2027-01-12" };
const LOT_A = ["AA-09", "AA-11", "AA-14", "CV-11", "OC-18"];
/** Tout ce qui est livré : les cas des treize vagues (le lot A y est). */
const LIVRES = VAGUES.flatMap((v) => [...v.cas]).sort();
const DOSSIER = path.join(RACINE, "src/content/cas-concrets/enrichis");
const lireFichier = (id: string) =>
  JSON.parse(readFileSync(path.join(DOSSIER, `${id}.json`), "utf8")) as CasEnrichi;

const affiche = (id: string, enrichi: CasEnrichi = enrichiParId(id)!) => ({
  cas: avecTextesReecrits(parId.get(id)!, enrichi),
  enrichi,
});
const proches = (id: string) =>
  LOT_A.filter((x) => x !== id)
    .slice(0, 3)
    .map((x) => versCarte(affiche(x).cas));
const rendre = (cas: CasConcret, enrichi: CasEnrichi, id = cas.id) =>
  renderToStaticMarkup(<PageCas cas={cas} enrichi={enrichi} dates={dates} proches={proches(id)} />);
const rendreId = (id: string) => rendre(affiche(id).cas, affiche(id).enrichi);
const decoder = (s: string) =>
  s
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
const texteSeul = (html: string) =>
  decoder(
    html
      .replace(/<script[\s\S]*?<\/script>/g, " ")
      .replace(/<style[\s\S]*?<\/style>/g, " ")
      // Le mot d'accent est en ligne : son `<em>` n'ajoute aucune espace à l'écran.
      .replace(/<\/?em\b[^>]*>/g, "")
      .replace(/<[^>]+>/g, " "),
  ).replace(/[ \t\r\n]+/g, " ");
const dedans = (html: string, motif: RegExp) =>
  [...html.matchAll(motif)].map((m) => decoder(m[1]!.replace(/<[^>]+>/g, "")).trim());
const graphe = (html: string): Array<Record<string, unknown>> =>
  [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
    (m) => {
      const d = JSON.parse(m[1]!) as { "@graph"?: Array<Record<string, unknown>> };
      return d["@graph"] ?? [d as Record<string, unknown>];
    },
  );

/** Chiffre public de TEST : il ne sert qu'à prouver le rendu du bloc quand il existe. */
const CHIFFRE_DE_TEST: ChiffrePublic = {
  phrase: "Phrase de test qui nomme sa source, selon l'Organisme de test.",
  valeur: "12,5 jours",
  periode: "période de test",
  source: "Organisme de test",
  titre: "Document de test",
  url: "https://example.org/document-de-test.pdf",
  publie_le: "2026-09-24",
  consulte_le: "2026-12-22",
  extrait: "Extrait de test.",
};

describe("contenus enrichis branchés (toutes les vagues)", () => {
  it("les fichiers livrés sont ceux des vagues, chargés et reliés au catalogue", () => {
    const fichiers = readdirSync(DOSSIER).map((f) => f.replace(/\.json$/, ""));
    expect(fichiers.sort()).toEqual(LIVRES);
    expect(idsEnrichis().sort()).toEqual(LIVRES);
    expect(idsPretsAPublier().sort()).toEqual(LIVRES);
    for (const id of LIVRES) {
      const e = enrichiParId(id)!;
      expect(e.id).toBe(id);
      expect(parId.has(id)).toBe(true);
      expect(e.relecteur).toBeNull();
      expect(e.questions_longues).toHaveLength(5);
    }
  });

  // Seules les espaces insécables, posées au chargement, s'ajoutent au fichier.
  it("le chargeur rend le fichier tel quel", () => {
    for (const id of LIVRES) {
      const fichier = JSON.parse(
        readFileSync(path.join(RACINE, "src/content/cas-concrets/enrichis", `${id}.json`), "utf8"),
      ) as CasEnrichi;
      const charge = JSON.stringify(enrichiParId(id));
      expect(JSON.parse(charge.replaceAll("\u00a0", " "))).toEqual(fichier);
      // Aucune ponctuation double, aucun « % » ni « € » ne peut passer seul à la ligne.
      const affiches = textesPublicsEnrichi(enrichiParId(id)!).join("\n");
      expect(affiches.match(/ [;:!?»]|« |\d [%€]/g), id).toBeNull();
    }
  });

  /*
   * UN SEUL parcours de tous les cas livrés, par lots. Les défauts sont rassemblés (identifiant et message) pour
   * que l'échec les nomme tous.
   */
  it("chaque cas livré : schéma, image 1 200 × 630, un H1, la mention, JSON-LD, aucun mot interdit", () => {
    const TAILLE_LOT = 50;
    const defauts: string[] = [];
    let parcourus = 0;
    for (let debut = 0; debut < LIVRES.length; debut += TAILLE_LOT) {
      const lot = LIVRES.slice(debut, debut + TAILLE_LOT);
      validerEnrichis(Object.fromEntries(lot.map((id) => [id, lireFichier(id)])), (id) =>
        parId.has(id),
      );
      for (const id of lot) {
        parcourus += 1;
        try {
          const { cas, enrichi } = affiche(id);
          const html = rendreId(id);
          const texte = texteSeul(html);
          expect(dedans(html, /<h1[^>]*>([\s\S]*?)<\/h1>/g)).toEqual([enrichi.titre_question]);
          expect(texte).toContain("Exemple type, non tiré d'un client réel.");
          // `graphe` lève si un bloc JSON-LD est illisible.
          const types = graphe(html).map((n) => n["@type"]);
          for (const t of ["WebPage", "Article", "ImageObject", "FAQPage", "BreadcrumbList"])
            expect(types).toContain(t);
          const image = cheminImageExemple(cas.slug);
          const images = [...html.matchAll(/<img [^>]*src="([^"]+)"/g)].map((m) => m[1]!);
          expect(images).toContain(image);
          for (const src of images)
            expect(existsSync(path.join(RACINE, "public", src)), src).toBe(true);
          const octets = readFileSync(path.join(RACINE, "public", image));
          expect([octets.readUInt32BE(16), octets.readUInt32BE(20)]).toEqual([1200, 630]);
          expect(octets.length).toBeLessThan(300_000);
          expect(tournuresInterdites(texte)).toEqual([]);
          expect(tournuresInterditesEnrichi(enrichi)).toEqual([]);
        } catch (erreur) {
          defauts.push(`${id} : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
        }
      }
    }
    expect(parcourus).toBe(517);
    expect(defauts).toEqual([]);
  }, 60_000);
});

describe("les trois champs : schéma", () => {
  const base = () => structuredClone(enrichiParId("AA-09")!) as Record<string, unknown>;
  const valider = (e: Record<string, unknown>) => () => validerEnrichis({ "AA-09": e }, () => true);

  it("`definition` est obligatoire et non vide", () => {
    const sans = base();
    delete sans["definition"];
    expect(valider(sans)).toThrow(/definition/);
    expect(valider({ ...base(), definition: "  " })).toThrow(/definition/);
  });

  it("`demonstration.sortie.titre` est obligatoire ; chaque ligne a autant de cellules que de colonnes", () => {
    const sans = base() as { demonstration: { sortie: { titre?: string; lignes: string[][] } } };
    delete sans.demonstration.sortie.titre;
    expect(valider(sans)).toThrow(/demonstration\.sortie\.titre/);
    const bancal = base() as { demonstration: { sortie: { lignes: string[][] } } };
    bancal.demonstration.sortie.lignes[0] = ["une", "deux"];
    expect(valider(bancal)).toThrow(/autant de cellules/);
  });

  it("`chiffre_public` vaut `null` ou un chiffre COMPLET et sourcé ; jamais absent, jamais à moitié", () => {
    expect(valider({ ...base(), chiffre_public: null })).not.toThrow();
    expect(valider({ ...base(), chiffre_public: CHIFFRE_DE_TEST })).not.toThrow();
    const absent = base();
    delete absent["chiffre_public"];
    expect(valider(absent)).toThrow(/chiffre_public/);
    expect(valider({ ...base(), chiffre_public: {} })).toThrow(/chiffre_public/);
    expect(
      valider({ ...base(), chiffre_public: { ...CHIFFRE_DE_TEST, url: "pas une adresse" } }),
    ).toThrow(/chiffre_public\.url/);
    expect(valider({ ...base(), chiffre_public: 0 })).toThrow(/chiffre_public/);
  });

  it("un contenu enrichi sans cas au catalogue, ou rangé sous un autre identifiant, est refusé", () => {
    expect(() => validerEnrichis({ "AA-09": base() }, () => false)).toThrow(/absent du catalogue/);
    expect(() => validerEnrichis({ "AA-10": base() }, () => true)).toThrow(/identifiant AA-09/);
  });
});

describe.each(LOT_A)("page du cas enrichi %s", (id) => {
  const { cas, enrichi } = affiche(id);
  const html = rendreId(id);
  const texte = texteSeul(html);

  it("un seul H1 : la question ; le titre du cas en ligne d'appui ; la mention visible", () => {
    expect(dedans(html, /<h1[^>]*>([\s\S]*?)<\/h1>/g)).toEqual([enrichi.titre_question]);
    expect(html).toMatch(/<h1[^>]*id="hero-heading"/);
    expect(dedans(html, /<p class="cc-appui">([\s\S]*?)<\/p>/g)).toEqual([cas.titre]);
    expect(texte).toContain(MENTION_EXEMPLE);
    expect(texte).toContain(textes.LIBELLES.fictif);
  });

  it("`definition` : une phrase affichée JUSTE SOUS la réponse directe", () => {
    expect(dedans(html, /<p class="cc-bref-t" data-en-bref="true">([\s\S]*?)<\/p>/g)).toEqual([
      enrichi.reponse_directe,
    ]);
    expect(dedans(html, /<p class="cc-def" data-definition="true">([\s\S]*?)<\/p>/g)).toEqual([
      enrichi.definition,
    ]);
    // Rien entre les deux : la définition est l'élément qui suit immédiatement la réponse directe.
    expect(html).toMatch(/data-en-bref="true">[^<]*<\/p><p class="cc-def" data-definition="true">/);
  });

  it("`demonstration.sortie.titre` est le <caption> du tableau de démonstration, et le tableau est entier", () => {
    const s = enrichi.demonstration.sortie;
    expect(html.match(/<table[\s>]/g)).toHaveLength(1);
    expect(dedans(html, /<caption>([\s\S]*?)<\/caption>/g)).toEqual([s.titre]);
    expect(html).toMatch(/<table id="cc-demo-tableau"[^>]*><caption>/);
    expect(dedans(html, /<th scope="col"[^>]*>([\s\S]*?)<\/th>/g)).toEqual(s.colonnes);
    const corps = html.slice(html.indexOf("<tbody"), html.indexOf("</tbody>"));
    const lignes = corps.split("</tr>").filter((l) => l.includes("<tr"));
    expect(lignes.map((l) => dedans(l, /<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g))).toEqual(s.lignes);
    // Sur téléphone, chaque valeur est précédée du nom de sa colonne.
    for (const c of s.colonnes.slice(1)) expect(decoder(html)).toContain(`data-col="${c}"`);
  });

  it("le bloc chiffre suit `chiffre_public` : absent s'il vaut `null`, sinon sourcé", () => {
    const chiffre = enrichi.chiffre_public;
    if (chiffre) {
      expect(html.match(/data-chiffre-public/g)).toHaveLength(1);
      expect(texte).toContain(chiffre.phrase.replace(/[ \t\r\n]+/g, " "));
      expect(decoder(html)).toContain(`href="${chiffre.url}"`);
      expect(texte).toContain(textes.LIBELLES.source);
      expect(JSON.stringify(jsonLdCas(cas, dates, enrichi))).toContain('"citation"');
    } else {
      expect(html).not.toMatch(/class="cc-chiffre|data-chiffre-public/);
      expect(texte).not.toContain(textes.LIBELLES.source);
      expect(texte).not.toMatch(/consulté le/);
      expect(JSON.stringify(jsonLdCas(cas, dates, enrichi))).not.toMatch(/citation/);
    }
    expect(texte).not.toMatch(/undefined|null|NaN/);
    // Le motif du `null` est une note de rédaction : il ne s'affiche pas.
    if (enrichi.motif) expect(texte).not.toContain(enrichi.motif);
    expect(JSON.stringify(jsonLdCas(cas, dates, enrichi))).not.toMatch(/null/);
  });

  it("le contenu enrichi est affiché TEL QUEL", () => {
    const d = enrichi.demonstration;
    for (const t of [
      enrichi.role_ia,
      ...d.entree,
      ...d.traitement,
      d.lecture,
      ...enrichi.prerequis,
      ...enrichi.limites,
      ...enrichi.questions_longues.flatMap((q) => [q.question, q.reponse]),
      enrichi.image.legende,
      // Le résumé court réécrit sert aux cartes du hub et des listes, pas à la page du cas (modèle § 1).
      ...Object.entries(enrichi.textes_reecrits)
        .filter(([cle]) => cle !== "resume_court")
        .flatMap(([, v]) => v)
        .filter((t): t is string => typeof t === "string"),
    ])
      expect(texte, t.slice(0, 40)).toContain(t.replace(/[ \t\r\n]+/g, " "));
    expect(versCarte(cas).resume).toBe(enrichi.textes_reecrits.resume_court ?? cas.resume_court);
  });

  it("les H2 sont les sept intertitres du cas ; aucun saut de niveau ; ni liens ni appel en H2", () => {
    const h2 = dedans(html, /<h2[^>]*>([\s\S]*?)<\/h2>/g);
    expect([...h2].sort()).toEqual(Object.values(enrichi.intertitres).sort());
    const niveaux = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
    niveaux.forEach((n, i) => {
      if (i > 0) expect(n - niveaux[i - 1]!).toBeLessThanOrEqual(1);
    });
  });

  it("ordre : le gain, la démonstration et le problème vécu (selon la forme), le moyen, les conditions", () => {
    const rang = (x: string) => html.indexOf(`id="${x}"`);
    for (const x of ["gain", "demonstration", "situation", "moyen", "conditions", "questions"])
      expect(rang(x), x).toBeGreaterThan(0);
    const problemeAvant = enrichi.forme === "echange" || enrichi.forme === "controle";
    expect(rang("gain")).toBeLessThan(Math.min(rang("demonstration"), rang("situation")));
    expect(rang("situation") < rang("demonstration")).toBe(problemeAvant);
    expect(Math.max(rang("demonstration"), rang("situation"))).toBeLessThan(rang("moyen"));
    expect(rang("moyen")).toBeLessThan(rang("conditions"));
    expect(rang("conditions")).toBeLessThan(rang("questions"));
  });

  it("l'image de l'exemple : dimensions posées, texte alternatif et légende de la source", () => {
    // La scène décorative du bandeau de nuit (alt vide) n'est pas une image du cas.
    const img = (html.match(/<img [^>]*>/g) ?? []).filter(
      (i) => !i.includes('class="p27-nuit-fen"'),
    );
    expect(img).toHaveLength(1);
    expect(img[0]).toContain(`src="${cheminImageExemple(cas.slug)}"`);
    expect(img[0]).toMatch(/width="1200"/);
    expect(img[0]).toMatch(/height="630"/);
    expect(decoder(img[0]!)).toContain(`alt="${enrichi.image.alt}"`);
    expect(dedans(html, /<figcaption>([\s\S]*?)<\/figcaption>/g)).toContain(enrichi.image.legende);
  });

  it("signature : Williams Jullin, sans « Relu par » ; aucun témoignage, aucun client", () => {
    expect(texte).toContain("Par Williams Jullin, fondateur d'Axion-IA.com");
    expect(html).toContain(`href="${AUTEUR_CAS.href}"`);
    expect(texte).not.toMatch(/Relu par|relecteur|témoignage|nos clients|cas clients?/i);
    expect(JSON.stringify(jsonLdCas(cas, dates, enrichi))).not.toMatch(/reviewedBy|Review"/);
  });

  it("maillage et sobriété : l'appel, le hub, deux offres au plus, des cas proches en cartes, zéro script", () => {
    expect(html).toContain('href="/fr/appel"');
    expect(html).toContain('href="/fr/cas-concrets"');
    expect(texte).toContain(textes.APPEL_FINAL.devis);
    // La liste des offres seule : l'appel final (bandeau de nuit) suit, avec son unique lien.
    const offres = html.match(/<div class="cc-offres">[\s\S]*?<\/ul>/)?.[0] ?? "";
    expect((offres.match(/<a /g) ?? []).length).toBeGreaterThan(0);
    expect((offres.match(/<a /g) ?? []).length).toBeLessThanOrEqual(2);
    const cartes = html.match(/<ul class="cc-grille cc-grille--proches">[\s\S]*?<\/ul>/)?.[0] ?? "";
    expect((cartes.match(/<a /g) ?? []).length).toBe(3);
    expect((cartes.match(/<svg class="cc-scene/g) ?? []).length).toBe(3);
    const dessins = [...cartes.matchAll(/cc-scene--([a-z]+)/g)].map((m) => m[1]);
    expect(new Set(dessins).size, "jamais deux fois le même dessin").toBe(3);
    expect(cartes).not.toContain("cc-carte-r");
    const portes = html.match(/<ul class="cc-portes">[\s\S]*?<\/ul>/)?.[0] ?? "";
    expect((portes.match(/<a /g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(html.replace(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g, "")).not.toMatch(
      /<script|onclick=/,
    );
    for (const svg of html.match(/<svg[^>]*>/g) ?? [])
      expect(svg).toMatch(/role="img" aria-label="|aria-hidden="true"/);
  });

  it("JSON-LD cohérent avec le texte visible", () => {
    const g = graphe(html);
    const de = (type: string) => g.filter((n) => n["@type"] === type);
    expect(de("WebPage")).toHaveLength(1);
    expect(de("Article")).toHaveLength(1);
    expect(de("FAQPage")).toHaveLength(1);
    expect(de("BreadcrumbList")).toHaveLength(1);
    const page = de("WebPage")[0]!;
    const article = de("Article")[0]!;
    const image = de("ImageObject")[0]!;
    // Chaque texte balisé est un texte affiché, dans les mêmes mots.
    expect(page["name"]).toBe(enrichi.titre_question);
    expect(article["headline"]).toBe(enrichi.titre_question);
    expect(article["alternativeHeadline"]).toBe(cas.titre);
    expect(page["description"]).toBe(enrichi.reponse_directe);
    expect(article["description"]).toBe(enrichi.reponse_directe);
    expect(article["about"]).toMatchObject({
      "@type": "DefinedTerm",
      name: enrichi.requete_principale,
      description: enrichi.definition,
    });
    expect(page["hasPart"]).toMatchObject({
      "@type": "Table",
      name: enrichi.demonstration.sortie.titre,
      cssSelector: "#cc-demo-tableau",
    });
    for (const visible of [
      page["name"],
      page["description"],
      article["alternativeHeadline"],
      (article["about"] as { description: string }).description,
      (page["hasPart"] as { name: string }).name,
      image["caption"],
      article["disambiguatingDescription"],
    ])
      expect(texte).toContain(String(visible));
    expect(image["description"]).toBe(enrichi.image.alt);
    // Auteur : la personne qui signe, par son identifiant unique ; l'éditeur reste l'organisation.
    expect(article["author"]).toEqual({
      "@type": "Person",
      "@id": `${SITE_URL}/fr/equipe/williams#person`,
      name: "Williams Jullin",
      url: `${SITE_URL}/fr/equipe/williams`,
    });
    expect(article["publisher"]).toEqual({ "@id": `${SITE_URL}/#organization` });
    // Image : celle de l'exemple.
    expect(image["url"]).toBe(`${SITE_URL}${cheminImageExemple(cas.slug)}`);
    expect(image["width"]).toBe(1200);
    expect(image["height"]).toBe(630);
    // Questions : les cinq affichées, au caractère près.
    const faq = de("FAQPage")[0] as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    expect(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text])).toEqual(
      enrichi.questions_longues.map((q) => [q.question, q.reponse]),
    );
    // Dates : les mêmes que la date affichée.
    expect(article["dateModified"]).toBe(dates.modification);
    expect(html).toContain(`<time dateTime="${dates.modification}">`);
    expect(JSON.stringify(g)).not.toMatch(/"HowTo"|"Review"|"AggregateRating"|"WebSite"/);
  });

  it("balises : le titre d'onglet est la question, la description est celle de la source", () => {
    const t = titreMeta(cas, enrichi);
    expect(t.startsWith(enrichi.titre_question)).toBe(true);
    expect(t.length).toBeLessThanOrEqual(65);
    if (enrichi.titre_question.length <= 45)
      expect(t).toBe(`${enrichi.titre_question} · Axion-IA.com`);
    expect(descriptionMeta(cas, enrichi)).toBe(enrichi.meta_description);
    expect(imagePartage(cas, enrichi)).toEqual({
      url: `${SITE_URL}${cheminImageExemple(cas.slug)}`,
      largeur: 1200,
      hauteur: 630,
      alt: enrichi.image.alt,
    });
  });

  it("aucun « AI Act », aucune tournure interdite", () => {
    expect(texte).not.toMatch(
      /AI Act|IA Act|Tour France IA|interlocuteur unique|Diagnostic IA|Qualiopi/i,
    );
    expect(tournuresInterdites(texte)).toEqual([]);
  });
});

describe("`chiffre_public` renseigné", () => {
  const id = "OC-18";
  const enrichi: CasEnrichi = { ...enrichiParId(id)!, chiffre_public: CHIFFRE_DE_TEST };
  const { cas } = affiche(id, enrichi);
  const html = rendre(cas, enrichi);
  const texte = texteSeul(html);

  it("UN bloc chiffre : la valeur, la phrase qui nomme sa source, le lien vers le document, les dates", () => {
    expect(html.match(/data-chiffre-public/g)).toHaveLength(1);
    expect(texte).toContain(CHIFFRE_DE_TEST.phrase);
    expect(texte).toContain(CHIFFRE_DE_TEST.valeur);
    expect(html).toContain(`href="${CHIFFRE_DE_TEST.url}"`);
    expect(texte).toContain("publié le 24 septembre 2026");
    expect(texte).toContain("consulté le 22 décembre 2026");
    // Il prend la place de la scène, dans la bande du problème vécu.
    const bande = html.slice(html.indexOf('id="situation"'));
    expect(bande.indexOf("data-chiffre-public")).toBeGreaterThan(0);
    // L'extrait est une preuve de rédaction : il ne s'affiche pas.
    expect(texte).not.toContain(CHIFFRE_DE_TEST.extrait);
  });

  it("le JSON-LD cite la source du chiffre, et seulement alors", () => {
    const article = jsonLdCas(cas, dates, enrichi).find((n) => n["@type"] === "Article")!;
    expect(article["citation"]).toEqual({
      "@type": "CreativeWork",
      name: CHIFFRE_DE_TEST.titre,
      url: CHIFFRE_DE_TEST.url,
      datePublished: CHIFFRE_DE_TEST.publie_le,
      creditText: CHIFFRE_DE_TEST.source,
    });
    const sansChiffre: CasEnrichi = { ...enrichiParId(id)!, chiffre_public: null };
    const sans = jsonLdCas(cas, dates, sansChiffre).find((n) => n["@type"] === "Article")!;
    expect("citation" in sans).toBe(false);
  });
});

describe("les cinq gabarits rendent un contenu enrichi", () => {
  // Le lot A ne couvre que trois gains : pour les deux autres, on pose le contenu d'AA-09 sur un cas du gain voulu
  // (rendu de gabarit seulement ; ce mélange n'existe dans aucune donnée).
  const modele = enrichiParId("AA-09")!;
  const parGain = GAINS.map((g) => {
    const reel = LOT_A.map((id) => parId.get(id)!).find((c) => c.gain_principal === g);
    const cas = reel ?? catalogue.find((c) => c.gain_principal === g)!;
    // Sans chiffre public : le gabarit est contrôlé sans ce bloc (son rendu est testé plus haut).
    const enrichi: CasEnrichi = {
      ...(reel ? enrichiParId(reel.id)! : { ...modele, id: cas.id }),
      chiffre_public: null,
    };
    return [g, avecTextesReecrits(cas, enrichi), enrichi] as const;
  });

  it("le lot A couvre le chiffre d'affaires, la productivité et la rentabilité", () => {
    expect(new Set(LOT_A.map((id) => parId.get(id)!.gain_principal))).toEqual(
      new Set(["chiffre_d_affaires", "productivite", "rentabilite"]),
    );
  });

  it.each(parGain)("gabarit du gain %s", (gain, cas, enrichi) => {
    const html = rendre(cas, enrichi, "AA-09");
    expect(html).toContain(`data-gabarit="${gabaritDuGain(gain)}"`);
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html.match(/<h2[\s>]/g)).toHaveLength(7);
    expect(html.match(/<caption>/g)).toHaveLength(1);
    expect(html.match(/data-definition="true"/g)).toHaveLength(1);
    expect(html.match(/data-chiffre-public/g) ?? []).toHaveLength(enrichi.chiffre_public ? 1 : 0);
    for (const x of ["gain", "demonstration", "situation", "moyen", "conditions", "validation"])
      expect(html, x).toContain(`id="${x}"`);
    // Visuel avant texte : le premier écran porte son dessin, la démonstration son image.
    expect(html).toMatch(/<figure class="cc-visuel cc-visuel--/);
    expect(html).toContain('<figure class="cc-demo-img">');
  });

  it("deux gabarits ne posent pas la même suite de bandes", () => {
    const suites = parGain.map(([, cas, enrichi]) =>
      [...rendre(cas, enrichi, "AA-09").matchAll(/<section[^>]*class="([^"]*)"[^>]*>/g)]
        .map((m) => m[0])
        .join("|"),
    );
    expect(new Set(suites).size).toBe(5);
  });
});

describe("textes réécrits du catalogue", () => {
  it("`ligne_des_comptes` réécrite remplace celle du catalogue, sur la page aussi", () => {
    const { cas, enrichi } = affiche("CV-52");
    const origine = parId.get("CV-52")!.ligne_des_comptes!;
    const reecrite = enrichi.textes_reecrits.ligne_des_comptes!;
    expect(reecrite).not.toBe(origine);
    expect(cas.ligne_des_comptes).toBe(reecrite);
    const texte = texteSeul(rendreId("CV-52"));
    expect(texte).toContain(reecrite);
    expect(texte).not.toContain(origine);
  });

  it("`secteurs` et `tache` réécrits s'affichent ; les facettes restent celles du catalogue", () => {
    const origine = parId.get("AA-09")!;
    const modele = enrichiParId("AA-09")!;
    const enrichi: CasEnrichi = {
      ...modele,
      textes_reecrits: {
        ...modele.textes_reecrits,
        secteurs: ["Libellé réécrit sans famille"],
        tache: "Tâche réécrite.",
      },
    };
    expect(() => validerEnrichis({ "AA-09": enrichi }, () => true)).not.toThrow();
    const cas = avecTextesReecrits(origine, enrichi);
    expect(cas.secteurs).toEqual(["Libellé réécrit sans famille"]);
    expect(cas.tache).toBe("Tâche réécrite.");
    expect(secteursDuCas(cas)).toEqual(secteursDuCas(origine));
    const texte = texteSeul(rendre(cas, enrichi));
    expect(texte).toContain("Libellé réécrit sans famille");
    for (const s of origine.secteurs.filter((x) => x !== "toutes")) expect(texte).not.toContain(s);
  });
});

describe("garde des tournures interdites", () => {
  it("« AI Act » et « Tour France IA » sont dans la liste du garde", () => {
    const noms = TOURNURES_INTERDITES.map((t) => t.nom);
    expect(noms).toContain("AI Act");
    expect(noms).toContain("Tour France IA");
    expect(tournuresInterdites("conforme à l'AI Act")).toEqual(["AI Act"]);
  });

  it("le garde lit TOUS les champs neufs du contenu enrichi", () => {
    const e = structuredClone(enrichiParId("AA-09")!);
    e.definition = "Une définition garantie.";
    expect(tournuresInterditesEnrichi(e)).toEqual(["garanti"]);
    const f = structuredClone(enrichiParId("AA-09")!);
    f.demonstration.sortie.titre = "Exemple fictif : un tableau offert";
    expect(tournuresInterditesEnrichi(f)).toEqual(["offert"]);
    expect(textesPublicsEnrichi(enrichiParId("AA-09")!).length).toBeGreaterThan(60);
  });

  it("aucun texte écrit pour les pages ne porte « AI Act »", () => {
    expect(JSON.stringify(textes)).not.toMatch(/AI Act|IA Act/i);
    expect(tournuresInterdites(JSON.stringify(textes))).toEqual([]);
  });

  it("l'adresse d'un cas suit le modèle /fr/cas-concrets/<slug>", () => {
    expect(urlCas("a")).toBe(`${SITE_URL}/fr/cas-concrets/a`);
  });
});
