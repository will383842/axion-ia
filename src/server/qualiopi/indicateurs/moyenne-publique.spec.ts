// @vitest-environment node
/**
 * La moyenne publique ne se recoupe pas avec les restitutions d'une entreprise (ADR 0086, « Moyenne publique »).
 *
 * Trois étages : la règle pure ; ce qu'elle promet, vérifié par force brute sur des histoires tirées au sort ;
 * puis les deux calculs publics (fiche, synthèse annuelle) sur une base en mémoire, restitution allumée ou non.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Ligne, Tables } from "@/server/qualiopi/essai/__tests__/_base-en-memoire";

const etat = vi.hoisted(() => ({
  depuis: null as Date | null,
  tables: {} as Record<string, Record<string, unknown>[]>,
  requetes: [] as string[],
}));
vi.mock("@/server/qualiopi/restitution-client/depuis", () => ({
  get RESTITUTION_DEPUIS() {
    return etat.depuis;
  },
}));
vi.mock("@/lib/prisma", async () => {
  const { fauxPrisma } = await import("@/server/qualiopi/essai/__tests__/_base-en-memoire");
  const base = fauxPrisma(new Proxy({}, { get: (_c, k: string) => etat.tables[k] }) as Tables);
  return {
    prisma: new Proxy(base, {
      get(cible, modele: string) {
        etat.requetes.push(modele);
        return cible[modele];
      },
    }),
  };
});
vi.mock("@/lib/redis", () => ({
  redis: { get: async () => null, set: async () => "OK", keys: async () => [], del: async () => 0 },
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({ getQualiopiConfig: async () => 80 }));

import { getIndicateursPublics } from "./indicateurs-publics";
import {
  notesRetenues,
  unitesDeLaFormation,
  type ContexteRestitutions,
  type ReponseNotee,
  type SessionRestituable,
} from "./moyenne-publique";
import { getResultatsPublicsFormation } from "./resultats-publics-service";

// ── 1. La règle pure ─────────────────────────────────────────────────────────

const JOUR = 86_400_000;
const jour = (n: number) => new Date(Date.UTC(2027, 0, 1) + n * JOUR);

interface SessionDecrite {
  readonly id: string;
  /** Employeur et note de chaque réponse, dans l'ordre. */
  readonly reponses: ReadonlyArray<readonly [entreprise: string | null, note: number]>;
  readonly repondues?: Date;
  /** Absent : session ordinaire. */
  readonly restituable?: SessionRestituable;
}

function decor(sessions: readonly SessionDecrite[]) {
  const reponses: ReponseNotee[] = [];
  const origines = new Map<string, { sessionId: string; entreprise: string | null }>();
  for (const s of sessions) {
    s.reponses.forEach(([entreprise, noteGlobale], i) => {
      const id = `${s.id}-${i}`;
      reponses.push({ id, reponduAt: s.repondues ?? jour(0), noteGlobale });
      origines.set(id, { sessionId: s.id, entreprise });
    });
  }
  const contexte: ContexteRestitutions = {
    origines,
    restituables: new Map(
      sessions.flatMap((s) => (s.restituable ? [[s.id, s.restituable] as const] : [])),
    ),
  };
  return { reponses, contexte };
}

const retenues = (...sessions: SessionDecrite[]): number[] => {
  const { reponses, contexte } = decor(sessions);
  return notesRetenues(unitesDeLaFormation(reponses, contexte), contexte);
};

const fois = (n: number, entreprise: string | null, note: number) =>
  Array.from({ length: n }, () => [entreprise, note] as const);
const publiee = (n: number, ...lignes: [string | null, number | null][]): SessionRestituable => ({
  publieLe: jour(n),
  lignes: lignes.map(([entreprise, effectif]) => ({ entreprise, effectif })),
});
/** Une session restituée à une seule entreprise, dont toutes les notes sont restituées. */
const restituee = (id: string, entreprise: string, n: number, note = 5, le = 40) => ({
  id,
  reponses: fois(n, entreprise, note),
  restituable: publiee(le, [entreprise, n >= 5 ? n : null]),
});

describe("une session restituable : entière, avec 5 réponses d'autres entreprises", () => {
  it("4 autres réponses : exclue ; 5 autres : incluse, entière", () => {
    const a = restituee("a", "A", 6);
    const autres = (n: number): SessionDecrite => ({
      id: "o",
      reponses: [...fois(n, "B", 1), ...fois(5 - n, "A", 1)],
    });
    expect(retenues(a, autres(4))).toEqual([1, 1, 1, 1, 1]);
    expect(retenues(a, autres(5))).toEqual([1, 1, 1, 1, 1, 5, 5, 5, 5, 5, 5]);
  });

  it("les autres réponses sont celles qui sont PUBLIÉES : 9 reçues, un seul groupe de 5", () => {
    const ordinaire = { id: "o", reponses: [...fois(5, "A", 1), ...fois(4, "B", 1)] };
    expect(retenues(restituee("a", "A", 5), ordinaire)).toEqual([1, 1, 1, 1, 1]);
  });

  it("un employeur inconnu ne compte pas parmi les autres entreprises", () => {
    const ordinaire = { id: "o", reponses: [...fois(4, "B", 1), ...fois(1, null, 1)] };
    expect(retenues(restituee("a", "A", 5), ordinaire)).toHaveLength(5);
  });

  it("seule, elle n'est pas publiée : aucune note, jamais un zéro", () => {
    expect(retenues(restituee("a", "A", 12))).toEqual([]);
    expect(retenues()).toEqual([]);
  });

  it("pas encore restituée : elle attend, même avec assez d'autres réponses", () => {
    const attend = {
      ...restituee("a", "A", 6),
      restituable: { publieLe: null, lignes: [] },
    };
    expect(retenues(attend, { id: "o", reponses: fois(5, "B", 1) })).toEqual([1, 1, 1, 1, 1]);
  });

  it("une réponse postérieure à la publication n'est jamais comptée", () => {
    const { reponses, contexte } = decor([
      restituee("a", "A", 5),
      { id: "o", reponses: fois(5, "B", 1) },
    ]);
    const tardive = { id: "tard", reponduAt: jour(41), noteGlobale: 2 };
    const avec = {
      ...contexte,
      origines: new Map([...contexte.origines, ["tard", { sessionId: "a", entreprise: "A" }]]),
    };
    expect(notesRetenues(unitesDeLaFormation([...reponses, tardive], avec), avec)).toEqual([
      1, 1, 1, 1, 1, 5, 5, 5, 5, 5,
    ]);
  });

  it("une réponse dont l'origine n'a pas été lue attend", () => {
    const { reponses, contexte } = decor([{ id: "o", reponses: fois(4, "B", 1) }]);
    const nouvelle = { id: "z", reponduAt: jour(1), noteGlobale: 2 };
    expect(unitesDeLaFormation([...reponses, nouvelle], contexte)).toEqual([]);
  });

  it("sans aucune ligne d'entreprise, une session de 4 notes n'entre pas seule", () => {
    const s = (n: number) => ({ id: "s", reponses: fois(n, null, 3), restituable: publiee(40) });
    expect(retenues(s(4))).toEqual([]);
    expect(retenues(s(5))).toHaveLength(5);
  });

  it("chaîne de fusions illisible : la session n'entre pas, et les suivantes attendent", () => {
    const a = { ...restituee("a", "A", 5), restituable: publiee(40, [null, 5]) };
    const base = { id: "o", reponses: fois(5, "B", 1) };
    expect(retenues(a, base)).toHaveLength(5);
    expect(retenues(a, base, restituee("c", "C", 5, 3, 41))).toHaveLength(5);
  });

  it("deux lignes pour une même entreprise (fusion depuis) : rien ne lui est tenu pour connu", () => {
    const a = { ...restituee("a", "A", 5), restituable: publiee(40, ["A", 5], ["A", null]) };
    expect(retenues(a, { id: "o", reponses: fois(5, "B", 1) })).toHaveLength(5);
  });
});

describe("plusieurs sessions restituables", () => {
  it("5 et 5 : les deux entrent ; 5 et 4 : aucune", () => {
    expect(retenues(restituee("a", "A", 5), restituee("b", "B", 5, 1))).toHaveLength(10);
    expect(retenues(restituee("a", "A", 5), restituee("b", "B", 4, 1))).toEqual([]);
  });

  it("deux sessions de la même entreprise ne se servent pas d'« autres »", () => {
    expect(retenues(restituee("a", "A", 5), restituee("a2", "A", 5))).toEqual([]);
  });

  it("en retirer une peut en condamner une autre", () => {
    // B ne tient que par A ; A ne tient pas, faute de cinq autres réponses connues.
    const a = restituee("a", "A", 5);
    const b = { ...restituee("b", "B", 5, 1), reponses: [...fois(4, "B", 1), ...fois(1, null, 1)] };
    expect(retenues(a, b)).toEqual([]);
  });

  it("une note absente de la restitution attend un lot où elle ne se lit plus par différence", () => {
    // Six réponses, cinq restituées (un abandon) : l'arrivée de la session seule donnerait la sixième à A.
    const a = {
      id: "a",
      reponses: [...fois(5, "A", 5), ...fois(1, "A", 2)],
      restituable: publiee(40, ["A", 5]),
    };
    const base = { id: "o", reponses: fois(5, "B", 1) };
    expect(retenues(a, base)).toHaveLength(5);
    expect(retenues(a, base, restituee("c", "C", 4, 3, 41))).toHaveLength(5);
    expect(retenues(a, base, restituee("c", "C", 5, 3, 41))).toHaveLength(16);
  });

  it("session masquée (moins de 5 notes) : jamais seule, même si la moyenne est déjà large", () => {
    const base = { id: "o", reponses: fois(10, "B", 1) };
    expect(retenues(restituee("a", "A", 2), base)).toHaveLength(10);
  });

  it("les lots suivent l'ordre des publications, pas celui des réponses ni des identifiants", () => {
    const c = { id: "o", reponses: fois(5, "C", 1) };
    const b = { ...restituee("b", "B", 5, 4, 40), repondues: jour(20) };
    const a = { ...restituee("a", "A", 3, 2, 50), repondues: jour(10) };
    const enAttente = { ...a, restituable: { publieLe: null, lignes: [] } };
    const avecB = [1, 1, 1, 1, 1, 4, 4, 4, 4, 4];
    expect(retenues(enAttente, b, c)).toEqual(avecB);
    // Lue avant B, A la retiendrait : la note de B sortirait de la moyenne.
    expect(retenues(a, b, c)).toEqual(avecB);
  });

  it("inter-entreprises : chacune a ses 5 autres dans la session même", () => {
    const inter = (nB: number) => ({
      id: "i",
      reponses: [...fois(5, "A", 5), ...fois(nB, "B", 3)],
      restituable: publiee(40, ["A", 5], ["B", nB >= 5 ? nB : null]),
    });
    expect(retenues(inter(5))).toHaveLength(10);
    expect(retenues(inter(4))).toEqual([]);
  });
});

describe("restitution éteinte : les groupes de 5 de l'ADR 0087", () => {
  it.each([0, 4, 5, 6, 9, 10, 23])("%i réponses", (n) => {
    const { reponses } = decor([
      { id: "o", reponses: Array.from({ length: n }, (_, i) => ["A", 1 + (i % 5)] as const) },
    ]);
    const attendues = reponses
      .map((r) => ({ id: r.id, note: r.noteGlobale }))
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .slice(0, 5 * Math.floor(n / 5))
      .map((r) => r.note);
    expect(notesRetenues(unitesDeLaFormation(reponses, null), null)).toEqual(attendues);
  });
});

// ── 2. Ce que la règle promet, par force brute ───────────────────────────────

describe("aucun recoupement, sur 400 histoires tirées au sort", () => {
  /** Générateur à graine : un échec se rejoue. */
  function hasard(graine: number) {
    let x = graine;
    return (n: number) => {
      x = (x * 1_103_515_245 + 12_345) % 2_147_483_648;
      return Math.floor((x / 2_147_483_648) * n);
    };
  }
  const ENTREPRISES = ["A", "B", "C"];

  it("ni dans la moyenne, ni entre deux états, une entreprise n'isole moins de 5 réponses des autres", () => {
    let etatsAvecRestitution = 0;
    for (let graine = 1; graine <= 400; graine++) {
      const tirer = hasard(graine);
      // L'ordre des publications ne suit ni les identifiants, ni les dates de réponse.
      const rangs = Array.from({ length: 8 }, (_, k) => k);
      for (let i = rangs.length - 1; i > 0; i--) {
        const j = tirer(i + 1);
        [rangs[i], rangs[j]] = [rangs[j]!, rangs[i]!];
      }
      // Une fois sur trois, C est passée en « particulier » : elle a lu, ses réponses n'ont plus d'entreprise.
      const partie = tirer(3) === 0 ? "C" : null;
      const sessions: SessionDecrite[] = rangs.map((rang, k) => {
        const reponses = Array.from(
          { length: 1 + tirer(9) },
          () => [tirer(8) === 0 ? null : ENTREPRISES[tirer(3)]!, 1 + tirer(5)] as const,
        );
        const seule = ENTREPRISES[tirer(3)]!;
        const siennes = tirer(2) === 0 ? reponses : reponses.map(([, n]) => [seule, n] as const);
        const lues = siennes.map(([x, n]) => [x === partie ? null : x, n] as const);
        // Une session ordinaire arrive le jour où l'on y répond.
        if (tirer(4) === 0) return { id: `s${k}`, reponses: lues, repondues: jour(rang) };
        const presentes = ENTREPRISES.filter((e) => siennes.some(([x]) => x === e));
        return {
          id: `s${k}`,
          reponses: lues,
          repondues: jour(tirer(40)),
          restituable: publiee(
            40 + rang,
            ...presentes.map((e): [string, number | null] => {
              const n = siennes.filter(([x]) => x === e).length - (tirer(4) === 0 ? 1 : 0);
              return [e, n >= 5 ? n : null];
            }),
          ),
        };
      });

      let avant = new Set<string>();
      for (let n = 1; n <= sessions.length; n++) {
        // Les sessions restituables pas encore publiées sont déjà là, en attente.
        const etatDuJour = sessions.flatMap((s, k): SessionDecrite[] => {
          if (rangs[k]! < n) return [s];
          return s.restituable ? [{ ...s, restituable: { publieLe: null, lignes: [] } }] : [];
        });
        const { reponses, contexte } = decor(etatDuJour);
        // La note est remplacée par le rang de la réponse : on sait ainsi LESQUELLES sont publiées.
        const unites = unitesDeLaFormation(reponses, contexte);
        const rang = new Map(reponses.map((r, i) => [r.id, i]));
        const chiffrees = unites.map((u) => ({
          ...u,
          notes: u.notes.map((x) => ({ ...x, note: rang.get(x.reponse.id)! })),
        }));
        const publies = new Set(notesRetenues(chiffrees, contexte).map((i) => reponses[i]!.id));

        for (const e of ENTREPRISES) {
          const autres = (ids: Iterable<string>) =>
            [...ids].filter((id) => ![e, null].includes(contexte.origines.get(id)!.entreprise));
          const restituees = [...contexte.restituables].filter(([, s]) =>
            s.lignes.some((l) => l.entreprise === e),
          );
          const siennesPubliees = restituees.filter(([id]) =>
            [...publies].some((p) => contexte.origines.get(p)!.sessionId === id),
          );
          if (siennesPubliees.length > 0) {
            etatsAvecRestitution++;
            expect(autres(publies).length).toBeGreaterThanOrEqual(5);
          }
          for (const [id] of siennesPubliees) {
            const toutes = reponses.filter((r) => contexte.origines.get(r.id)!.sessionId === id);
            expect(toutes.every((r) => publies.has(r.id))).toBe(true);
          }
          // L'écart entre deux états : ce qui lui est déjà restitué, ou au moins 5 réponses.
          const ecart = [...publies].filter((p) => !avant.has(p));
          expect([...avant].every((p) => publies.has(p))).toBe(true);
          const inconnues = ecart.filter((p) => {
            const s = contexte.restituables.get(contexte.origines.get(p)!.sessionId);
            const taille = reponses.filter(
              (r) => contexte.origines.get(r.id)!.sessionId === contexte.origines.get(p)!.sessionId,
            ).length;
            return !s?.lignes.some((l) => l.entreprise === e && l.effectif === taille);
          });
          expect(inconnues.length === 0 || inconnues.length >= 5).toBe(true);
        }
        avant = publies;
      }
    }
    // Le tirage atteint bien le cas à protéger.
    expect(etatsAvecRestitution).toBeGreaterThan(100);
  });
});

// ── 3. Les deux calculs publics ──────────────────────────────────────────────

const FORMATION = "f-1";
const SLUG = "ia-generative";
const DEPUIS = new Date("2027-01-01T00:00:00Z");

let tables: Tables;
const table = (nom: string): Ligne[] => (tables[nom] ??= []);

function fiche(id: string, type = "entreprise") {
  table("client").push({ id, type });
}
const fusionner = (absorbeId: string, absorbantId: string) =>
  table("clientFusion").push({ absorbeId, absorbantId, defaiteLe: null });

interface SessionEnBase {
  readonly client?: string | null;
  readonly inter?: boolean;
  readonly debut?: Date;
  readonly essai?: boolean;
  /** Employeur porté par l'inscription, et note. */
  readonly notes: ReadonlyArray<readonly [string | null, number]>;
  readonly publiee?: ReadonlyArray<readonly [client: string, effectif: number | null]>;
}
function session(id: string, s: SessionEnBase) {
  const debut = s.debut ?? new Date("2027-02-01T08:00:00Z");
  const ligne: Ligne = {
    id,
    formationId: FORMATION,
    statut: "realisee",
    estTestInterne: s.essai ?? false,
    clientId: s.client ?? null,
    interEntreprises: s.inter ?? false,
    sessionReporteeId: null,
    dateDebut: debut,
    dateFin: debut,
    enrollments: [] as Ligne[],
  };
  s.notes.forEach(([clientId, noteGlobale], i) => {
    const enrollment: Ligne = {
      id: `e-${id}-${i}`,
      clientId,
      statut: "termine",
      estTestInterne: s.essai ?? false,
      tauxPresencePct: 100,
      createdAt: debut,
      session: ligne,
    };
    (ligne["enrollments"] as Ligne[]).push(enrollment);
    table("enrollment").push(enrollment);
    table("questionnaire").push({
      id: `q-${id}-${i}`,
      type: "satisfaction_chaud",
      reponduAt: new Date(debut.getTime() + JOUR),
      noteGlobale,
      enrollment,
    });
  });
  for (const [clientId, satisfactionEffectif] of s.publiee ?? []) {
    table("espaceClientRestitution").push({
      sessionId: id,
      clientId,
      satisfactionEffectif,
      publieLe: new Date(debut.getTime() + 40 * JOUR),
    });
  }
  table("trainingSession").push(ligne);
}

const fichePublique = async () =>
  (await getResultatsPublicsFormation(SLUG, DEPUIS))?.satisfaction ?? null;
const synthese = async () => (await getIndicateursPublics(2027)).tauxSatisfaction;
/** Le nombre de réponses publiées, sur les deux surfaces. */
const nombres = async () => [(await fichePublique())?.nbReponses ?? 0, (await synthese()).nb];

describe("la fiche et la synthèse annuelle", () => {
  const url = process.env["DATABASE_URL"];
  beforeEach(() => {
    process.env["DATABASE_URL"] = "postgresql://u:p@localhost:5432/axion";
    tables = { formation: [{ id: FORMATION, slug: SLUG, indicateursPubliesAt: DEPUIS }] };
    etat.tables = tables;
    etat.depuis = DEPUIS;
    etat.requetes = [];
    for (const id of ["A", "B", "C"]) fiche(id);
  });
  afterEach(() => {
    process.env["DATABASE_URL"] = url;
  });

  const deA = (n = 6) =>
    session("a", { client: "A", notes: fois(n, null, 5), publiee: [["A", n >= 5 ? n : null]] });
  /** Session d'avant la date plancher : ordinaire, mais dans l'année de la synthèse. */
  const ancienne = (notes: SessionEnBase["notes"], plus: Partial<SessionEnBase> = {}) => {
    etat.depuis = new Date("2027-01-15T00:00:00Z");
    session("o", { inter: true, debut: new Date("2027-01-05T08:00:00Z"), notes, ...plus });
  };

  it("4 autres : exclue ; 5 autres : incluse entière, sans arrondi flatteur", async () => {
    deA();
    ancienne([...fois(4, "B", 1), ...fois(1, "A", 1)]);
    expect(await nombres()).toEqual([5, 5]);
    table("enrollment").find((e) => e["id"] === "e-o-4")!["clientId"] = "B";
    expect(await nombres()).toEqual([11, 11]);
    // (6 × 5 + 5 × 1) / 11 = 3,18
    expect(await fichePublique()).toEqual({ moyenneSur5: 3.1, nbReponses: 11 });
    expect(await synthese()).toMatchObject({ tauxPct: 63.6, fiable: true });
  });

  it("5 autres dont 3 de la même entreprise fusionnée : exclue", async () => {
    deA();
    fiche("A-ancienne");
    fiche("A-origine");
    ancienne([...fois(2, "B", 1), ...fois(3, "A-origine", 1)]);
    expect(await nombres()).toEqual([11, 11]);
    fusionner("A-origine", "A-ancienne");
    fusionner("A-ancienne", "A");
    expect(await nombres()).toEqual([5, 5]);
  });

  it("restituée sous une fiche absorbée depuis : c'est la même entreprise", async () => {
    deA();
    ancienne(fois(5, "B", 1));
    fusionner("A", "B");
    expect(await nombres()).toEqual([5, 5]);
  });

  it("un particulier, un inscrit inter sans employeur : pas une autre entreprise", async () => {
    deA();
    fiche("P", "particulier");
    // Le client d'une session inter n'est pas l'employeur de ses inscrits.
    ancienne([...fois(4, "B", 1), ["P", 1]], { client: "C" });
    expect(await nombres()).toEqual([5, 5]);
    table("enrollment").find((e) => e["id"] === "e-o-4")!["clientId"] = null;
    expect(await nombres()).toEqual([5, 5]);
  });

  it("intra sans employeur : l'entreprise de la session, sauf si elle a été inter", async () => {
    deA();
    ancienne(fois(5, null, 1), { inter: false, client: "B" });
    expect(await nombres()).toEqual([11, 11]);
    table("activityLog").push({
      action: "qualiopi.session.inter_entreprises",
      targetType: "TrainingSession",
      targetId: "o",
    });
    expect(await nombres()).toEqual([5, 5]);
  });

  it("deux sessions restituables ensemble ; pas encore publiées, elles attendent", async () => {
    deA(5);
    session("b", { client: "B", notes: fois(5, null, 3), publiee: [["B", 5]] });
    expect(await nombres()).toEqual([10, 10]);
    tables["espaceClientRestitution"]!.pop();
    expect(await nombres()).toEqual([0, 0]);
  });

  it("moyenne vide : pas de note sur la fiche, pas de 0 % sur la synthèse", async () => {
    deA();
    expect(await getResultatsPublicsFormation(SLUG, DEPUIS)).toMatchObject({
      nbSessions: 1,
      nbStagiaires: 6,
      satisfaction: null,
    });
    expect(await synthese()).toEqual({
      tauxPct: 0,
      nb: 0,
      fiable: false,
      libelle: "En cours de constitution",
    });
  });

  it("la synthèse exige 5 autres réponses DANS l'année, même si la fiche les a toutes années confondues", async () => {
    deA();
    session("o", {
      inter: true,
      debut: new Date("2026-06-01T08:00:00Z"),
      notes: fois(5, "B", 1),
    });
    expect(await nombres()).toEqual([11, 0]);
  });

  it("une session sans aucune entreprise n'est restituée à personne : groupes de 5", async () => {
    fiche("P", "particulier");
    session("p", { client: "P", notes: fois(7, null, 4) });
    expect(await nombres()).toEqual([5, 5]);
  });

  describe("employeur pas encore saisi : la session attend, elle n'est jamais ordinaire", () => {
    const inscrits = () => table("enrollment").filter((e) => String(e["id"]).startsWith("e-n-"));
    const publier = (clientId: string, satisfactionEffectif: number) =>
      table("espaceClientRestitution").push({
        sessionId: "n",
        clientId,
        satisfactionEffectif,
        publieLe: new Date("2027-04-01T00:00:00Z"),
      });

    it.each([
      ["inter", true],
      ["intra", false],
    ])("%s : sans employeur, puis employeur saisi, puis restituée : 5, 5, 11", async (_, inter) => {
      ancienne(fois(5, "B", 1));
      session("n", { inter, notes: fois(6, null, 5) });
      const etats = [await nombres()];
      if (inter) for (const e of inscrits()) e["clientId"] = "A";
      else table("trainingSession").find((s) => s["id"] === "n")!["clientId"] = "A";
      etats.push(await nombres());
      publier("A", 6);
      etats.push(await nombres());
      // Rangée parmi les ordinaires, elle donnerait 10, 5, 11.
      expect(etats).toEqual([
        [5, 5],
        [5, 5],
        [11, 11],
      ]);
    });

    it("inter de particuliers : ordinaire si chacun a sa fiche, en attente s'il en manque une", async () => {
      fiche("P", "particulier");
      session("n", { inter: true, notes: fois(6, "P", 4) });
      expect(await nombres()).toEqual([5, 5]);
      inscrits()[5]!["clientId"] = null;
      expect(await nombres()).toEqual([0, 0]);
    });

    it("un inscrit sans employeur qui n'a pas répondu suffit à faire attendre", async () => {
      fiche("P", "particulier");
      session("n", { inter: true, notes: fois(6, "P", 4) });
      table("questionnaire").pop();
      inscrits()[5]!["clientId"] = null;
      expect(await nombres()).toEqual([0, 0]);
    });

    it("intra d'un particulier : ordinaire, sauf si la session a été inter", async () => {
      fiche("P", "particulier");
      session("n", { client: "P", notes: [...fois(5, "P", 4), [null, 4]] });
      // Le seul inscrit sans employeur n'a pas répondu.
      table("questionnaire").pop();
      expect(await nombres()).toEqual([5, 5]);
      table("activityLog").push({
        action: "qualiopi.session.inter_entreprises",
        targetType: "TrainingSession",
        targetId: "n",
      });
      expect(await nombres()).toEqual([0, 0]);
    });
  });

  describe("une fiche qui a lu, puis supprimée ou passée en « particulier »", () => {
    const sort: Record<string, () => void> = {
      supprimée: () => {
        tables["client"] = table("client").filter((c) => c["id"] !== "A");
        for (const l of [...table("enrollment"), ...table("trainingSession")]) {
          if (l["clientId"] === "A") l["clientId"] = null;
        }
      },
      "passée en particulier": () => {
        table("client").find((c) => c["id"] === "A")!["type"] = "particulier";
      },
    };

    it.each(Object.keys(sort))(
      "%s : son lot reste, les sessions suivantes entrent",
      async (cas) => {
        deA();
        ancienne(fois(5, "B", 1));
        session("c", { client: "C", notes: fois(5, null, 3), publiee: [["C", 5]] });
        expect(await nombres()).toEqual([16, 16]);
        sort[cas]!();
        expect(await nombres()).toEqual([16, 16]);
      },
    );

    it.each(Object.keys(sort))("%s : elle reste protégée comme lectrice", async (cas) => {
      deA();
      ancienne([...fois(4, "B", 1), ...fois(1, null, 1)]);
      sort[cas]!();
      expect(await nombres()).toEqual([5, 5]);
    });
  });

  it("une séance d'essai ne compte pas parmi les autres entreprises", async () => {
    deA();
    session("e", { inter: true, essai: true, debut: new Date(0), notes: fois(5, "B", 1) });
    expect(await nombres()).toEqual([0, 0]);
  });

  it("table absente : la session attend ; autre panne : jamais de moyenne sans la règle", async () => {
    deA();
    ancienne(fois(5, "B", 1));
    const panne = (code: string) => {
      Object.defineProperty(tables, "espaceClientRestitution", {
        configurable: true,
        get() {
          throw Object.assign(new Error("panne"), { code });
        },
      });
    };
    panne("P2021");
    expect(await nombres()).toEqual([5, 5]);
    panne("P1001");
    expect(await getResultatsPublicsFormation(SLUG, DEPUIS)).toBeNull();
    await expect(getIndicateursPublics(2027)).rejects.toThrow("panne");
  });

  it("le nombre de requêtes ne dépend pas du nombre de sessions", async () => {
    const compter = async () => {
      etat.requetes = [];
      await fichePublique();
      return etat.requetes.length;
    };
    deA();
    ancienne(fois(5, "B", 1));
    const deux = await compter();
    for (let i = 0; i < 20; i++) {
      session(`s${i}`, { client: "C", notes: fois(5, null, 4), publiee: [["C", 5]] });
    }
    expect(await compter()).toBe(deux);
  });

  describe("interrupteur éteint (`null`)", () => {
    const remplir = () => {
      deA(6);
      session("b", { client: "B", notes: fois(4, null, 1), publiee: [["B", null]] });
      ancienne([...fois(2, "A", 2), ...fois(1, null, 3)]);
    };

    it("chiffres de l'ADR 0087, au dixième près, et aucune requête de plus", async () => {
      remplir();
      etat.depuis = null;
      etat.requetes = [];
      // 13 réponses → 10 publiées, les plus anciennes : 2, 2, 3, puis « a » (6 × 5), puis une de « b ».
      expect(await fichePublique()).toEqual({ moyenneSur5: 3.8, nbReponses: 10 });
      expect(etat.requetes.sort()).toEqual([
        "enrollment",
        "formation",
        "questionnaire",
        "trainingSession",
      ]);
      expect(await synthese()).toEqual({ tauxPct: 76, nb: 10, fiable: true, libelle: "76 %" });
      expect(etat.requetes).not.toContain("espaceClientRestitution");
      expect(etat.requetes).not.toContain("clientFusion");
    });

    it("témoin : allumé, les mêmes données changent", async () => {
      remplir();
      expect(await nombres()).toEqual([0, 0]);
    });

    it("la vraie constante est `null`", async () => {
      const vrai = await vi.importActual<
        typeof import("@/server/qualiopi/restitution-client/depuis")
      >("@/server/qualiopi/restitution-client/depuis");
      expect(vrai.RESTITUTION_DEPUIS).toBeNull();
    });
  });
});
