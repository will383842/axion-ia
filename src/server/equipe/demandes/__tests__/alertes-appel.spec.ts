/**
 * @vitest-environment node
 *
 * Alertes internes du régime appel : Redis RÉEL (serveur local, `REDIS_URL_TEST`, défaut redis://127.0.0.1:6390),
 * base simulée en mémoire (les requêtes sont rejouées par un mini-évaluateur de `where`). Sans serveur Redis, la suite
 * est sautée plutôt que fausse.
 */
import IORedis from "ioredis";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn(), captureException: vi.fn() }));

const h = vi.hoisted(() => ({
  coupe: false,
  client: null as unknown,
  telegramOk: true,
  telegramLatenceMs: 0,
  cible: true as boolean,
}));
const URL_REDIS = process.env.REDIS_URL_TEST ?? "redis://127.0.0.1:6390";

vi.mock("@/lib/redis", async () => {
  const { default: Redis } = await import("ioredis");
  const c = new Redis(process.env.REDIS_URL_TEST ?? "redis://127.0.0.1:6390", {
    maxRetriesPerRequest: 1,
    lazyConnect: true,
  });
  c.on("error", () => undefined);
  h.client = c;
  // Redis « coupé » : toute commande échoue, comme une connexion perdue.
  const redis = new Proxy(c, {
    get(t, p, r) {
      const v = Reflect.get(t, p, r);
      if (typeof v !== "function") return v;
      return (...a: unknown[]) => {
        if (h.coupe) throw new Error("redis coupé");
        return (v as (...x: unknown[]) => unknown).apply(t, a);
      };
    },
  });
  return { redis };
});

const envoyes: string[] = [];
vi.mock("@/server/notifications/channels/telegram", () => ({
  sendTelegramRaw: async (a: { text: string }) => {
    if (h.telegramLatenceMs) await new Promise((r) => setTimeout(r, h.telegramLatenceMs));
    if (!h.telegramOk) return false;
    envoyes.push(a.text);
    return true;
  },
}));
vi.mock("@/server/notifications/routing", () => ({
  resolveTelegramTarget: () => (h.cible ? { chatId: "1", botToken: "t" } : null),
}));

import {
  ACTION_ALERTE_ECHEC,
  cleAlerteAppel,
  DEPENDANCES_ALERTES_APPEL,
  jobIdRepliAlerteAppel,
  MAX_ALERTES_PAR_PASSAGE,
  MAX_TENTATIVES_PAR_PASSAGE,
  passerAlertesAppel,
  type DependancesAlertesAppel,
} from "../alertes-appel";
import { TTL_EN_COURS_SEC, reserverEnvoi } from "@/server/notifications/dedup";

// Mardi 15/12/2026, 10 h à Paris. Deux heures ouvrées plus tard : 12 h Paris = 11 h UTC.
const T0 = new Date("2026-12-15T09:00:00.000Z");
const min = (n: number) => new Date(T0.getTime() + n * 60_000);

type Ligne = Record<string, unknown> & { id: string };
const base = (id: string, extra: Record<string, unknown> = {}): Ligne => ({
  id,
  memberId: `m-${id}`,
  submissionId: `s-${id}`,
  regime: "appel_v4",
  issue: "en_cours",
  rappelAxionAt: null,
  calendlyEventId: null,
  rappelPersonneAt: null,
  appelContactId: null,
  repriseAt: null,
  repriseMotif: null,
  promesseClientAt: null,
  appelEtat: null,
  appelJusquAt: null,
  ...extra,
});
const echue = (id: string, extra: Record<string, unknown> = {}) =>
  base(id, { repriseAt: T0, repriseMotif: "appel_echu", appelEtat: "echue", ...extra });

// Mini-évaluateur de `where` Prisma : égalité, null, not, in, gte, lte, AND, path JSON.
function correspond(row: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([k, cond]) => {
    if (k === "AND") return (cond as Record<string, unknown>[]).every((w) => correspond(row, w));
    if (k === "OR") return (cond as Record<string, unknown>[]).some((w) => correspond(row, w));
    const v = row[k];
    if (cond instanceof Date) return v instanceof Date && v.getTime() === cond.getTime();
    if (cond === null || typeof cond !== "object") return v === cond;
    const c = cond as Record<string, unknown>;
    if ("path" in c) {
      const d = (v ?? {}) as Record<string, unknown>;
      return d[(c.path as string[])[0]!] === c.equals;
    }
    const t = (x: unknown) => (x instanceof Date ? x.getTime() : x);
    if ("in" in c && !(c.in as unknown[]).includes(v)) return false;
    if ("notIn" in c && (c.notIn as unknown[]).includes(v)) return false;
    if ("not" in c && (c.not === null ? v === null || v === undefined : v === c.not)) return false;
    if ("gte" in c && !(v != null && (t(v) as number) >= (t(c.gte) as number))) return false;
    if ("lte" in c && !(v != null && (t(v) as number) <= (t(c.lte) as number))) return false;
    return true;
  });
}

const bd = {
  demandes: [] as Ligne[],
  evenements: [] as Array<Record<string, unknown>>,
  emailLog: [] as Array<{ id: string; jobId: string }>,
  soumissions: new Map<
    string,
    { contactName: string; contactEmail: string; deletedAt: Date | null }
  >(),
};
const emails: Array<{ jobId?: string | undefined; template: string }> = [];

function db() {
  return {
    teamMemberDemande: {
      findMany: async (a: { where: Record<string, unknown>; take?: number }) =>
        bd.demandes.filter((r) => correspond(r, a.where)).slice(0, a.take ?? 1000),
    },
    teamMemberEvent: {
      findFirst: async (a: { where: Record<string, unknown> }) => {
        const e = bd.evenements.find((r) => correspond(r, a.where));
        return e ? { id: "e" } : null;
      },
      findMany: async (a: { where: Record<string, unknown> }) => {
        // `createdAt` n'est pas simulé : seules l'action compte.
        const { createdAt: _c, ...where } = a.where;
        return bd.evenements
          .filter((r) => correspond(r, where))
          .map((r) => ({ details: r.details }));
      },
      count: async (a: { where: Record<string, unknown> }) =>
        bd.evenements.filter((r) => correspond(r, a.where)).length,
      create: async (a: { data: Record<string, unknown> }) => {
        bd.evenements.push(a.data);
        return a.data;
      },
    },
    emailLog: {
      findFirst: async (a: { where: { jobId: string } }) =>
        bd.emailLog.find((l) => l.jobId === a.where.jobId) ?? null,
    },
    submission: {
      findMany: async (a: { where: { id: { in: string[] }; deletedAt?: null } }) =>
        a.where.id.in
          .filter((id) => {
            const s = bd.soumissions.get(id);
            return Boolean(s) && (a.where.deletedAt === undefined || s!.deletedAt === null);
          })
          .map((id) => ({ id, ...bd.soumissions.get(id)! })),
    },
  } as never;
}

function dep(over: Partial<DependancesAlertesAppel> = {}): DependancesAlertesAppel {
  return {
    ...DEPENDANCES_ALERTES_APPEL,
    enfiler: (async (
      template: string,
      _to: string,
      _l: string,
      _p: unknown,
      o?: { jobId?: string },
    ) => {
      emails.push({ template, jobId: o?.jobId });
      // Comme la vraie mise en file : la trace EmailLog existe dès l'enfilage.
      if (o?.jobId) bd.emailLog.push({ id: `l${emails.length}`, jobId: o.jobId });
      return { enqueued: true };
    }) as never,
    delaiTelegramMs: 10_000,
    ...over,
  };
}

function ligne(id: string, extra: Record<string, unknown> = {}) {
  bd.demandes.push(echue(id, extra));
  bd.soumissions.set(`s-${id}`, {
    contactName: "Alex Martin",
    contactEmail: "alex@societe-exemple.fr",
    deletedAt: null,
  });
}

let redisUp = false;
beforeAll(async () => {
  try {
    const c = new IORedis(URL_REDIS, { maxRetriesPerRequest: 0, lazyConnect: true });
    c.on("error", () => undefined);
    await c.connect();
    await c.ping();
    c.disconnect();
    redisUp = true;
  } catch {
    redisUp = false;
  }
});
afterAll(() => {
  (h.client as IORedis | null)?.disconnect();
});

beforeEach(async () => {
  h.coupe = false;
  h.telegramOk = true;
  h.telegramLatenceMs = 0;
  h.cible = true;
  bd.demandes = [];
  bd.evenements = [];
  bd.emailLog = [];
  bd.soumissions.clear();
  envoyes.length = 0;
  emails.length = 0;
  if (redisUp) await (h.client as IORedis).flushdb();
});

describe("alertes internes du régime appel", () => {
  const it2 = (nom: string, f: () => Promise<void>) =>
    it(nom, async (ctx) => {
      if (!redisUp) return ctx.skip();
      await f();
    });

  it2("U1 part une fois à la reprise, sans donnée personnelle", async () => {
    ligne("a1");
    const r = await passerAlertesAppel(min(1), db(), dep());
    expect(r.envoyees).toBe(1);
    expect(envoyes).toHaveLength(1);
    expect(envoyes[0]).toContain("Appel échu");
    expect(envoyes[0]).not.toMatch(/Alex|Martin|societe-exemple/);
    await passerAlertesAppel(min(6), db(), dep());
    expect(envoyes).toHaveLength(1);
  });

  it2("deux passages simultanés = une alerte par clé", async () => {
    // Reprise il y a plus de 2 h ouvrées, heure annoncée passée : U1, U2 et U3 sont dues.
    ligne("b1", { promesseClientAt: min(30) });
    await Promise.all([
      passerAlertesAppel(min(180), db(), dep()),
      passerAlertesAppel(min(180), db(), dep()),
    ]);
    expect(envoyes).toHaveLength(3);
    const redis = h.client as IORedis;
    for (const e of ["u1", "u2", "u3"] as const) {
      expect(await redis.get(`notif:envoi:envoye:alerte-urgente:${cleAlerteAppel(e, "b1")}`)).toBe(
        "1",
      );
    }
  });

  it2(
    "arrêt entre la clé « en cours » et l'envoi : l'alerte repart après l'expiration",
    async () => {
      expect(TTL_EN_COURS_SEC).toBe(120);
      ligne("c1");
      // Un passage mort juste après la pose de la clé « en cours » (TTL réduit à 1 s pour le test).
      const r0 = await reserverEnvoi("alerte-urgente", cleAlerteAppel("u1", "c1"), 1);
      expect(r0.etat).toBe("reserve");
      await passerAlertesAppel(min(1), db(), dep());
      expect(envoyes).toHaveLength(0);
      await new Promise((r) => setTimeout(r, 1300));
      await passerAlertesAppel(min(6), db(), dep());
      expect(envoyes).toHaveLength(1);
    },
  );

  it2("entreprise réservée par un autre apporteur : aucune alerte u1, u2 ni u3", async () => {
    // Clôturée par la déclaration d'un autre : la demande reste « en cours » avec une heure promise passée.
    ligne("x1", {
      promesseClientAt: min(30),
      repriseMotif: "autre_declaration",
      appelEtat: "close_autre",
    });
    // Même motif sans l'état, et même état sans le motif : l'un ou l'autre suffit à l'écarter.
    ligne("x2", { promesseClientAt: min(30), repriseMotif: "autre_declaration" });
    ligne("x3", { promesseClientAt: min(30), appelEtat: "close_autre" });
    await passerAlertesAppel(min(180), db(), dep());
    expect(envoyes).toHaveLength(0);
  });

  it2(
    "demande attribuée par la console : aucune alerte invitant à rappeler le client",
    async () => {
      ligne("y1", { promesseClientAt: min(30), repriseMotif: "will", appelEtat: "attribuee" });
      ligne("y2", { promesseClientAt: min(30), repriseMotif: "will", appelEtat: "forcee" });
      await passerAlertesAppel(min(180), db(), dep());
      expect(envoyes).toHaveLength(0);
    },
  );

  it2("témoin : une demande échue ordinaire reçoit toujours ses alertes", async () => {
    ligne("z1", { promesseClientAt: min(30) });
    ligne("x1", { promesseClientAt: min(30), repriseMotif: "autre_declaration" });
    await passerAlertesAppel(min(180), db(), dep());
    expect(envoyes).toHaveLength(3);
  });

  it2("Redis coupé 30 minutes = une seule U1", async () => {
    ligne("d1");
    h.coupe = true;
    for (let i = 1; i <= 31; i += 5) await passerAlertesAppel(min(i), db(), dep());
    expect(envoyes.filter((t) => t.includes("Appel échu"))).toHaveLength(1);
  });

  it2("Redis coupé : une alerte due depuis longtemps n'est pas renvoyée", async () => {
    ligne("d2");
    h.coupe = true;
    await passerAlertesAppel(min(20), db(), dep());
    expect(envoyes).toHaveLength(0);
  });

  it2("3 échecs Telegram = un seul e-mail interne, même après 10 passages", async () => {
    ligne("e1");
    h.telegramOk = false;
    for (let i = 1; i <= 10; i++) await passerAlertesAppel(min(i * 5), db(), dep());
    expect(bd.evenements.filter((e) => e.action === ACTION_ALERTE_ECHEC)).toHaveLength(3);
    const replis = emails.filter((e) => e.jobId === jobIdRepliAlerteAppel("u1", "e1"));
    expect(replis).toHaveLength(1);
    expect(emails.filter((e) => e.jobId?.startsWith("appel-alerte-repli-u1-"))).toHaveLength(1);
  });

  it2("pas d'e-mail de repli avant le 3e échec", async () => {
    ligne("e2");
    h.telegramOk = false;
    await passerAlertesAppel(min(1), db(), dep());
    await passerAlertesAppel(min(6), db(), dep());
    expect(emails).toHaveLength(0);
  });

  it2("Telegram non configuré : l'e-mail de repli part tout de suite, une seule fois", async () => {
    ligne("e3");
    h.cible = false;
    await passerAlertesAppel(min(1), db(), dep());
    await passerAlertesAppel(min(6), db(), dep());
    expect(emails).toHaveLength(1);
    expect(emails[0]!.template).toBe("alerte-demande-client");
  });

  it2("un envoi Telegram qui dépasse le délai compte comme un échec", async () => {
    ligne("e4");
    h.telegramLatenceMs = 300;
    const r = await passerAlertesAppel(min(1), db(), dep({ delaiTelegramMs: 20 }));
    expect(r.echecs).toBe(1);
    expect(r.envoyees).toBe(0);
  });

  it2("rappelAxionAt posé entre U1 et U3 : pas de U3", async () => {
    ligne("f1");
    await passerAlertesAppel(min(1), db(), dep());
    expect(envoyes).toHaveLength(1);
    bd.demandes[0]!.rappelAxionAt = min(60);
    await passerAlertesAppel(min(200), db(), dep());
    expect(envoyes).toHaveLength(1);
  });

  it2("U3 part deux heures ouvrées après la reprise, pas avant", async () => {
    ligne("f2");
    await passerAlertesAppel(min(110), db(), dep());
    expect(envoyes.filter((t) => t.includes("Deux heures"))).toHaveLength(0);
    await passerAlertesAppel(min(121), db(), dep());
    expect(envoyes.filter((t) => t.includes("Deux heures"))).toHaveLength(1);
  });

  it2("U2 : l'heure annoncée est dépassée", async () => {
    ligne("g1", { promesseClientAt: min(30), repriseMotif: "echeance" });
    await passerAlertesAppel(min(40), db(), dep());
    expect(envoyes.some((t) => t.includes("heure annoncée"))).toBe(true);
    expect(envoyes.some((t) => t.includes("Appel échu"))).toBe(false);
  });

  it2("U4 : option dépassée de plus de 30 minutes sans reprise", async () => {
    bd.demandes.push(base("h1", { appelEtat: "option", appelJusquAt: T0 }));
    bd.soumissions.set("s-h1", {
      contactName: "Alex Martin",
      contactEmail: "a@societe-exemple.fr",
      deletedAt: null,
    });
    await passerAlertesAppel(min(29), db(), dep());
    expect(envoyes).toHaveLength(0);
    await passerAlertesAppel(min(31), db(), dep());
    expect(envoyes).toHaveLength(1);
    expect(envoyes[0]).toContain("Échéance en panne");
  });

  it2("lignes garde_v3 ou sans régime : rien", async () => {
    ligne("i1", { regime: "garde_v3" });
    ligne("i2", { regime: null });
    ligne("i3", { regime: "inconnu_v9" });
    await passerAlertesAppel(min(200), db(), dep());
    expect(envoyes).toHaveLength(0);
  });

  it2("issue close, rendez-vous pris, demande effacée ou soumission absente : rien", async () => {
    ligne("j1", { issue: "sans_suite" });
    ligne("j2", { calendlyEventId: "ev" });
    ligne("j3");
    bd.soumissions.get("s-j3")!.deletedAt = min(-5);
    ligne("j4");
    bd.soumissions.delete("s-j4");
    await passerAlertesAppel(min(200), db(), dep());
    expect(envoyes).toHaveLength(0);
  });

  it2("un client qui écrit « test » dans son nom est alerté comme les autres", async () => {
    ligne("j5");
    bd.soumissions.get("s-j5")!.contactName = "test test";
    bd.soumissions.get("s-j5")!.contactEmail = "test@test.fr";
    await passerAlertesAppel(min(1), db(), dep());
    expect(envoyes).toHaveLength(1);
    expect(envoyes[0]).toContain("Appel échu");
  });

  it2(
    "un échec dont le repli est déjà parti ne tient plus de place dans le plafond de 15",
    async () => {
      h.telegramOk = false;
      for (let i = 0; i < MAX_ALERTES_PAR_PASSAGE; i++) {
        const id = `p${String(i).padStart(2, "0")}`;
        ligne(id, { repriseAt: min(i) });
        for (let n = 0; n < 3; n++) {
          bd.evenements.push({
            action: ACTION_ALERTE_ECHEC,
            details: { demandeId: id, etape: "u1" },
          });
        }
        bd.emailLog.push({ id: `l-${id}`, jobId: jobIdRepliAlerteAppel("u1", id) });
      }
      // Une alerte plus récente, jamais tentée : elle doit être essayée malgré les 15 plus anciennes en panne.
      ligne("p99", { repriseAt: min(20) });
      await passerAlertesAppel(min(30), db(), dep());
      const echecsNouvelle = bd.evenements.filter(
        (e) =>
          e.action === ACTION_ALERTE_ECHEC &&
          (e.details as { demandeId: string }).demandeId === "p99",
      );
      expect(echecsNouvelle).toHaveLength(1);
    },
  );

  it2(
    "40 alertes en échec puis une nouvelle : la nouvelle est tentée, 30 tentatives au plus",
    async () => {
      h.telegramOk = false;
      let appels = 0;
      const compteur = dep({
        alerter: (async (a: Parameters<typeof DEPENDANCES_ALERTES_APPEL.alerter>[0]) => {
          appels += 1;
          return DEPENDANCES_ALERTES_APPEL.alerter(a);
        }) as never,
      });
      for (let i = 0; i < 40; i++) {
        const id = `r${String(i).padStart(2, "0")}`;
        ligne(id, { repriseAt: min(i % 20) });
        for (let n = 0; n < 3; n++) {
          bd.evenements.push({
            action: ACTION_ALERTE_ECHEC,
            details: { demandeId: id, etape: "u1" },
          });
        }
        // Repli déjà parti : ces alertes ne comptent pas dans les 15, seul le plafond de tentatives les borne.
        bd.emailLog.push({ id: `l-${id}`, jobId: jobIdRepliAlerteAppel("u1", id) });
      }
      // Plus récente que toutes les autres, jamais tentée.
      ligne("r99", { repriseAt: min(25) });
      await passerAlertesAppel(min(30), db(), compteur);
      const echecsNouvelle = bd.evenements.filter(
        (e) =>
          e.action === ACTION_ALERTE_ECHEC &&
          (e.details as { demandeId: string }).demandeId === "r99",
      );
      expect(echecsNouvelle).toHaveLength(1);
      expect(appels).toBeLessThanOrEqual(MAX_TENTATIVES_PAR_PASSAGE);
      expect(appels).toBe(MAX_TENTATIVES_PAR_PASSAGE);
    },
  );

  it2("la recherche « entreprise déjà suivie » n'a lieu qu'après la réservation", async () => {
    ligne("q1");
    const base0 = db() as unknown as {
      teamMemberEvent: { findFirst: (a: unknown) => Promise<unknown> };
    };
    let recherches = 0;
    const original = base0.teamMemberEvent.findFirst;
    base0.teamMemberEvent.findFirst = async (a) => {
      recherches += 1;
      return original(a);
    };
    await passerAlertesAppel(min(1), base0 as never, dep());
    expect(recherches).toBe(1);
    // Alerte déjà partie : le second passage ne cherche plus rien.
    await passerAlertesAppel(min(6), base0 as never, dep());
    expect(recherches).toBe(1);
  });

  it2("U3 ne lit que appel_echu et appel_sans_offre", async () => {
    ligne("r1", { repriseMotif: "echeance" });
    ligne("r2", { repriseMotif: "email_non_remis" });
    ligne("r3", { repriseMotif: "sans_fenetre" });
    await passerAlertesAppel(min(200), db(), dep());
    expect(envoyes.filter((t) => t.includes("Deux heures"))).toHaveLength(0);
    ligne("r4", { repriseMotif: "appel_sans_offre" });
    await passerAlertesAppel(min(201), db(), dep());
    expect(envoyes.filter((t) => t.includes("Deux heures"))).toHaveLength(1);
  });

  it2("« entreprise déjà suivie » quand la prise en charge a été refusée", async () => {
    ligne("k1");
    bd.evenements.push({ action: "demande.prise_en_charge_refusee", details: { demandeId: "k1" } });
    await passerAlertesAppel(min(1), db(), dep());
    expect(envoyes[0]).toContain("Entreprise déjà suivie");
  });

  it2("15 alertes au plus par passage, les plus anciennes d'abord", async () => {
    for (let i = 0; i < 20; i++) ligne(`l${String(i).padStart(2, "0")}`, { repriseAt: min(i) });
    await passerAlertesAppel(min(30), db(), dep());
    expect(envoyes).toHaveLength(MAX_ALERTES_PAR_PASSAGE);
    await passerAlertesAppel(min(31), db(), dep());
    expect(envoyes).toHaveLength(20);
  });
});
