/**
 * `/fr/affiches-ia` : liste cohérente (fichiers, dimensions, textes uniques, sans montant), données structurées égales
 * à la page, page ouverte, affiches posées aussi sur leurs pages liées. Aucun nombre d'affiches écrit en dur.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { GET as plan } from "@/app/sitemap-images-services.xml/route";
import { AffichesDeLaPage } from "@/components/affiches/AffichesDeLaPage";
import {
  AFFICHES,
  AFFICHES_IA_OUVERTE,
  CHEMIN_AFFICHES,
  DOSSIER_AFFICHES,
  VUE_ENSEMBLE,
  affichesDe,
  srcAffiche,
} from "@/content/affiches";
import { CREDIT_AFFICHES } from "@/content/affiches-credit";
import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";
import { toutesLesSituations } from "@/lib/cas-concrets/situations-chargeur";
import { REFONTE } from "@/lib/refonte/pages";
import { SITE_URL } from "@/lib/seo";
import { pageStatiqueAuPlan } from "@/lib/seo/indexabilite-plan";
import { getRepresentativePageImage } from "@/lib/seo/page-images";
import { lireXmpJpeg } from "@/server/image-bank/xmp-jpeg";
import { lireXmpWebp } from "@/server/image-bank/xmp-webp";

import {
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import * as contenu from "../contenu-2027";
import { jsonLdAffiches2027 } from "../jsonld-2027";
import { CorpsAffiches2027 } from "../Corps";
import AffichesPage, { generateMetadata } from "../../page";

vi.mock("next-intl/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl/server")>()),
  setRequestLocale: () => {},
}));

const PUBLIC = join(process.cwd(), "public");
const MONTANT = /€|\beuros?\b|\d[\d\u00a0\u202f ]*(?:HT|TTC)\b/i;
const sansDoublon = (v: readonly string[]) => expect(new Set(v).size).toBe(v.length);

describe("liste des affiches", () => {
  it("les deux familles sont remplies et couvrent toute la liste", () => {
    const offres = affichesDe("offre");
    const situations = affichesDe("situation");
    expect(offres.length).toBeGreaterThan(0);
    expect(situations.length).toBeGreaterThan(0);
    expect(offres.length + situations.length).toBe(AFFICHES.length);
  });

  it("clés, noms de fichier, titres, textes alternatifs et légendes sont uniques", () => {
    for (const champ of ["cle", "fichier", "titre", "alt", "legende"] as const) {
      sansDoublon(AFFICHES.map((a) => a[champ]));
    }
    for (const a of AFFICHES) expect(a.fichier, a.cle).toMatch(/^[a-z0-9-]+$/);
  });

  it("texte alternatif court ; aucun montant dans un texte alternatif, une légende, un titre ou un nom", () => {
    for (const a of AFFICHES) {
      expect(a.alt.length, a.cle).toBeGreaterThanOrEqual(30);
      expect(a.alt.length, a.cle).toBeLessThanOrEqual(125);
      for (const t of [a.alt, a.legende, a.texte, a.titre, a.fichier])
        expect(t, a.cle).not.toMatch(MONTANT);
    }
    expect(VUE_ENSEMBLE.alt).not.toMatch(MONTANT);
    for (const cle of VUE_ENSEMBLE.cles) expect(AFFICHES.some((a) => a.cle === cle)).toBe(true);
  });

  it("chaque image existe, aux dimensions écrites, avec son crédit dans le fichier", async () => {
    const images = [...AFFICHES, { ...VUE_ENSEMBLE, cle: "vue-ensemble" }];
    for (const a of images) {
      const base = join(PUBLIC, DOSSIER_AFFICHES, a.fichier);
      for (const ext of ["jpg", "webp"]) {
        const octets = readFileSync(`${base}.${ext}`);
        const m = await sharp(octets).metadata();
        expect([m.width, m.height], `${a.fichier}.${ext}`).toEqual([a.largeur, a.hauteur]);
        const xmp = String(ext === "jpg" ? lireXmpJpeg(octets) : lireXmpWebp(octets));
        expect(xmp).toContain(CREDIT_AFFICHES.licence);
        expect(xmp).toContain(CREDIT_AFFICHES.droits);
      }
    }
    for (const a of AFFICHES) {
      for (const ext of ["jpg", "webp"]) {
        const f = join(PUBLIC, DOSSIER_AFFICHES, `${a.fichier}-800.${ext}`);
        expect(existsSync(f), f).toBe(true);
      }
    }
  });

  // Charte § 13.5 : aucun prix dans une image publique. Les pixels ne se relisent pas ici : c'est la fabrique (dépôt des
  // plans, `67-edition-web/fabrique-web.cjs`) qui échoue sur un prix. Ici, le poids : 300 Ko au plus en JPEG 1600 px.
  it("chaque JPEG pleine taille pèse 300 Ko au plus", () => {
    for (const a of AFFICHES) {
      const f = join(PUBLIC, DOSSIER_AFFICHES, `${a.fichier}.jpg`);
      expect(readFileSync(f).length, a.fichier).toBeLessThanOrEqual(300_000);
    }
  });

  it("le nombre de formations dessiné sur l'affiche Formations est toujours celui du catalogue", () => {
    // Si ce test rougit, l'image « Formations IA » est à refaire.
    expect(FORMATIONS_V2.length).toBe(22);
  });

  it("chaque flyer « situation » mène à une page de situation qui existe", () => {
    const slugs = new Set(toutesLesSituations().map((s) => s.slug));
    for (const a of affichesDe("situation")) {
      const slug = a.lien.chemin.replace("/cas-concrets/situations/", "");
      expect(slugs.has(slug), a.cle).toBe(true);
    }
  });
});

describe("page ouverte", () => {
  const params = Promise.resolve({ locale: "fr" });

  it("se rend, est indexable, au plan des pages, avec une adresse canonique", async () => {
    expect(AFFICHES_IA_OUVERTE).toBe(true);
    await expect(AffichesPage({ params })).resolves.toBeDefined();
    const meta = await generateMetadata({ params });
    expect(meta.robots).not.toMatchObject({ index: false });
    expect(String(meta.alternates?.canonical)).toMatch(/\/fr\/affiches-ia$/);
    expect(pageStatiqueAuPlan(CHEMIN_AFFICHES)).toBe(true);
    expect((REFONTE.pages as Record<string, string>)["affiches"]).toBe("nouvelle");
  });

  it("la version anglaise renvoie vers la page française", async () => {
    await expect(AffichesPage({ params: Promise.resolve({ locale: "en" }) })).rejects.toThrow(
      "NEXT_REDIRECT",
    );
  });

  it("le plan des images porte la galerie et chaque affiche sur sa page liée, même adresse", async () => {
    const xml = await plan().text();
    const bloc = (chemin: string) =>
      xml.split("<url>").find((b) => b.includes(`<loc>${SITE_URL}/fr${chemin}</loc>`)) ?? "";
    for (const a of AFFICHES) {
      const loc = `<image:loc>${SITE_URL}${srcAffiche(a)}</image:loc>`;
      expect(bloc(CHEMIN_AFFICHES), a.cle).toContain(loc);
      expect(bloc(a.lien.chemin), a.cle).toContain(loc);
    }
    expect(bloc(CHEMIN_AFFICHES)).toContain(VUE_ENSEMBLE.fichier);
  });

  it("sur la page liée : même fichier, ImageObject complet, jamais l'image principale", () => {
    for (const chemin of new Set(AFFICHES.map((a) => a.lien.chemin))) {
      const attendues = AFFICHES.filter((a) => a.lien.chemin === chemin);
      const html = renderToStaticMarkup(<AffichesDeLaPage chemin={chemin} />);
      expect(html.match(/<img /g), chemin).toHaveLength(attendues.length);
      for (const a of attendues) {
        expect(html).toContain(`src="${srcAffiche(a)}"`);
        expect(html).toContain(`"@id":"${SITE_URL}${srcAffiche(a)}#image"`);
        for (const champ of [
          "contentUrl",
          "creator",
          "creditText",
          "copyrightNotice",
          "license",
          "acquireLicensePage",
        ])
          expect(html).toContain(`"${champ}"`);
      }
      expect(getRepresentativePageImage(chemin)?.slot, chemin).not.toBe("affiche");
    }
    expect(renderToStaticMarkup(<AffichesDeLaPage chemin="/contact" />)).toBe("");
  });

  it("chaque page liée à une affiche appelle bien le composant", () => {
    const app = "src/app/[locale]";
    const pages: Record<string, string> = {
      "/journee-ia": "journee-ia/_v2027/Corps.tsx",
      "/formations": "formations/_v2027/CorpsHub.tsx",
      "/implementation/par-fonction": "implementation/par-fonction/_v2027/Corps.tsx",
      "/implementation": "implementation/_v2027/CorpsHub.tsx",
      "/audit": "audit/_v2027/Corps.tsx",
      "/tarifs": "tarifs/_v2027/Corps.tsx",
      "/ce-que-l-ia-fait": "ce-que-l-ia-fait/_v2027/Corps.tsx",
      "/un-a-un": "un-a-un/_v2027/Corps.tsx",
      "/faq/ai-act-2026": "faq/_v2027/CorpsAiAct.tsx",
    };
    for (const a of affichesDe("offre")) {
      const fichier = pages[a.lien.chemin];
      expect(fichier, a.cle).toBeDefined();
      expect(readFileSync(join(process.cwd(), app, fichier!), "utf8")).toContain(
        `<AffichesDeLaPage chemin="${a.lien.chemin}" />`,
      );
    }
  });
});

describe("corps et données structurées", () => {
  const html = renderToStaticMarkup(<CorpsAffiches2027 />);
  const texte = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ");
  const graphe = jsonLdAffiches2027();

  it("un seul H1, les deux parties, chaque image avec son texte alternatif et sa légende", () => {
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    for (const p of contenu.PARTIES) expect(texte).toContain(p.titre);
    expect(html.match(/<figcaption/g)).toHaveLength(AFFICHES.length);
    expect(html.match(/<img /g)).toHaveLength(AFFICHES.length + 1);
  });

  it("aucun mot interdit, aucun délai, aucun point d'exclamation", () => {
    const tout = [
      texte,
      ...textesDe(contenu),
      ...AFFICHES.flatMap((a) => [a.alt, a.legende, a.texte]),
    ];
    for (const t of tout) {
      expect(t).not.toMatch(/Qualiopi|CPF|OPCO|certifi|Grenoble|Diagnostic IA|abonnement|!/i);
      expect(t).not.toMatch(/\b\d+\s*(?:jours?|semaines?|mois|heures?)\b/i);
      expect(t).not.toMatch(/(?:\+33|\b0[1-9])(?:[ .]?\d\d){4}\b/);
    }
    // Le seul montant rendu vient de `pricing.ts` (La Journée IA) : jamais écrit à la main dans les sources.
    expect(trouverInterdits(texte.replace(contenu.PRIX_JOURNEE, " "))).toEqual([]);
    expect(texte.split(contenu.PRIX_JOURNEE)).toHaveLength(2);
    for (const f of [
      "src/content/affiches.ts",
      "src/app/[locale]/affiches-ia/_v2027/contenu-2027.ts",
    ]) {
      expect(readFileSync(join(process.cwd(), f), "utf8"), f).not.toMatch(/1[\s\u00a0\u202f]?490/);
    }
  });

  it("un ImageObject par image, mêmes textes que la page, licence et créateur, ni Offer ni prix", () => {
    const images = graphe.filter((n) => n["@type"] === "ImageObject") as ReadonlyArray<
      Record<string, unknown>
    >;
    expect(images).toHaveLength(AFFICHES.length + 1);
    for (const a of AFFICHES) {
      const n = images.find((i) => i.name === a.titre)!;
      expect(n.description).toBe(a.alt);
      expect(n.caption).toBe(a.legende);
      expect(n.license).toBe(CREDIT_AFFICHES.licence);
      expect(n.creator).toBeDefined();
    }
    const json = JSON.stringify(graphe);
    expect(json).not.toMatch(/"Offer"|"Product"|"price"/);
    expect(json).not.toMatch(MONTANT);
  });
});
