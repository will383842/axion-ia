/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  actif: true,
  depuis: new Date("2026-12-01T00:00:00Z") as Date | null,
  demandes: [] as Array<Record<string, unknown>>,
  subs: [] as Array<Record<string, unknown>>,
  opposees: new Set<string>(),
  enqueue: vi.fn(),
  update: vi.fn(),
}));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { relancesEntreprise: "equipe.relances_entreprise" },
  lireInterrupteursEquipe: async () => ({
    "equipe.relances_entreprise": { actif: h.actif, depuis: h.depuis },
  }),
}));
vi.mock("@/server/email/opposition", () => ({
  estOpposee: async (a: string) => h.opposees.has(a),
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: (...a: unknown[]) => h.enqueue(...a),
}));

import {
  PLAFOND_ENVOIS_PAR_PASSAGE,
  passerRelancesDemandesPages,
  RELANCES_DEMANDE_PAGE,
} from "../relances";

const paris = (l: string) => new Date(`${l}:00+01:00`);

function demande(over: Record<string, unknown> = {}) {
  return {
    id: "d1",
    submissionId: "s1",
    creeAt: paris("2026-12-04T10:00"), // vendredi
    relance1At: null,
    relance2At: null,
    relancesArreteesAt: null,
    // Par défaut, quelqu'un a déjà tenté d'appeler : les anciens tests gardent leur sens.
    rappelAxionAt: new Date("2026-12-05T09:00:00Z") as Date | null,
    rappelAxionIssue: null,
    rappelPersonneAt: null,
    issue: "en_cours",
    calendlyEventId: null,
    ...over,
  };
}

type Cond = Record<string, unknown>;

/** Applique le vrai filtre du `where` (égalité, null, gte, gt, OR, AND) à une ligne. */
function correspond(row: Record<string, unknown>, w: Cond): boolean {
  return Object.entries(w).every(([k, c]) => {
    if (k === "OR") return (c as Cond[]).some((x) => correspond(row, x));
    if (k === "AND") return (c as Cond[]).every((x) => correspond(row, x));
    const v = row[k];
    if (c === null) return v === null;
    if (c instanceof Date) return v instanceof Date && v.getTime() === c.getTime();
    if (typeof c === "object") {
      const { gte, gt } = c as { gte?: Date | string; gt?: Date | string };
      const cmp = (x: unknown, y: Date | string) =>
        x instanceof Date && y instanceof Date
          ? x.getTime() - y.getTime()
          : String(x).localeCompare(String(y));
      if (gte !== undefined && !(cmp(v, gte) >= 0)) return false;
      if (gt !== undefined && !(cmp(v, gt) > 0)) return false;
      return true;
    }
    return v === c;
  });
}

type Tri = Array<Record<string, "asc" | "desc">>;

/** Comparaison de deux valeurs de colonne (dates par instant, le reste par texte). */
function comparer(x: unknown, y: unknown): number {
  return x instanceof Date && y instanceof Date
    ? x.getTime() - y.getTime()
    : String(x).localeCompare(String(y));
}

/** Applique le VRAI `orderBy` reçu : un tri omis ou une clé retirée change le résultat. */
function trier(lignes: Array<Record<string, unknown>>, tri: Tri | undefined) {
  const cles = (tri ?? []).flatMap((t) => Object.entries(t));
  return [...lignes].sort((x, y) => {
    for (const [cle, sens] of cles) {
      const c = comparer(x[cle], y[cle]);
      if (c !== 0) return sens === "desc" ? -c : c;
    }
    return 0;
  });
}

function db() {
  return {
    teamMemberDemande: {
      // Fidèle : applique le `where`, le `orderBy` et le `take` réellement reçus. Ce que le tri ne
      // départage pas reste dans l'ordre, arbitraire, du stockage (ici : inversé), comme Postgres.
      findMany: async (a: { where: Cond; orderBy?: Tri; take?: number }) => {
        const filtrees = h.demandes.filter((d) => correspond(d, a.where));
        const triees = trier([...filtrees].reverse(), a.orderBy);
        return triees.slice(0, a.take);
      },
      updateMany: (a: { where: Cond; data: Record<string, unknown> }) => {
        h.update(a);
        const touchees = h.demandes.filter((d) => correspond(d, a.where));
        for (const d of touchees) Object.assign(d, a.data);
        return Promise.resolve({ count: touchees.length });
      },
    },
    submission: { findMany: async () => h.subs },
  } as never;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.actif = true;
  h.depuis = new Date("2026-12-01T00:00:00Z");
  h.opposees = new Set();
  h.enqueue.mockResolvedValue({ enqueued: true });
  h.demandes = [demande()];
  h.subs = [
    {
      id: "s1",
      status: "new",
      deletedAt: null,
      contactEmail: "a@exemple.test",
      submittedAt: paris("2026-12-04T10:00"),
      details: {},
    },
  ];
});

describe("relances J+2 / J+7 [E7b]", () => {
  it("les deux étapes sont figées", () => {
    expect(RELANCES_DEMANDE_PAGE).toEqual([
      { etape: "j2", joursOuvres: 2 },
      { etape: "j7", joursOuvres: 7 },
    ]);
  });
  it("interrupteur éteint : rien", async () => {
    h.actif = false;
    const r = await passerRelancesDemandesPages(paris("2026-12-21T10:00"), db());
    expect(r.envoyees).toBe(0);
    expect(h.enqueue).not.toHaveBeenCalled();
  });
  it("vendredi 10 h : pas de j2 lundi, j2 le mardi", async () => {
    await passerRelancesDemandesPages(paris("2026-12-08T09:59"), db());
    expect(h.enqueue).not.toHaveBeenCalled();
    await passerRelancesDemandesPages(paris("2026-12-08T10:01"), db());
    expect(h.enqueue).toHaveBeenCalledTimes(1);
    const [gabarit, , , payload, opts] = h.enqueue.mock.calls[0]!;
    expect(gabarit).toBe("entreprise-demande-page-relance");
    expect(payload).toMatchObject({ etape: "j2", submissionId: "s1" });
    expect(opts).toMatchObject({
      jobId: "demande-page-relance-j2-d1",
      entityType: "Submission",
      entityId: "s1",
    });
    expect(h.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { relance1At: expect.any(Date) } }),
    );
  });
  it("jour férié sauté (demande jeudi 24/12 10 h : j2 pas avant le lundi 28/12)", async () => {
    h.demandes = [demande({ creeAt: paris("2026-12-24T10:00") })];
    h.subs = [{ ...h.subs[0]!, submittedAt: paris("2026-12-24T10:00") }];
    await passerRelancesDemandesPages(paris("2026-12-28T09:00"), db());
    expect(h.enqueue).not.toHaveBeenCalled();
    await passerRelancesDemandesPages(paris("2026-12-29T10:01"), db());
    expect(h.enqueue).toHaveBeenCalledTimes(1);
  });
  it("j7 seulement après j2, et jamais de troisième", async () => {
    h.demandes = [demande({ relance1At: paris("2026-12-08T10:01") })];
    await passerRelancesDemandesPages(paris("2026-12-14T09:00"), db());
    expect(h.enqueue).not.toHaveBeenCalled();
    await passerRelancesDemandesPages(paris("2026-12-15T10:01"), db());
    expect(h.enqueue.mock.calls[0]![3]).toMatchObject({ etape: "j7" });
    h.enqueue.mockClear();
    h.demandes = [demande({ relance1At: new Date(), relance2At: new Date() })];
    await passerRelancesDemandesPages(paris("2027-01-29T10:00"), db());
    expect(h.enqueue).not.toHaveBeenCalled();
  });
  it("une demande reçue avant l'allumage n'est pas relancée", async () => {
    h.depuis = new Date("2026-12-10T00:00:00Z");
    await passerRelancesDemandesPages(paris("2026-12-21T10:00"), db());
    expect(h.enqueue).not.toHaveBeenCalled();
  });
  const arrets: Array<[string, Record<string, unknown>, Record<string, unknown>]> = [
    ["visio", { calendlyEventId: "ev" }, {}],
    // Audit e-mails n°6 : plus de « on en parle ? » après le clic « J'ai rappelé » ou une clôture.
    ["rappele", { rappelPersonneAt: new Date("2026-12-05T10:00:00Z") }, {}],
    ["close", { issue: "perdue" }, {}],
    ["joint", { rappelAxionIssue: "joint" }, {}],
    ["repondu_ailleurs", {}, { details: { reponduHorsCircuitAt: "2026-12-05T10:00:00Z" } }],
    ["archivee", {}, { status: "archived" }],
    ["archivee", {}, { deletedAt: new Date() }],
    ["opposition", {}, {}],
  ];
  for (const [motif, d, s] of arrets) {
    it(`arrêt « ${motif} » : aucune relance, marqueur posé`, async () => {
      h.demandes = [demande(d)];
      h.subs = [{ ...h.subs[0]!, ...s }];
      if (motif === "opposition") h.opposees.add("a@exemple.test");
      await passerRelancesDemandesPages(paris("2026-12-21T10:00"), db());
      expect(h.enqueue).not.toHaveBeenCalled();
      expect(h.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { relancesArreteesAt: expect.any(Date), relancesMotif: motif },
        }),
      );
    });
  }
  it("personne n'a appelé : aucun envoi, aucun updateMany", async () => {
    h.demandes = [demande({ rappelAxionAt: null })];
    const r = await passerRelancesDemandesPages(paris("2026-12-21T10:00"), db());
    expect(h.enqueue).not.toHaveBeenCalled();
    expect(h.update).not.toHaveBeenCalled();
    expect(r).toEqual({ envoyees: 0, arretees: 0 });
  });
  it("appel sans réponse (pas_joint, rappelAxionAt posé) : le j2 part", async () => {
    h.demandes = [demande({ rappelAxionIssue: "pas_joint" })];
    await passerRelancesDemandesPages(paris("2026-12-08T10:01"), db());
    expect(h.enqueue.mock.calls[0]![3]).toMatchObject({ etape: "j2" });
  });
  it("jamais appelée mais close : l'arrêt est quand même enregistré", async () => {
    h.demandes = [demande({ rappelAxionAt: null, issue: "perdue" })];
    await passerRelancesDemandesPages(paris("2026-12-21T10:00"), db());
    expect(h.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { relancesArreteesAt: expect.any(Date), relancesMotif: "close" },
      }),
    );
  });
  it("plus de 200 demandes jamais appelées devant : les suivantes sont quand même traitées", async () => {
    const jamais = Array.from({ length: 450 }, (_, i) =>
      demande({
        id: `n${String(i).padStart(4, "0")}`,
        submissionId: "s1",
        creeAt: new Date(paris("2026-12-02T10:00").getTime() + i * 1000),
        rappelAxionAt: null,
      }),
    );
    const appelee = demande({ id: "z-appelee", creeAt: paris("2026-12-04T10:00") });
    h.demandes = [...jamais, appelee];
    await passerRelancesDemandesPages(paris("2026-12-21T10:00"), db());
    expect(h.enqueue).toHaveBeenCalledTimes(1);
    expect(h.enqueue.mock.calls[0]![4]).toMatchObject({
      jobId: "demande-page-relance-j2-z-appelee",
    });
    expect(h.update).toHaveBeenCalledTimes(1);
  });
  it("la 200e demande est arrêtée : la 201e est quand même traitée au même passage", async () => {
    const lot = Array.from({ length: 201 }, (_, i) =>
      demande({
        id: `p${String(i).padStart(4, "0")}`,
        creeAt: new Date(paris("2026-12-02T10:00").getTime() + i * 1000),
        rappelAxionAt: null,
        // la 200e (indice 199) est close : son arrêt sort la ligne du filtre
        ...(i === 199 ? { issue: "perdue" } : {}),
        // la 201e a été appelée : elle doit recevoir son j2
        ...(i === 200 ? { rappelAxionAt: new Date("2026-12-05T09:00:00Z") } : {}),
      }),
    );
    h.demandes = lot;
    const r = await passerRelancesDemandesPages(paris("2026-12-21T10:00"), db());
    expect(r).toEqual({ envoyees: 1, arretees: 1 });
    expect(h.enqueue).toHaveBeenCalledTimes(1);
    expect(h.enqueue.mock.calls[0]![4]).toMatchObject({ jobId: "demande-page-relance-j2-p0200" });
  });
  describe("pagination (faux `findMany` fidèle : where, orderBy et take réels)", () => {
    const instant = paris("2026-12-02T10:00");
    const rang = (i: number) => `t${String(i).padStart(4, "0")}`;

    it("plus de 200 lignes au MÊME instant : celle qui est après la première page est atteinte", async () => {
      // 450 demandes jamais appelées (elles restent dans le filtre) dont une appelée, en deuxième page.
      const jamais = Array.from({ length: 450 }, (_, i) =>
        demande({ id: rang(i), creeAt: instant, rappelAxionAt: null }),
      );
      h.demandes = [
        ...jamais.slice(0, 225),
        demande({ id: "t0225", creeAt: instant }),
        ...jamais.slice(226),
      ];
      const r = await passerRelancesDemandesPages(paris("2026-12-21T10:00"), db());
      expect(r).toEqual({ envoyees: 1, arretees: 0 });
      expect(h.enqueue.mock.calls[0]![4]).toMatchObject({
        jobId: "demande-page-relance-j2-t0225",
      });
    });
    it("lignes au même instant, mélange d'appelées et de closes : aucune oubliée, aucun doublon", async () => {
      h.demandes = Array.from({ length: 330 }, (_, i) =>
        i % 3 === 0
          ? demande({ id: rang(i), creeAt: instant })
          : i % 3 === 1
            ? demande({ id: rang(i), creeAt: instant, rappelAxionAt: null, issue: "perdue" })
            : demande({ id: rang(i), creeAt: instant, rappelAxionAt: null }),
      );
      const total = { envoyees: 0, arretees: 0 };
      for (let passage = 0; passage < 6; passage++) {
        const r = await passerRelancesDemandesPages(paris("2026-12-21T10:00"), db());
        total.envoyees += r.envoyees;
        total.arretees += r.arretees;
      }
      expect(total).toEqual({ envoyees: 110, arretees: 110 });
      const jobs = h.enqueue.mock.calls.map((c) => (c[4] as { jobId: string }).jobId);
      expect(new Set(jobs).size).toBe(110);
    });
    it("le curseur n'avance pas : on s'arrête et on le trace, sans boucle sans fin", async () => {
      const page = Array.from({ length: 200 }, (_, i) =>
        demande({ id: rang(i), creeAt: instant, rappelAxionAt: null }),
      );
      const findMany = vi.fn(async () => {
        if (findMany.mock.calls.length > 5) throw new Error("boucle sans fin");
        return page;
      });
      const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const faux = {
        teamMemberDemande: { findMany, updateMany: vi.fn() },
        submission: { findMany: async () => h.subs },
      } as never;
      await passerRelancesDemandesPages(paris("2026-12-21T10:00"), faux);
      expect(findMany.mock.calls.length).toBeLessThanOrEqual(2);
      expect(erreur).toHaveBeenCalledWith(expect.stringContaining("curseur"));
      erreur.mockRestore();
    });
  });

  describe("plafond d'envois par passage", () => {
    const prete = (i: number, over: Record<string, unknown> = {}) =>
      demande({
        id: `e${String(i).padStart(4, "0")}`,
        creeAt: new Date(paris("2026-12-02T10:00").getTime() + i * 1000),
        ...over,
      });
    const jobs = () => h.enqueue.mock.calls.map((c) => (c[4] as { jobId: string }).jobId);

    it("120 relances échues : 50, puis 50, puis 20, les plus anciennes d'abord, sans doublon", async () => {
      expect(PLAFOND_ENVOIS_PAR_PASSAGE).toBe(50);
      h.demandes = Array.from({ length: 120 }, (_, i) => prete(i));
      const maintenant = paris("2026-12-10T10:00");
      const r1 = await passerRelancesDemandesPages(maintenant, db());
      expect(r1.envoyees).toBe(50);
      expect(jobs()).toEqual(
        Array.from(
          { length: 50 },
          (_, i) => `demande-page-relance-j2-e${String(i).padStart(4, "0")}`,
        ),
      );
      // Les 70 autres n'ont aucun marqueur : le passage suivant les reprend.
      expect(h.demandes.filter((d) => d["relance1At"] === null)).toHaveLength(70);
      const r2 = await passerRelancesDemandesPages(maintenant, db());
      expect(r2.envoyees).toBe(50);
      const r3 = await passerRelancesDemandesPages(maintenant, db());
      expect(r3.envoyees).toBe(20);
      expect(jobs()).toHaveLength(120);
      expect(new Set(jobs()).size).toBe(120);
    });
    it("les arrêts ne comptent pas dans le plafond", async () => {
      h.demandes = [
        ...Array.from({ length: 80 }, (_, i) => prete(i, { issue: "perdue" })),
        ...Array.from({ length: 60 }, (_, i) => prete(100 + i)),
      ];
      const r = await passerRelancesDemandesPages(paris("2026-12-10T10:00"), db());
      expect(r).toEqual({ envoyees: 50, arretees: 80 });
    });
    it("une ligne en erreur à chaque passage ne consomme pas le plafond", async () => {
      h.demandes = Array.from({ length: 60 }, (_, i) => prete(i));
      h.enqueue.mockImplementation(async (...a: unknown[]) => {
        if ((a[4] as { jobId: string }).jobId.endsWith("e0000")) throw new Error("redis");
        return { enqueued: true };
      });
      const maintenant = paris("2026-12-10T10:00");
      expect((await passerRelancesDemandesPages(maintenant, db())).envoyees).toBe(50);
      expect((await passerRelancesDemandesPages(maintenant, db())).envoyees).toBe(9);
      // Même passage suivant : la ligne en erreur est réessayée, les 59 autres sont intactes.
      expect((await passerRelancesDemandesPages(maintenant, db())).envoyees).toBe(0);
      expect(h.demandes.filter((d) => d["relance1At"] === null)).toHaveLength(1);
    });
  });
  it("appel tardif : j2 part, j7 pas au passage suivant, puis après l'écart normal", async () => {
    // reçue vendredi 4/12 ; j2 part très tard, le lundi 14/12 ; j7 (7 j ouvrés) serait déjà échu.
    await passerRelancesDemandesPages(paris("2026-12-14T10:00"), db());
    expect(h.enqueue.mock.calls[0]![3]).toMatchObject({ etape: "j2" });
    h.enqueue.mockClear();
    await passerRelancesDemandesPages(paris("2026-12-15T10:00"), db());
    expect(h.enqueue).not.toHaveBeenCalled();
    // écart normal j7 - j2 = 5 jours ouvrés après le lundi 14/12 : lundi 21/12.
    await passerRelancesDemandesPages(paris("2026-12-18T10:00"), db());
    expect(h.enqueue).not.toHaveBeenCalled();
    await passerRelancesDemandesPages(paris("2026-12-21T10:01"), db());
    expect(h.enqueue.mock.calls[0]![3]).toMatchObject({ etape: "j7" });
  });
  it("échec de mise en file : marqueur vide, repris au passage suivant", async () => {
    h.enqueue.mockRejectedValueOnce(new Error("redis"));
    await passerRelancesDemandesPages(paris("2026-12-08T10:01"), db());
    expect(h.update).not.toHaveBeenCalled();
    await passerRelancesDemandesPages(paris("2026-12-08T10:06"), db());
    expect(h.enqueue).toHaveBeenCalledTimes(2);
    expect(h.update).toHaveBeenCalledTimes(1);
  });
  it("rien n'est parti (enqueued:false, sans erreur) : pas de marqueur, repris ensuite (audit n°7)", async () => {
    h.enqueue.mockResolvedValueOnce({ enqueued: false });
    await passerRelancesDemandesPages(paris("2026-12-08T10:01"), db());
    expect(h.update).not.toHaveBeenCalled();
  });
  it("adresse retenue : relances arrêtées avec le motif « retenu », plus de nouvel essai", async () => {
    h.enqueue.mockResolvedValueOnce({ enqueued: false, retenu: "rebond_dur" });
    const r = await passerRelancesDemandesPages(paris("2026-12-08T10:01"), db());
    expect(h.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { relancesArreteesAt: expect.any(Date), relancesMotif: "retenu" },
      }),
    );
    expect(r.arretees).toBe(1);
  });
  it("garé en validation : le marqueur est posé (il partira après approbation)", async () => {
    h.enqueue.mockResolvedValueOnce({ enqueued: false, garePourValidation: true });
    await passerRelancesDemandesPages(paris("2026-12-08T10:01"), db());
    expect(h.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { relance1At: expect.any(Date) } }),
    );
  });
  it("la charge ne nomme jamais le collaborateur", async () => {
    await passerRelancesDemandesPages(paris("2026-12-08T10:01"), db());
    expect(JSON.stringify(h.enqueue.mock.calls[0]![3])).not.toMatch(
      /memberId|collaborat|apporteur/i,
    );
    const src = readFileSync(join(process.cwd(), "src/server/equipe/demandes/relances.ts"), "utf8");
    expect(src).not.toMatch(/presentations/);
  });
});

describe("worker et planification [E7b]", () => {
  it("`demandes-pages` est connu et aiguillé AVANT le calcul de `type`", () => {
    const w = readFileSync(
      join(process.cwd(), "src/server/queue/workers/apporteur-crons-worker.ts"),
      "utf8",
    );
    expect(w).toMatch(/"demandes-pages": true/);
    expect(w.indexOf('est("demandes-pages")')).toBeGreaterThan(-1);
    expect(w.indexOf('est("demandes-pages")')).toBeLessThan(w.indexOf("const type ="));
  });
  it("planification posée, jours ouvrés 8 h UTC, jobId stable", () => {
    const q = readFileSync(join(process.cwd(), "src/server/queue/queues.ts"), "utf8");
    expect(q).toMatch(/PATTERN_DEMANDES_PAGES = "0 8 \* \* 1-5"/);
    expect(q).toMatch(
      /type: "demandes-pages" as const,\s*pattern: PATTERN_DEMANDES_PAGES,\s*jobId: "apporteur-demandes-pages-cron"/,
    );
  });
});

describe("relances suspendues, régime appel", () => {
  const appel = (over: Record<string, unknown> = {}) =>
    demande({ regime: "appel_v4", appelEtat: null, ...over });
  const passe = (l: string) => passerRelancesDemandesPages(paris(l), db());
  const rien = () => {
    expect(h.enqueue).not.toHaveBeenCalled();
    expect(h.update).not.toHaveBeenCalled();
  };

  it("offre ouverte : sautée, aucun arrêt, aucun envoi", async () => {
    h.demandes = [appel({ gardeJusquAt: paris("2026-12-09T18:00") })];
    await passe("2026-12-09T10:00");
    rien();
  });
  it("option ouverte : sautée, aucun arrêt, aucun envoi", async () => {
    h.demandes = [appel({ appelEtat: "option", appelJusquAt: paris("2026-12-09T18:00") })];
    await passe("2026-12-09T10:00");
    rien();
  });
  it("à l'heure pile : échue, mais la relance attend le jour ouvré suivant", async () => {
    h.demandes = [appel({ gardeJusquAt: paris("2026-12-09T18:00") })];
    await passe("2026-12-09T18:00");
    rien();
    await passe("2026-12-10T10:00");
    expect(h.enqueue).toHaveBeenCalledTimes(1);
  });
  it("reprise un vendredi soir : ni samedi ni dimanche, le lundi", async () => {
    h.demandes = [appel({ appelEtat: "option", appelJusquAt: paris("2026-12-11T19:00") })];
    await passe("2026-12-12T10:00");
    await passe("2026-12-13T10:00");
    rien();
    await passe("2026-12-14T10:00");
    expect(h.enqueue).toHaveBeenCalledTimes(1);
  });
  it("prise sans contact : n'arrête rien, relance après la fin de l'offre", async () => {
    h.demandes = [
      appel({ appelPrisAt: paris("2026-12-08T09:00"), gardeJusquAt: paris("2026-12-09T18:00") }),
    ];
    await passe("2026-12-09T10:00");
    rien();
    await passe("2026-12-10T10:00");
    expect(h.enqueue).toHaveBeenCalledTimes(1);
  });
  it("contact déclaré pendant l'offre : arrêt « rappele »", async () => {
    h.demandes = [
      appel({
        rappelPersonneAt: paris("2026-12-08T11:00"),
        gardeJusquAt: paris("2026-12-09T18:00"),
      }),
    ];
    await passe("2026-12-09T10:00");
    expect(h.enqueue).not.toHaveBeenCalled();
    expect(h.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ relancesMotif: "rappele" }) }),
    );
  });
  it("opposition pendant l'offre : arrêt « opposition »", async () => {
    h.demandes = [appel({ gardeJusquAt: paris("2026-12-09T18:00") })];
    h.opposees.add("a@exemple.test");
    await passe("2026-12-09T10:00");
    expect(h.enqueue).not.toHaveBeenCalled();
    expect(h.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ relancesMotif: "opposition" }) }),
    );
  });
  describe("une fin de demande pendant l'offre n'arrête pas ; l'arrêt est posé une fois l'offre échue", () => {
    const OFFRE = "2026-12-09T18:00";
    const cas: Array<[string, () => void, string]> = [
      [
        "clôturée en console",
        () => {
          h.demandes[0]!.issue = "close";
        },
        "close",
      ],
      [
        "archivée",
        () => {
          h.subs[0]!.status = "archived";
        },
        "archivee",
      ],
      [
        "répondue hors circuit",
        () => {
          h.subs[0]!.details = { reponduHorsCircuitAt: "2026-12-08T12:00:00Z" };
        },
        "repondu_ailleurs",
      ],
    ];
    for (const [nom, pose, motif] of cas) {
      it(`${nom} : sautée pendant l'offre, arrêt « ${motif} » une fois échue`, async () => {
        h.demandes = [appel({ gardeJusquAt: paris(OFFRE) })];
        pose();
        await passe("2026-12-09T10:00");
        rien();
        await passe("2026-12-09T18:00");
        expect(h.enqueue).not.toHaveBeenCalled();
        expect(h.update).toHaveBeenCalledTimes(1);
        expect(h.update).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({ relancesMotif: motif }),
          }),
        );
      });
    }
  });
  it("client joint par Axion-IA.com pendant l'offre : arrêt « joint », aucun envoi", async () => {
    h.demandes = [appel({ rappelAxionIssue: "joint", gardeJusquAt: paris("2026-12-09T18:00") })];
    await passe("2026-12-09T10:00");
    expect(h.enqueue).not.toHaveBeenCalled();
    expect(h.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ relancesMotif: "joint" }) }),
    );
  });
  it("« pas joint » ne ferme pas la suspension : sautée pendant l'offre, relancée ensuite", async () => {
    h.demandes = [
      appel({ rappelAxionIssue: "pas_joint", gardeJusquAt: paris("2026-12-09T18:00") }),
    ];
    await passe("2026-12-09T10:00");
    rien();
    await passe("2026-12-10T10:00");
    expect(h.enqueue).toHaveBeenCalledTimes(1);
    expect(h.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { relance1At: expect.any(Date) } }),
    );
  });
  it("régime ancien : inchangé, la date d'offre n'y change rien", async () => {
    h.demandes = [demande({ regime: "garde_v3", gardeJusquAt: paris("2026-12-20T18:00") })];
    await passe("2026-12-08T10:01");
    expect(h.enqueue).toHaveBeenCalledTimes(1);
  });
  it("colonne absente : sortie silencieuse", async () => {
    const casse = {
      teamMemberDemande: {
        findMany: async () => {
          throw Object.assign(new Error("absente"), { code: "P2022" });
        },
      },
      submission: { findMany: async () => [] },
    } as never;
    await expect(passerRelancesDemandesPages(paris("2026-12-08T10:01"), casse)).resolves.toEqual({
      envoyees: 0,
      arretees: 0,
    });
  });
});

describe("relances : jours non ouvrés, demandes attribuées, journal", () => {
  const passe = (l: string) => passerRelancesDemandesPages(paris(l), db());

  it("aucun envoi un férié en semaine (25/12, 1/1), repris le premier jour ouvré", async () => {
    h.demandes = [demande({ creeAt: paris("2026-12-22T10:00") })];
    h.subs = [{ ...h.subs[0]!, submittedAt: paris("2026-12-22T10:00") }];
    await passe("2026-12-25T10:00");
    expect(h.enqueue).not.toHaveBeenCalled();
    expect(h.update).not.toHaveBeenCalled();
    await passe("2026-12-28T10:00");
    expect(h.enqueue).toHaveBeenCalledTimes(1);

    h.enqueue.mockClear();
    h.demandes = [demande({ creeAt: paris("2026-12-29T10:00") })];
    h.subs = [{ ...h.subs[0]!, submittedAt: paris("2026-12-29T10:00") }];
    await passe("2027-01-01T10:00");
    expect(h.enqueue).not.toHaveBeenCalled();
  });
  it("un jour non ouvré enregistre quand même un arrêt", async () => {
    h.demandes = [demande({ issue: "close_manuel" })];
    const r = await passe("2026-12-25T10:00");
    expect(r.arretees).toBe(1);
    expect(h.enqueue).not.toHaveBeenCalled();
  });
  const attribuees: Array<[string, Record<string, unknown>, string]> = [
    ["attribuee", { regime: "appel_v4", appelEtat: "attribuee" }, "attribuee"],
    ["forcee", { regime: "appel_v4", appelEtat: "forcee" }, "attribuee"],
    ["close_autre", { appelEtat: "close_autre" }, "autre_apporteur"],
    [
      "reprise « autre déclaration »",
      { regime: "appel_v4", repriseMotif: "autre_declaration" },
      "autre_apporteur",
    ],
  ];
  for (const [nom, champs, motif] of attribuees) {
    it(`${nom} : plus aucune relance, motif « ${motif} » enregistré`, async () => {
      h.demandes = [demande(champs)];
      const r = await passe("2026-12-10T10:00");
      expect(h.enqueue).not.toHaveBeenCalled();
      expect(r.arretees).toBe(1);
      expect(h.demandes[0]).toMatchObject({ relancesMotif: motif });
    });
  }
  it("journalise, sans donnée personnelle, un échec de mise en file et l'absence de Redis", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    h.enqueue.mockRejectedValueOnce(Object.assign(new Error("a@exemple.test"), { code: "E1" }));
    await passe("2026-12-08T10:01");
    h.enqueue.mockResolvedValueOnce({ enqueued: false });
    await passe("2026-12-08T10:06");
    const lignes = err.mock.calls.map((c) => c.join(" "));
    expect(lignes.some((l) => l.includes("mise en file en échec") && l.includes("E1"))).toBe(true);
    expect(lignes.some((l) => l.includes("Redis absent"))).toBe(true);
    expect(lignes.join("\n")).not.toContain("exemple.test");
    err.mockRestore();
  });
});
