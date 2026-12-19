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

import { passerRelancesDemandesPages, RELANCES_DEMANDE_PAGE } from "../relances";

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

const ordre = (x: Record<string, unknown>, y: Record<string, unknown>) =>
  (x["creeAt"] as Date).getTime() - (y["creeAt"] as Date).getTime() ||
  String(x["id"]).localeCompare(String(y["id"]));

function db() {
  return {
    teamMemberDemande: {
      findMany: async (a: {
        where: Cond;
        take?: number;
        skip?: number;
        cursor?: { id: string };
      }) => {
        const tous = h.demandes.filter((d) => correspond(d, a.where)).sort(ordre);
        let debut = 0;
        if (a.cursor) {
          // Comme Prisma : le curseur se place par ses valeurs, même si sa ligne a quitté le filtre.
          const ligne = h.demandes.find((d) => d["id"] === a.cursor!.id);
          if (ligne) {
            const i = tous.findIndex((d) => ordre(d, ligne) >= 0);
            debut = (i === -1 ? tous.length : i) + (a.skip ?? 0);
          }
        }
        return tous.slice(debut, a.take === undefined ? undefined : debut + a.take);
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
    const r = await passerRelancesDemandesPages(paris("2026-12-20T10:00"), db());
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
    await passerRelancesDemandesPages(paris("2027-01-30T10:00"), db());
    expect(h.enqueue).not.toHaveBeenCalled();
  });
  it("une demande reçue avant l'allumage n'est pas relancée", async () => {
    h.depuis = new Date("2026-12-10T00:00:00Z");
    await passerRelancesDemandesPages(paris("2026-12-20T10:00"), db());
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
      await passerRelancesDemandesPages(paris("2026-12-20T10:00"), db());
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
    const r = await passerRelancesDemandesPages(paris("2026-12-20T10:00"), db());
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
    await passerRelancesDemandesPages(paris("2026-12-20T10:00"), db());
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
    await passerRelancesDemandesPages(paris("2026-12-20T10:00"), db());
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
    const r = await passerRelancesDemandesPages(paris("2026-12-20T10:00"), db());
    expect(r).toEqual({ envoyees: 1, arretees: 1 });
    expect(h.enqueue).toHaveBeenCalledTimes(1);
    expect(h.enqueue.mock.calls[0]![4]).toMatchObject({ jobId: "demande-page-relance-j2-p0200" });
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
