// @vitest-environment node
/**
 * TOUTES les suites de fusions et de « Défaire » (et, plus court, de gestes sur les rendez-vous), jouées
 * par le vrai code sur la base en mémoire. Attendu après CHAQUE geste : chaque personne, prestation,
 * rendez-vous et proposition est sur la fiche vivante qui contient sa fiche d'origine, « Défaire »
 * n'est jamais refusé, et son bilan compte juste.
 *
 * L'attendu est un modèle à part : une fiche d'origine par élément, et un parent par fiche absorbée. Il
 * ne lit pas le journal ; un geste sur un rendez-vous change sa fiche d'origine, rien d'autre.
 *
 * Profondeur courte ici. Exploration longue, à la main :
 *   GESTES_FUSION=7 FICHES_FUSION=4 pnpm vitest run <ce fichier>
 *
 * Mutation qui rougit : dans `appartenance-fusion.ts`, retirer une seule condition d'`estSorti` ; dans
 * `defaire-fusion.ts`, ne lire qu'un étage dans `fusionsEnAmont`.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { defaireFusion } from "../defaire-fusion";
import { deplacerRencontre } from "../deplacer";
import { fusionnerFiches } from "../fusionner";
import { validerRattachement } from "../rattacher";
import { dossierEnMemoire } from "./_dossier-en-memoire";
import type { Tables } from "./_prisma-en-memoire";
import { ADMIN, MOTIF } from "./_scene-fusion";

/** `de` : une fiche, ou l'élément pour un geste sur un rendez-vous. */
interface Geste {
  readonly g: "fusionner" | "defaire" | "deplacer" | "proposer" | "ranger";
  readonly de: string;
  readonly vers: string;
}

const GESTES = Number(process.env["GESTES_FUSION"] ?? 5);
const FICHES = Number(process.env["FICHES_FUSION"] ?? 4);
const GESTES_A_LA_MAIN = Number(process.env["GESTES_A_LA_MAIN"] ?? 4);
/** L'exploration longue dépasse le délai d'un test ordinaire. */
const DELAI = 30 * 60_000;

/** L'attendu. `origine` : la fiche de chaque élément ; `parent` : la fiche qui a absorbé celle-ci. */
interface Modele {
  readonly origine: Readonly<Record<string, string>>;
  readonly parent: Readonly<Record<string, string>>;
  readonly ranges: ReadonlySet<string>;
}

const racine = (m: Modele, f: string): string => {
  const p = m.parent[f];
  return p === undefined ? f : racine(m, p);
};

let horloge = 0;
/** Deux gestes ne tombent jamais à la même milliseconde. */
const tic = () => vi.setSystemTime(1_800_000_000_000 + ++horloge * 1_000);

function scene(fiches: readonly string[], rdvDansPrestation: boolean): Tables {
  const rdv = { source: "agenda", type: "visio", titre: "t", estTestInterne: false };
  return {
    client: fiches.map((f) => ({ id: f, siren: null })),
    clientContact: fiches.map((f) => ({ id: `personne-${f}`, clientId: f })),
    projet: fiches.map((f) => ({ id: `prestation-${f}`, clientId: f })),
    projetContact: fiches.map((f) => ({
      projetId: `prestation-${f}`,
      contactId: `personne-${f}`,
      clientId: f,
      role: "decideur",
    })),
    rencontreRattachementEvenement: fiches.map((f) => ({
      rencontreId: `proposition-${f}`,
      action: "propose",
      ancienClientId: null,
      nouveauClientId: f,
      survenuLe: new Date(0),
    })),
    rencontre: fiches.flatMap((f) => [
      {
        ...rdv,
        id: `rendezvous-${f}`,
        clientId: f,
        projetId: rdvDansPrestation ? `prestation-${f}` : null,
        clientProposeId: null,
        motifProposition: null,
        rattachementStatut: "valide",
      },
      {
        ...rdv,
        id: `proposition-${f}`,
        clientId: null,
        projetId: null,
        clientProposeId: f,
        motifProposition: "email_calendly",
        rattachementStatut: "propose",
      },
    ]),
  };
}

function positions(t: Tables): Record<string, unknown> {
  const p: Record<string, unknown> = {};
  for (const m of ["clientContact", "projet", "rencontre"]) {
    for (const l of t[m] ?? []) p[l["id"] as string] = l["clientId"] ?? l["clientProposeId"];
  }
  return p;
}

const attendues = (m: Modele): Record<string, string> =>
  Object.fromEntries(Object.entries(m.origine).map(([x, f]) => [x, racine(m, f)]));

/** Joue un geste sur une COPIE des tables ; rend les tables et le modèle d'après. */
async function jouer(avant: Tables, m: Modele, o: Geste): Promise<{ tables: Tables; m: Modele }> {
  const base = dossierEnMemoire(structuredClone(avant));
  const db = base.client as never;
  tic();
  if (o.g === "fusionner") {
    await fusionnerFiches(db, {
      absorbeeId: o.de,
      absorbanteId: o.vers,
      motif: MOTIF,
      reporterSiren: false,
      parAdminId: ADMIN,
    });
    return { tables: base.tables, m: { ...m, parent: { ...m.parent, [o.de]: o.vers } } };
  }
  if (o.g === "defaire") {
    const f = base.tables["clientFusion"]?.find((x) => x["absorbeId"] === o.de && !x["defaiteLe"]);
    const bilan = await defaireFusion(db, {
      fusionId: f?.["id"] as string,
      motif: MOTIF,
      parAdminId: ADMIN,
    });
    const parent = Object.fromEntries(Object.entries(m.parent).filter(([k]) => k !== o.de));
    const apres = { ...m, parent };
    const bouge = (prefixe: string) =>
      Object.entries(m.origine).filter(
        ([x, fiche]) =>
          (x.startsWith(prefixe) || (prefixe === "rendezvous" && m.ranges.has(x))) &&
          racine(m, fiche) !== racine(apres, fiche),
      ).length;
    const rendus = {
      contacts: bouge("personne"),
      projets: bouge("prestation"),
      rencontres: bouge("rendezvous"),
    };
    const listes = (base.tables["clientFusionElement"] ?? []).filter(
      (x) => x["fusionId"] === f?.["id"],
    ).length;
    expect(bilan).toEqual({
      ...rendus,
      nonRendus: listes - rendus.contacts - rendus.projets - rendus.rencontres,
    });
    return { tables: base.tables, m: apres };
  }
  if (o.g === "deplacer") {
    await deplacerRencontre(db, { rencontreId: o.de, versClientId: o.vers, parAdminId: ADMIN });
  } else if (o.g === "ranger") {
    await base.client.$transaction((tx) =>
      validerRattachement(tx as never, {
        rencontreId: o.de,
        clientId: o.vers,
        parAdminId: ADMIN,
      }),
    );
  } else {
    // Ce qu'écrit `proposerRattachement` : la même fiche, pour un autre motif, ne déplace rien.
    const r = base.tables["rencontre"]?.find((x) => x["id"] === o.de);
    if (r) r["clientProposeId"] = o.vers;
    base.tables["rencontreRattachementEvenement"]?.push({
      rencontreId: o.de,
      action: "propose",
      ancienClientId: null,
      nouveauClientId: o.vers,
      survenuLe: new Date(),
    });
  }
  return {
    tables: base.tables,
    m: {
      ...m,
      origine:
        o.g === "proposer" && racine(m, m.origine[o.de] as string) === o.vers
          ? m.origine
          : { ...m.origine, [o.de]: o.vers },
      ranges: o.g === "ranger" ? new Set([...m.ranges, o.de]) : m.ranges,
    },
  };
}

/** Les gestes possibles. Fiches nommées dans l'ordre d'apparition : une suite, pas ses renommages. */
function possibles(fiches: readonly string[], m: Modele, connues: number, aLaMain: boolean) {
  const suite: { o: Geste; connues: number }[] = [];
  for (const [de, vers] of Object.entries(m.parent)) {
    suite.push({ o: { g: "defaire", de, vers }, connues });
  }
  const vivantes = fiches.filter((f) => m.parent[f] === undefined);
  for (const de of vivantes) {
    for (const vers of vivantes) {
      const [i, j] = [fiches.indexOf(de), fiches.indexOf(vers)];
      const n = Math.max(connues, i + 1);
      if (de === vers || i > connues || j > n) continue;
      suite.push({ o: { g: "fusionner", de, vers }, connues: Math.max(n, j + 1) });
    }
  }
  if (!aLaMain) return suite;
  const premiere = fiches[0] as string;
  const [rdv, q] = [`rendezvous-${premiere}`, `proposition-${premiere}`];
  for (const vers of vivantes) {
    const ou = (x: string) => racine(m, m.origine[x] as string);
    if (ou(rdv) !== vers) suite.push({ o: { g: "deplacer", de: rdv, vers }, connues: 9 });
    if (m.ranges.has(q)) continue;
    suite.push({ o: { g: "proposer", de: q, vers }, connues: 9 });
    suite.push({ o: { g: "ranger", de: q, vers }, connues: 9 });
  }
  return suite;
}

/** Le modèle de départ : chacun chez soi. */
const depart = (tables: Tables): Modele => ({
  origine: Object.fromEntries(
    Object.keys(positions(tables)).map((x) => [x, x.slice(x.indexOf("-") + 1)]),
  ),
  parent: {},
  ranges: new Set(),
});

async function explorer(p: {
  readonly fiches: number;
  readonly gestes: number;
  readonly rdvDansPrestation: boolean;
  readonly aLaMain: boolean;
}): Promise<{ suites: number; ecarts: string[] }> {
  const fiches = ["A", "B", "C", "D", "E"].slice(0, p.fiches);
  const tables = scene(fiches, p.rdvDansPrestation);
  const ecarts: string[] = [];
  let suites = 0;
  async function descendre(t: Tables, m: Modele, faits: readonly Geste[], connues: number) {
    if (faits.length === p.gestes) return;
    for (const s of possibles(fiches, m, connues, p.aLaMain)) {
      const histoire = [...faits, s.o];
      suites += 1;
      try {
        const apres = await jouer(t, m, s.o);
        expect(positions(apres.tables)).toEqual(attendues(apres.m));
        await descendre(apres.tables, apres.m, histoire, s.connues);
      } catch (e) {
        const nom = histoire.map((o) => `${o.g} ${o.de}→${o.vers}`).join(", ");
        ecarts.push(`${nom} : ${(e as Error).message.slice(0, 300)}`);
      }
    }
  }
  await descendre(tables, depart(tables), [], p.aLaMain ? 9 : 0);
  return { suites, ecarts };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe.each([
  { quoi: "rendez-vous libres", rdvDansPrestation: false },
  { quoi: "rendez-vous rangés dans une prestation", rdvDansPrestation: true },
])("toute suite de fusions et de « Défaire » rend chacun à sa fiche : $quoi", (cas) => {
  it(
    "fusions et « Défaire » seuls",
    async () => {
      const r = await explorer({ ...cas, fiches: FICHES, gestes: GESTES, aLaMain: false });
      if (process.env["GESTES_FUSION"]) console.warn(`${cas.quoi} : ${r.suites} suites`);
      expect(r.ecarts.slice(0, 20)).toEqual([]);
      expect(r.suites).toBeGreaterThan(100);
    },
    DELAI,
  );

  it(
    "avec des rendez-vous déplacés, rangés ou reproposés entre-temps",
    async () => {
      const r = await explorer({ ...cas, fiches: 3, gestes: GESTES_A_LA_MAIN, aLaMain: true });
      if (process.env["GESTES_A_LA_MAIN"]) console.warn(`${cas.quoi}, à la main : ${r.suites}`);
      expect(r.ecarts.slice(0, 20)).toEqual([]);
      expect(r.suites).toBeGreaterThan(100);
    },
    DELAI,
  );
});

/** Plus longues que l'exploration courte : chacune tient une condition que les suites courtes ignorent. */
describe("suites longues", () => {
  const f = (de: string, vers: string): Geste => ({ g: "fusionner", de, vers });
  const u = (de: string, vers: string): Geste => ({ g: "defaire", de, vers });
  it.each<{ quoi: string; gestes: Geste[] }>([
    {
      quoi: "déjà sorti d'une fusion d'avant : elle ne compte plus",
      gestes: [
        ...[f("A", "B"), f("B", "C"), u("A", "B"), f("C", "A"), f("A", "D")],
        ...[u("B", "C"), u("A", "D")],
      ],
    },
    {
      quoi: "sorti par une fusion deux étages plus haut",
      gestes: [
        ...[f("A", "B"), f("B", "C"), f("C", "D"), u("A", "B"), f("D", "A")],
        ...[u("C", "D"), u("B", "C")],
      ],
    },
    {
      quoi: "déplacé à la main entre deux fusions : la première ne compte plus",
      gestes: [
        ...[f("A", "B"), { g: "deplacer", de: "rendezvous-A", vers: "C" } as const],
        ...[f("B", "C"), f("C", "D"), u("A", "B"), u("C", "D")],
      ],
    },
  ])("$quoi", async ({ gestes }) => {
    let etat = { tables: scene(["A", "B", "C", "D"], false), m: {} as Modele };
    etat.m = depart(etat.tables);
    for (const o of gestes) {
      etat = await jouer(etat.tables, etat.m, o);
      expect(positions(etat.tables), JSON.stringify(o)).toEqual(attendues(etat.m));
    }
  });
});
