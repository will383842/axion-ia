/**
 * Pages de SITUATION : contenu (47 fichiers), règle d'ouverture, adresses, plan. Les règles se prouvent sur des
 * vagues SIMULÉES ; le réglage réel est comparé à ce que la configuration implique.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { getAllSlugs } from "@/content/case-studies";
import { casParId, tousLesCas } from "@/lib/cas-concrets/chargeur";
import {
  estComplete,
  idsDesCas,
  motifRetenue,
  slugsEnCollision,
  tournuresInterditesTexte,
  voisinesDe,
  type Situation,
} from "@/lib/cas-concrets/situations";
import { toutesLesSituations, validerSituations } from "@/lib/cas-concrets/situations-chargeur";
import {
  SITUATIONS_ALLUMEES,
  SITUATIONS_DATE_ATTENTE,
  SITUATIONS_DATE_OUVERTURE,
  SITUATIONS_TOURNURES_ADMISES,
  dateOuverturePosee,
} from "@/lib/cas-concrets/situations-config";
import {
  datesSituation,
  donneesSituation,
  planSituations,
  situationsOuvertes,
  type EtatSituations,
} from "@/lib/cas-concrets/situations-publication";
import { cheminImageSituation, titreSituation } from "@/lib/cas-concrets/situations-seo";
import { casConcretsAllumes } from "@/lib/cas-concrets/cle";
import { idsPublies } from "@/lib/cas-concrets/vagues";
import { VAGUES, type Vague } from "@/lib/cas-concrets/vagues-config";
import { SITE_URL } from "@/lib/site-url";

const RACINE = path.resolve(__dirname, "../../../..");
const DOSSIER = path.join(RACINE, "src/content/cas-concrets/situations");
const toutes = toutesLesSituations();
const situation = (slug: string) => toutes.find((s) => s.slug === slug)!;

/** Un état allumé, avec des vagues simulées. */
const etat = (vagues: Vague[], reglages: Partial<EtatSituations> = {}): EtatSituations => ({
  allumees: true,
  casAllumes: true,
  publies: idsPublies(vagues).map((id) => casParId(id)!),
  dateDuCas: (id) => vagues.find((v) => v.cas.includes(id))!.date,
  ...reglages,
});
const vague = (cas: string[], date = "2027-01-12", publiee = true): Vague => ({
  nom: `vague-${date}`,
  publiee,
  date,
  cas,
});
const TOUT = etat([vague(tousLesCas().map((c) => c.id))]);

/** Situations dont le texte contient un mot refusé par le garde commun. VIDE : les 47 textes sont publiables. */
const RETENUES: Record<string, string> = {};

describe("contenu : 47 fichiers", () => {
  const fichiers = readdirSync(DOSSIER).map((f) => f.replace(/\.json$/, ""));

  it("47 fichiers, tous chargés et valides, chacun avec son image 1 200 × 630", () => {
    expect(fichiers).toHaveLength(47);
    expect(toutes.map((s) => s.slug).sort()).toEqual([...fichiers].sort());
    for (const s of toutes) {
      const png = readFileSync(path.join(RACINE, "public", cheminImageSituation(s.slug)));
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], s.slug).toEqual([1200, 630]);
      expect(png.length, s.slug).toBeLessThan(300_000);
    }
  });

  it("le contenu chargé est celui du fichier, au caractère près ; ni `lien` ni `sources_non_ouvertes`", () => {
    for (const s of toutes) {
      const brut = readFileSync(path.join(DOSSIER, `${s.slug}.json`), "utf8");
      expect(s).toEqual(JSON.parse(brut));
      expect(brut).not.toMatch(/"(lien|sources_non_ouvertes)"/);
    }
  });

  it("chaque cas cité existe au catalogue, à la même adresse", () => {
    for (const s of toutes)
      for (const c of s.parties.flatMap((p) => p.cas))
        expect(casParId(c.id)?.slug, `${s.slug} · ${c.id}`).toBe(c.slug);
  });

  it("un contenu faux est refusé : cas inconnu, champ en trop, tableau bancal, doublon, mauvais nom", () => {
    const base = () => structuredClone(toutes[0]!) as Situation & Record<string, unknown>;
    const nom = toutes[0]!.slug;
    const existe = (id: string) => casParId(id) !== null;
    const valider =
      (s: unknown, n = nom) =>
      () =>
        validerSituations({ [n]: s }, existe);
    expect(valider(base())).not.toThrow();

    const inconnu = base();
    inconnu.parties[0]!.cas[0]!.id = "ZZ-999";
    expect(valider(inconnu)).toThrow(/absent du catalogue : ZZ-999/);
    const lieInconnu = base();
    lieInconnu.cas_lies[0]!.code = "ZZ-998";
    expect(valider(lieInconnu)).toThrow(/absent du catalogue : ZZ-998/);
    expect(valider({ ...base(), lien: "/x" })).toThrow(/lien/);
    const bancal = base();
    bancal.exemple.tableau.lignes[0]!.pop();
    expect(valider(bancal)).toThrow(/autant de cellules/);
    const double = base();
    double.parties[1]!.cas.push(double.parties[0]!.cas[0]!);
    expect(valider(double)).toThrow(/deux fois/);
    expect(valider(base(), "autre")).toThrow(/porte l'adresse/);
    expect(() =>
      validerSituations({ [nom]: base(), autre: { ...base(), slug: "autre" } }, existe),
    ).toThrow(/requête principale déjà prise/);
  });

  it("mots interdits : la liste des situations retenues est exacte, aucune levée n'est posée", () => {
    const trouvees = Object.fromEntries(
      toutes.flatMap((s) => {
        const m = motifRetenue(s);
        return m ? [[s.slug, m.replace("tournure interdite : ", "")]] : [];
      }),
    );
    expect(trouvees).toEqual(RETENUES);
    expect(SITUATIONS_TOURNURES_ADMISES).toEqual([]);
  });

  it("le garde lit le texte affiché et rougit ; une levée ne vaut que pour sa situation et sa tournure", () => {
    for (const [mot, nom] of [
      ["à Grenoble", "Grenoble"],
      ["un témoignage", "témoignage"],
      ["un cas client", "cas clients"],
      ["garanti", "garanti"],
      ["Axion-IA vous aide", "Axion-IA seul"],
    ] as const)
      expect(tournuresInterditesTexte(mot)).toEqual([nom]);
    const s = structuredClone(situation("absences-remplacements-et-interim"));
    expect(motifRetenue(s)).toBeNull();
    s.parties[2]!.cas[0]!.phrase = "Un résultat garanti.";
    expect(motifRetenue(s)).toMatch(/garanti/);
    const levee = (slug: string, tournures: string[]) => [
      { slug, tournures, date: "2027-01-01", raison: "essai" },
    ];
    expect(motifRetenue(s, levee(s.slug, ["garanti"]))).toBeNull();
    expect(motifRetenue(s, levee(s.slug, ["offert"]))).not.toBeNull();
    expect(motifRetenue(s, levee("autre", ["garanti"]))).not.toBeNull();
  });

  it("aucun cas ne porte une adresse réservée (`situations`, `liste`)", () => {
    expect(slugsEnCollision(tousLesCas())).toEqual([]);
    expect(slugsEnCollision(getAllSlugs().map((slug) => ({ slug })))).toEqual([]);
    expect(slugsEnCollision([{ slug: "a" }, { slug: "situations" }, { slug: "liste" }])).toEqual([
      "situations",
      "liste",
    ]);
  });

  it("titre d'onglet jamais coupé", () => {
    for (const s of toutes) expect(titreSituation(s).startsWith(s.titre_question)).toBe(true);
  });
});

describe("réglage livré", () => {
  /* L'attendu se calcule depuis la configuration : il suit chaque allumage de vague sans réécriture. */
  const enLigne = new Set(VAGUES.filter((v) => v.publiee).flatMap((v) => [...v.cas]));
  const attendues =
    SITUATIONS_ALLUMEES && casConcretsAllumes()
      ? toutes
          .filter((s) => motifRetenue(s) === null && estComplete(s, (id) => enLigne.has(id)))
          .map((s) => s.slug)
      : [];

  /* Verrou écrit en dur, exprès : à changer À LA MAIN à chaque ouverture, jamais à calculer. */
  it("n'a d'ouvert que ce qui a été décidé : les treize vagues, quarante-sept situations", () => {
    expect(VAGUES.filter((v) => v.publiee).map((v) => v.nom)).toEqual(
      Array.from({ length: 13 }, (_, i) => `vague-${i + 1}`),
    );
    expect(SITUATIONS_ALLUMEES).toBe(true);
    expect(situationsOuvertes()).toHaveLength(47);
  });

  it("ouvre exactement les situations que les vagues publiées complètent ; les autres sont fermées", () => {
    expect(situationsOuvertes().map((s) => s.slug)).toEqual(attendues);
    expect(planSituations().map((e) => e.loc)).toEqual(
      attendues.map((x) => `${SITE_URL}/fr/cas-concrets/situations/${x}`),
    );
    for (const s of toutes)
      expect(donneesSituation(s.slug) !== null, s.slug).toBe(attendues.includes(s.slug));
  });

  it("chaque situation ouverte est datée du jour d'ouverture au plus tôt, et ne montre que des cas en ligne", () => {
    for (const slug of attendues) {
      const d = donneesSituation(slug)!;
      expect(d.dates.publication >= SITUATIONS_DATE_OUVERTURE, slug).toBe(true);
      expect(d.dates.modification >= d.dates.publication, slug).toBe(true);
      for (const c of d.parties.flatMap((p) => p.cas)) expect(enLigne.has(c.cas.id)).toBe(true);
    }
  });

  const complet = { publies: TOUT.publies, dateDuCas: TOUT.dateDuCas };

  it("allumer exige de poser la vraie date d'ouverture", () => {
    expect(dateOuverturePosee(SITUATIONS_ALLUMEES, SITUATIONS_DATE_OUVERTURE)).toBe(true);
    expect(SITUATIONS_DATE_OUVERTURE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dateOuverturePosee(true, SITUATIONS_DATE_ATTENTE)).toBe(false);
    expect(dateOuverturePosee(true, "2027-01-12")).toBe(true);
  });

  it("une adresse qui contient un mot interdit ferme la situation", () => {
    const s = situation("frais-generaux-et-depenses-oubliees");
    expect(motifRetenue(s)).toBeNull();
    expect(motifRetenue({ ...s, slug: "frais-et-abonnements" })).toContain("abonnement");
  });

  it.each([
    ["le réglage des situations", { allumees: false, casAllumes: true }],
    ["la clé « cas-concrets »", { allumees: true, casAllumes: false }],
  ])("%s éteint suffit à tout fermer, même si tous les cas sont publiés", (_nom, reglages) => {
    const e = { ...complet, ...reglages };
    expect(situationsOuvertes(e)).toEqual([]);
    expect(planSituations(e)).toEqual([]);
    expect(donneesSituation("devis-sans-reponse", e)).toBeNull();
  });
});

describe("allumé, vagues simulées", () => {
  const s = situation("absences-remplacements-et-interim");
  const ids = idsDesCas(s);
  /** Un cas par partie, puis d'autres jusqu'à six. */
  const unParPartie = s.parties.map((p) => p.cas[0]!.id);
  const minimum = [...new Set([...unParPartie, ...ids])].slice(0, 6);
  const ouvertesAvec = (cas: string[]) => situationsOuvertes(etat([vague(cas)])).map((x) => x.slug);

  it("ouvre à six cas publiés avec un cas par partie ; pas à cinq, même avec un cas par partie", () => {
    expect(ouvertesAvec(minimum)).toContain(s.slug);
    // Cinq parties au plus : cinq cas couvrent toutes les parties, seul le nombre manque.
    const x = toutes.find(
      (y) => y.parties.length <= 5 && idsDesCas(y).length > 6 && !motifRetenue(y),
    )!;
    const siens = [...new Set([...x.parties.map((p) => p.cas[0]!.id), ...idsDesCas(x)])];
    expect(ouvertesAvec(siens.slice(0, 6))).toContain(x.slug);
    expect(ouvertesAvec(siens.slice(0, 5))).not.toContain(x.slug);
  });

  it("reste fermée si une partie n'a aucun cas publié, même avec plus de six cas", () => {
    const sansPremiere = ids.filter((id) => !s.parties[0]!.cas.some((c) => c.id === id));
    expect(sansPremiere.length).toBeGreaterThanOrEqual(6);
    expect(ouvertesAvec(sansPremiere)).not.toContain(s.slug);
  });

  it("une situation de moins de six cas demande tous ses cas", () => {
    const petite = toutes.find((x) => idsDesCas(x).length < 6)!;
    const siens = idsDesCas(petite);
    expect(estComplete(petite, (id) => siens.includes(id))).toBe(true);
    expect(estComplete(petite, (id) => siens.slice(1).includes(id))).toBe(false);
  });

  it("une vague non publiée ne compte pas", () => {
    expect(situationsOuvertes(etat([vague(minimum, "2027-01-12", false)]))).toEqual([]);
  });

  it("tout publié : les 47 moins les retenues, et le plan porte exactement les situations ouvertes", () => {
    const ouvertes = situationsOuvertes(TOUT).map((x) => x.slug);
    expect(ouvertes).toEqual(toutes.map((x) => x.slug).filter((x) => !(x in RETENUES)));
    const plan = planSituations(TOUT);
    expect(plan.map((e) => e.loc)).toEqual(
      ouvertes.map((x) => `${SITE_URL}/fr/cas-concrets/situations/${x}`),
    );
    expect(plan.every((e) => e.lastmod === "2027-01-12" && e.image?.endsWith(".png"))).toBe(true);
    for (const x of Object.keys(RETENUES)) expect(donneesSituation(x, TOUT)).toBeNull();
  });

  it("n'affiche que des cas publiés, à l'adresse du catalogue, avec la phrase de la page", () => {
    const d = donneesSituation(s.slug, etat([vague(minimum)]))!;
    const affiches = d.parties.flatMap((p) => p.cas);
    expect(affiches.map((c) => c.cas.id).sort()).toEqual([...minimum].sort());
    for (const { cas, phrase } of affiches) {
      expect(cas.slug).toBe(casParId(cas.id)!.slug);
      expect(s.parties.flatMap((p) => p.cas).find((c) => c.id === cas.id)!.phrase).toBe(phrase);
    }
  });

  it("voisines : trois au plus, toutes ouvertes, jamais la page elle-même, les plus proches d'abord", () => {
    const ouvertes = situationsOuvertes(TOUT);
    const sujets = (x: Situation) => new Set([...idsDesCas(x), ...x.cas_lies.map((c) => c.code)]);
    for (const x of ouvertes) {
      const v = voisinesDe(x, ouvertes);
      // Une seule situation ne partage aucun cas avec les autres pages ouvertes (constat du 2026-12-22).
      const minimumVoisines = x.slug === "recruter-et-garder-ses-salaries" ? 0 : 2;
      expect(v.length, x.slug).toBeGreaterThanOrEqual(minimumVoisines);
      expect(v.length, x.slug).toBeLessThanOrEqual(3);
      expect(v).not.toContain(x);
      const communs = v.map((y) => [...sujets(y)].filter((id) => sujets(x).has(id)).length);
      expect(communs).toEqual([...communs].sort((a, b) => b - a));
      expect(communs.every((n) => n > 0)).toBe(true);
    }
    // Seule ouverte : aucune voisine, même s'il en existe de fermées.
    const seule = situationsOuvertes(etat([vague(minimum)])).filter((x) => x.slug === s.slug);
    expect(voisinesDe(s, seule)).toEqual([]);
  });

  it("dates : la vague qui complète la page, puis le dernier cas ajouté ; jamais l'heure de construction", () => {
    const deux = etat([
      vague(minimum.slice(0, 5), "2027-01-12"),
      vague(minimum.slice(5), "2027-02-02"),
      vague(
        ids.filter((id) => !minimum.includes(id)),
        "2027-03-09",
      ),
    ]);
    expect(datesSituation(s, deux)).toEqual({
      publication: "2027-02-02",
      modification: "2027-03-09",
    });
    // Des cas publiés avant l'ouverture des situations : la date du réglage l'emporte.
    expect(datesSituation(s, etat([vague(ids, "2026-01-01")])).publication).toBe(
      SITUATIONS_DATE_OUVERTURE,
    );
    for (const f of ["situations", "situations-publication", "situations-seo", "situations-config"])
      expect(readFileSync(path.join(RACINE, `src/lib/cas-concrets/${f}.ts`), "utf8")).not.toMatch(
        /new Date|Date\.now/,
      );
  });
});

describe("le contenu reste côté serveur", () => {
  const lire = (f: string) => readFileSync(path.join(RACINE, f), "utf8");
  it("chargeur et publication portent server-only ; seul le chargeur lit les fichiers", () => {
    for (const f of ["situations-chargeur", "situations-publication"])
      expect(lire(`src/lib/cas-concrets/${f}.ts`)).toMatch(/^import "server-only";$/m);
    const importeurs = readdirSync(path.join(RACINE, "src"), { recursive: true, encoding: "utf8" })
      .filter((f) => /\.tsx?$/.test(f) && !f.includes("__tests__"))
      .filter((f) => /require\(|from /.test(lire(`src/${f}`)))
      .filter((f) => /content\/cas-concrets\/situations\/[\w-]+\.json/.test(lire(`src/${f}`)));
    expect(importeurs.map((f) => f.replaceAll("\\", "/"))).toEqual([
      "lib/cas-concrets/situations-chargeur.ts",
    ]);
  });
  it("aucun composant client dans les pages de situation", () => {
    const dossier = "src/app/[locale]/cas-concrets/situations";
    const pages = readdirSync(path.join(RACINE, dossier), { recursive: true, encoding: "utf8" });
    const sources = pages.filter((f) => /\.tsx?$/.test(f) && !f.includes("__tests__"));
    expect(sources.length).toBeGreaterThanOrEqual(5);
    for (const f of sources) expect(lire(`${dossier}/${f}`), f).not.toMatch(/["']use client["']/);
  });
});
