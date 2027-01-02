/**
 * Prestation × ville v2027 (5 familles, un gabarit) : un seul h1, valeurs interdites, aucun prix hors Journée IA (lu
 * des sources), pas de FAQPage, texte ≥ 16 px et pas de hex dans la feuille, famille = texte propre (pas de recopie),
 * indexation jamais plus ouverte qu'avant, interrupteur éteint, aucun import statique du nouveau corps.
 */
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../tests/unit/refonte/outils/garde-valeurs";
import { REGIONS } from "@/content/regions";
import { VILLES, getVille } from "@/content/villes";
import { estOutreMer, TITRE_MAX } from "@/content/villes/journee-ia-locale";
import { VILLES_PUBLIABLES_CAP } from "@/generated/villes-publiables";
import { REFONTE } from "@/lib/refonte/pages";

const apercu = vi.hoisted(() => ({ nouvelle: false }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => apercu.nouvelle,
  avecApercu: (_id: string, m: object) => ({ ...m, robots: { index: false, follow: false } }),
}));

import * as contenu from "../contenu";
import { CorpsPrestationVille2027 } from "../CorpsPrestationVille";
import { metaPrestationVille } from "../meta";
import { FAMILLES, type FamillePrestation } from "../contenu";
import { copieDeLaFamille, localReel } from "../donnees";
import {
  SECTEURS_INSEE,
  VILLES_INSEE,
  etablissementsInsee,
} from "@/content/villes/insee-etablissements";
import { ROBOTS_INDEXABLE } from "@/lib/seo/apercus-larges";

const DOSSIER = resolve(__dirname, "..");
const RACINE = resolve(DOSSIER, "../../..");
const FAMILLES_CLES = Object.keys(FAMILLES) as FamillePrestation[];
const texteDe = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/[\u202f\u00a0]/g, " ")
    .replace(/\s+/g, " ");
const jsonLd = (html: string): Array<Record<string, unknown>> =>
  [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
    (m) => {
      const o = JSON.parse(m[1]!.replace(/&quot;/g, '"')) as unknown;
      const g = (o as { "@graph"?: unknown[] })["@graph"];
      return (g ?? [o]) as Array<Record<string, unknown>>;
    },
  );

const triees = [...VILLES]
  .filter((v) => v.slug !== "grenoble")
  .sort((a, b) => b.population - a.population);
const echantillon = [
  ...triees.slice(0, 12),
  ...triees.filter((v) => !copieDeLaFamille(v, "audit")).slice(0, 3),
  ...REGIONS.filter((r) => estOutreMer(r.slug))
    .flatMap((r) => VILLES.filter((v) => v.region === r.slug))
    .slice(0, 2),
];
const pages = echantillon.flatMap((ville) =>
  FAMILLES_CLES.map((famille) => ({
    ville,
    famille,
    html: renderToStaticMarkup(<CorpsPrestationVille2027 ville={ville} famille={famille} />),
  })),
);

describe("prestation × ville v2027 : rendu", () => {
  it("échantillon non vide, 5 familles", () => {
    expect(echantillon.length).toBeGreaterThan(10);
    expect(FAMILLES_CLES).toHaveLength(5);
  });

  it("un seul h1, contenant la ville ; marqueur de bascule ; aucun script client", () => {
    for (const { ville, html } of pages) {
      expect(html.match(/<h1[ >]/g) ?? []).toHaveLength(1);
      expect(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])).toMatch(
        ville.nameFr.replace(/^(Le|Les) /, ""),
      );
      expect(html).toContain('data-refonte="2027"');
      expect(html).not.toMatch(/<script(?![^>]*application\/ld\+json)/);
    }
  });

  it("aucune valeur interdite dans le texte rendu (Diagnostic IA, garanti, offert, Qualiopi…)", () => {
    for (const { ville, famille, html } of pages) {
      const outreMer = estOutreMer(ville.region);
      const bruit = trouverInterdits(texteDe(html))
        // L'outre-mer porte la formule « sur demande » du registre ; le nom de la ville peut citer son propre mot.
        .filter((n) => !(outreMer && /outre-mer|étranger/.test(n)))
        .filter((n) => !/trio/.test(n))
        // Le prix de la Journée IA est LU de `journee-ia-commun` (jeton) : il apparaît au rendu, jamais en dur.
        .filter((n) => !/1 490/.test(n));
      expect([ville.slug, famille, bruit]).toEqual([ville.slug, famille, []]);
      expect(texteDe(html)).not.toMatch(/qualiopi|certifi|axion-ia(?!\.com)/i);
    }
  });

  it("le seul montant est celui de la Journée IA, lu des sources ; aucun prix sur l'outre-mer", () => {
    for (const { ville, html } of pages) {
      const montants = texteDe(html).match(/\d[\d ]*\s?€/g) ?? [];
      if (estOutreMer(ville.region)) expect(montants.some((m) => /490/.test(m))).toBe(false);
      for (const m of montants) expect(m).toMatch(/490|10 000/);
    }
  });

  it("pas de FAQPage ; BreadcrumbList = fil visible ; Service sans Offer ; un seul exemplaire de chaque nœud", () => {
    for (const { ville, famille, html } of pages) {
      const noeuds = jsonLd(html);
      const types = noeuds.map((n) => n["@type"]);
      expect(types).not.toContain("FAQPage");
      expect(types).not.toContain("LocalBusiness");
      expect(types.filter((t) => t === "BreadcrumbList")).toHaveLength(1);
      expect(types.filter((t) => t === "Service")).toHaveLength(1);
      const service = noeuds.find((n) => n["@type"] === "Service")!;
      expect(service["offers"]).toBeUndefined();
      const fil = noeuds.find((n) => n["@type"] === "BreadcrumbList")!;
      const noms = (fil["itemListElement"] as Array<{ name: string }>).map((i) => i.name);
      expect(noms.at(-1)).toBe(ville.nameFr);
      expect(noms).toContain(FAMILLES[famille].nom);
    }
  });

  it("les liens internes visent des pages qui existent sur disque", () => {
    const base = resolve(RACINE, "src/app/[locale]");
    const existe = (chemin: string): boolean => {
      let dir = base;
      for (const seg of chemin.split("/").filter(Boolean)) {
        const direct = resolve(dir, seg);
        try {
          readdirSync(direct);
          dir = direct;
          continue;
        } catch {
          const dyn = readdirSync(dir).find((n) => /^\[[^.\]]+\]$/.test(n));
          if (!dyn) return false;
          dir = resolve(dir, dyn);
        }
      }
      return readdirSync(dir).includes("page.tsx");
    };
    const vus = new Set<string>();
    for (const { html } of pages) {
      for (const m of html.matchAll(/href="\/fr([^"#?]*)/g)) vus.add(m[1] || "/");
    }
    const manquants = [...vus].filter((h) => h !== "/" && !existe(h));
    expect(manquants).toEqual([]);
  });

  it("chaque famille a ses propres étapes, tâches et questions (aucune recopie entre familles)", () => {
    const lots = FAMILLES_CLES.map((k) => FAMILLES[k]);
    for (const champ of ["etapes", "taches", "faq"] as const) {
      const tout = lots.flatMap((l) => textesDe(l[champ]));
      expect(new Set(tout).size, champ).toBe(tout.length);
    }
    for (const t of textesDe(contenu.FAMILLES)) expect(trouverInterdits(t), t).toEqual([]);
  });

  it("la barre d'appel mobile existe ; l'appel final est un lien nu vers /fr/appel", () => {
    for (const { html } of pages.slice(0, 5)) {
      expect(html).toContain('class="pv-barre"');
      expect(html).toContain('href="/fr/appel"');
      expect(html).not.toMatch(/\/appel\?depuis=/);
      expect(html).toContain("plausible-event-name=Appel+clic plausible-event-depuis=pv-");
    }
  });
});

describe("prestation × ville v2027 : apparence de la maquette", () => {
  it("trois étapes et quatre tâches à pictogramme, cachet et flèches décoratifs", () => {
    for (const { html } of pages) {
      const etapes = html.match(/<ol class="pv-etapes">[\s\S]*?<\/ol>/)![0];
      const traces = [
        ...etapes.matchAll(/class="pv-num" aria-hidden="true"><svg[^>]*><path d="([^"]+)"/g),
      ];
      expect(new Set(traces.map((m) => m[1])).size).toBe(3);
      expect(html.match(/class="pv-tache-i"/g) ?? []).toHaveLength(4);
      expect(html.match(/<svg class="pv-cachet"[^>]*aria-hidden="true"/g) ?? []).toHaveLength(1);
      expect(html.match(/<svg class="pv-fleche"/g)?.length ?? 0).toBe(
        html.match(/class="pv-autre-i"/g)?.length ?? 0,
      );
    }
  });

  it("feuille : blocs sombres en encre, accent safran ; appel final = le bandeau de nuit commun", () => {
    const css = readFileSync(resolve(RACINE, "public/refonte/pages/prestation-ville.css"), "utf8");
    expect(css).toMatch(/\.pv-pg \.p27-sec--mocha \{\s*background: var\(--color-ink\)/);
    expect(css).toMatch(/\.p27-sec--mocha \.p27-acc \{\s*color: var\(--color-pep-safran\)/);
    // Centrage et bouton ivoire viennent du socle : la feuille de la page ne les redessine plus.
    const socle = readFileSync(resolve(RACINE, "public/refonte/socle-2027.css"), "utf8");
    expect(socle).toMatch(/\.p27 \.p27-nuit \{[^}]*text-align: center/);
    expect(socle).toMatch(/\.p27 \.p27-nuit \.p27-btn \{\s*background: var\(--color-mocha-fg\)/);
    for (const { html } of pages) {
      const bandeaux = html.match(/<section[^>]*class="p27-nuit[" ][\s\S]*?<\/section>/g);
      expect(bandeaux).toHaveLength(1);
      expect(bandeaux![0]).toContain('href="/fr/appel"');
    }
  });
});

describe("prestation × ville v2027 : faits locaux sourcés", () => {
  it("chaque fait local affiché a une source https, et la page la rend en lien", () => {
    let vus = 0;
    for (const { ville, famille, html } of pages) {
      for (const f of localReel(ville, famille).raisons) {
        vus++;
        expect(f.source).toMatch(/^https:\/\//);
        expect(html).toContain(`href="${f.source.replaceAll("&", "&amp;")}"`);
      }
    }
    expect(vus).toBeGreaterThan(0);
  });

  it("aucun tiret long ni nombre de personnes dans les textes locaux, sur toutes les villes", () => {
    const textes = VILLES.flatMap((ville) =>
      FAMILLES_CLES.flatMap((famille) => {
        const l = localReel(ville, famille);
        return [...l.raisons.map((f) => f.texte), ...l.faq.flatMap((x) => [x.q, x.r])];
      }),
    );
    expect(textes.length).toBeGreaterThan(50);
    for (const t of textes) {
      expect(t).not.toMatch(/[—–]/);
      expect(t).not.toMatch(/\d\s*(?:étudiants|élèves|salariés|personnes|employés|emplois)/i);
    }
  });

  it("chaque ville publiable a son tableau INSEE 2024, et aucun secteur n'est répété entre ses cinq pages", () => {
    for (const slug of VILLES_PUBLIABLES_CAP) {
      const ville = getVille(slug)!;
      const insee = etablissementsInsee(slug);
      expect([slug, insee?.source]).toEqual([
        slug,
        expect.stringMatching(
          /^https:\/\/www\.insee\.fr\/fr\/statistiques\/2011101\?geo=COM-\d{5}$/,
        ),
      ]);
      const questions = FAMILLES_CLES.map((f) =>
        localReel(ville, f)
          .faq.map((x) => x.q)
          .join(),
      );
      expect([slug, new Set(questions).size]).toEqual([slug, FAMILLES_CLES.length]);
      const secteursVus: string[] = [];
      for (const f of FAMILLES_CLES) {
        const { raisons, faq } = localReel(ville, f);
        const deLInsee = raisons.filter((x) => x.source === insee!.source);
        expect(deLInsee.length).toBeGreaterThan(0);
        for (const x of deLInsee) {
          // Le tableau exclut l'agriculture et le public : le mot « marchands » est obligatoire.
          expect(x.texte).toContain("établissements marchands");
          secteursVus.push(x.texte.split("\u00a0:")[0]!);
        }
        expect(faq[0]!.q).toContain("établissements marchands");
        expect(faq[0]!.r).toContain("marchands non agricoles");
      }
      // Aucun secteur, donc aucun chiffre, répété d'une prestation à l'autre.
      expect([slug, new Set(secteursVus).size]).toEqual([slug, secteursVus.length]);
    }
  });

  it("pôle de compétitivité : seuls les domaines, sans adresse, effectif ni date du dépôt", () => {
    const poles = VILLES.flatMap((v) => localReel(v, "audit").raisons)
      .map((x) => x.texte)
      .filter((t) => t.startsWith("Pôle de compétitivité"));
    expect(poles.length).toBeGreaterThan(5);
    for (const t of poles) expect(t).not.toMatch(/\d{3,}|adhérents|\([^)]*\(/);
  });

  it("tableau INSEE : la somme des secteurs retombe sur le total (arrondis de l'INSEE admis)", () => {
    expect(VILLES_INSEE.length).toBeGreaterThanOrEqual(40);
    for (const slug of VILLES_INSEE) {
      expect(getVille(slug), slug).toBeDefined();
      const v = etablissementsInsee(slug)!;
      const somme = SECTEURS_INSEE.reduce((n, s) => n + v.de(s), 0);
      expect(Math.abs(somme - v.total), slug).toBeLessThanOrEqual(2);
    }
    expect(etablissementsInsee("ville-inconnue")).toBeUndefined();
    expect(etablissementsInsee("constructor")).toBeUndefined();
  });

  it("la copie écrite à la main (entreprises, sites, promesses sans source) n'est jamais rendue", () => {
    for (const { ville, famille, html } of pages) {
      const c = copieDeLaFamille(ville, famille);
      for (const r of c?.whyHere ?? []) expect(texteDe(html)).not.toContain(r.slice(0, 40));
    }
  });
});

describe("prestation × ville v2027 : indexation", () => {
  it("jamais plus ouverte qu'avant : ancien noindex => noindex", async () => {
    const ville = triees[0]!;
    for (const famille of FAMILLES_CLES) {
      const m = await metaPrestationVille(ville, famille, {
        robots: { index: false, follow: true },
      });
      expect(m.robots).toEqual({ index: false, follow: true });
    }
  });

  it("ancien index => index, même sans fait local sourcé (la porte de qualité décide seule, comme le plan)", async () => {
    const sansFait = triees.find((v) => !v.economicData)!;
    for (const famille of FAMILLES_CLES) {
      const m = await metaPrestationVille(sansFait, famille, {
        robots: { index: true, follow: true },
      });
      expect(m.robots).toEqual(ROBOTS_INDEXABLE);
    }
  });

  it("titre unique par couple ville × famille, canonique vers elle-même", async () => {
    const titres = new Set<string>();
    for (const ville of triees.slice(0, 8)) {
      for (const famille of FAMILLES_CLES) {
        const m = await metaPrestationVille(ville, famille, {});
        titres.add(String(m.title));
        expect(JSON.stringify(m.alternates)).toContain(
          `${FAMILLES[famille].cheminVille}/${ville.slug}`,
        );
      }
    }
    expect(titres.size).toBe(8 * 5);
  });

  it("titre servi : unique et dans la limite de Google, marque comprise, pour TOUTES les villes", async () => {
    const servis = await Promise.all(
      VILLES.flatMap((ville) =>
        FAMILLES_CLES.map(async (famille) => {
          const { title } = await metaPrestationVille(ville, famille, {});
          return typeof title === "string"
            ? `${title} · Axion-IA.com`
            : (title as { absolute: string }).absolute;
        }),
      ),
    );
    expect(servis.filter((t) => t.length > TITRE_MAX)).toEqual([]);
    expect(new Set(servis).size).toBe(servis.length);
  });
});

describe("prestation × ville v2027 : garde des sources", () => {
  const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");

  it("interrupteur allumé : la clé « prestation-ville » vaut « nouvelle »", () => {
    expect(REFONTE.pages["prestation-ville"]).toBe("nouvelle");
  });

  it("aucun import statique du nouveau corps dans le gabarit existant (chargé à la demande)", () => {
    const gabarit = readFileSync(
      resolve(RACINE, "src/components/sections/VilleServicePageTemplate.tsx"),
      "utf8",
    );
    expect(gabarit).not.toMatch(/^import[^;]*prestation-ville-2027/m);
    expect(gabarit).toMatch(
      /await import\(\s*"@\/components\/prestation-ville-2027\/CorpsPrestationVille"/,
    );
  });

  it("sources : aucune valeur interdite hors commentaires, aucun hex dans la feuille, texte >= 16 px", () => {
    for (const f of ["contenu.ts", "CorpsPrestationVille.tsx", "meta.ts", "jsonld.ts"]) {
      expect(
        trouverInterdits(sansCommentaires(lire(f))).filter((n) => !/trio|Grenoble/.test(n)),
        f,
      ).toEqual([]);
    }
    const css = readFileSync(resolve(RACINE, "public/refonte/pages/prestation-ville.css"), "utf8");
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    for (const m of css.matchAll(/font-size:\s*([\d.]+)(px|rem)/g)) {
      const px = m[2] === "rem" ? Number(m[1]) * 16 : Number(m[1]);
      expect(px).toBeGreaterThanOrEqual(16);
    }
  });

  it("appel final : l'accent jaune du bandeau l'emporte sur l'accent safran des blocs sombres", () => {
    // Le bandeau n'est pas une section `--mocha` : la règle safran de la feuille ne l'atteint pas.
    const socle = readFileSync(resolve(RACINE, "public/refonte/socle-2027.css"), "utf8");
    expect(socle).toMatch(/\.p27 \.p27-nuit \.p27-acc \{\s*color: var\(--color-pep-jaune-clair\);/);
    for (const { html } of pages)
      expect(html).not.toMatch(/class="[^"]*p27-sec--mocha[^"]*p27-nuit/);
  });

  it("Grenoble a le nouveau corps, comme Lyon : le gabarit ne dépend plus du maillage", () => {
    const gabarit = readFileSync(
      resolve(RACINE, "src/components/sections/VilleServicePageTemplate.tsx"),
      "utf8",
    );
    expect(gabarit).not.toMatch(/estCitableDansLeMaillage/);
    for (const famille of FAMILLES_CLES) {
      const [grenoble, lyon] = ["grenoble", "lyon"].map((slug) =>
        renderToStaticMarkup(
          <CorpsPrestationVille2027 ville={getVille(slug)!} famille={famille} />,
        ),
      );
      expect(grenoble!.match(/<h1[ >]/g), famille).toHaveLength(1);
      // Même charpente que Lyon : mêmes types de JSON-LD, mêmes titres de section.
      expect(
        jsonLd(grenoble!).map((n) => n["@type"]),
        famille,
      ).toEqual(jsonLd(lyon!).map((n) => n["@type"]));
      expect(grenoble!.match(/<h2/g)?.length, famille).toBe(lyon!.match(/<h2/g)?.length);
      expect(JSON.stringify(jsonLd(grenoble!)), famille).toContain(
        "/fr/implantations/auvergne-rhone-alpes/grenoble",
      );
    }
  });
});
