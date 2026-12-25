/**
 * @vitest-environment node
 *
 * Envoi du résumé du jour : Postgres RÉEL (`DATABASE_URL`, migrations appliquées) et Redis RÉEL (`REDIS_URL_TEST`,
 * défaut redis://127.0.0.1:6390). Seuls Telegram et la mise en file des e-mails sont simulés. Sans l'un des deux
 * serveurs, la suite est sautée plutôt que fausse.
 */
import IORedis from "ioredis";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", () => ({ captureMessage: vi.fn(), captureException: vi.fn() }));

const h = vi.hoisted(() => ({
  coupe: false,
  telegramOk: true,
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

const envoyes: Array<{ text: string; silent: boolean }> = [];
vi.mock("@/server/notifications/channels/telegram", () => ({
  sendTelegramRaw: async (a: { text: string; silent: boolean }) => {
    if (!h.telegramOk) return false;
    envoyes.push({ text: a.text, silent: a.silent });
    return true;
  },
}));
vi.mock("@/server/notifications/routing", () => ({
  resolveTelegramTarget: () => (h.cible ? { chatId: "1", botToken: "t" } : null),
}));

import { PrismaClient } from "../../../../../prisma/generated/client";
import { viderCacheInterrupteursEquipe } from "@/server/equipe/interrupteurs";
import {
  ACTION_RESUME_ECHEC,
  DEPENDANCES_RESUME,
  jobIdRepliResume,
  lireDonneesResume,
  oublierJourTraite,
  passerResumeDuJour,
  type DependancesResume,
} from "../resume-du-jour";
import { texteResumeDuJour } from "../resume-du-jour-texte";

const A_DATABASE = Boolean(process.env.DATABASE_URL) && !process.env.DATABASE_URL?.includes("stub");
const prisma = new PrismaClient();

async function redisJoignable(): Promise<boolean> {
  const c = new IORedis(URL_REDIS, { maxRetriesPerRequest: 1, lazyConnect: true });
  c.on("error", () => undefined);
  try {
    await c.connect();
    await c.ping();
    return true;
  } catch {
    return false;
  } finally {
    c.disconnect();
  }
}

let pret = false;
beforeAll(async () => {
  if (!A_DATABASE) return;
  try {
    await prisma.$queryRaw`SELECT 1`;
    pret = await redisJoignable();
  } catch {
    pret = false;
  }
});
afterAll(async () => {
  await prisma.$disconnect();
});

// ── Aides ───────────────────────────────────────────────────────────────────────────────────

/** Heure de Paris, décembre (UTC+1). */
const paris = (jourHeure: string) => new Date(`${jourHeure}:00+01:00`);
const MARDI_9H = paris("2026-12-15T09:00");

const emails: Array<{ jobId: string; lignes: string[] }> = [];
const jobsEnfiles = new Set<string>();

function dependances(): DependancesResume {
  return {
    ...DEPENDANCES_RESUME,
    delaiTelegramMs: 2000,
    enfiler: (async (
      _nom: string,
      _a: string,
      _l: string,
      charge: { lignes: string[] },
      opts: unknown,
    ) => {
      const jobId = (opts as { jobId: string }).jobId;
      emails.push({ jobId, lignes: charge.lignes });
      jobsEnfiles.add(jobId);
      return { enqueued: true };
    }) as unknown as DependancesResume["enfiler"],
  };
}

/** Le client réel, sauf le journal des e-mails : il se souvient des jobId enfilés par le simulacre. */
function bd() {
  return {
    $queryRaw: prisma.$queryRaw.bind(prisma),
    teamMemberDemande: prisma.teamMemberDemande,
    teamMemberEvent: prisma.teamMemberEvent,
    siteSetting: prisma.siteSetting,
    emailLog: {
      findFirst: async (a: { where: { jobId: string } }) =>
        jobsEnfiles.has(a.where.jobId) ? { id: "vu" } : null,
    },
  } as unknown as Parameters<typeof passerResumeDuJour>[1];
}

const interdit = new Proxy(
  {},
  {
    get() {
      throw new Error("aucune lecture ni écriture attendue");
    },
  },
) as unknown as Parameters<typeof passerResumeDuJour>[1];

async function allumer(): Promise<void> {
  await prisma.siteSetting.upsert({
    where: { key: "equipe.garde_demandes" },
    create: {
      key: "equipe.garde_demandes",
      value: { actif: true, depuis: "2026-12-01T00:00:00.000Z" },
    },
    update: { value: { actif: true, depuis: "2026-12-01T00:00:00.000Z" } },
  });
  viderCacheInterrupteursEquipe();
}

let compteur = 0;
let membreId = "";

interface Ligne {
  entreprise?: string;
  creeAt: Date;
  regime?: string | null;
  issue?: string;
  repriseAt?: Date | null;
  appelEtat?: string | null;
  appelJusquAt?: Date | null;
  effacee?: boolean;
  nom?: string;
  contact?: { auteur: string; declareAt: Date; remplace?: boolean };
}

async function poser(l: Ligne): Promise<string> {
  compteur += 1;
  const sub = await prisma.submission.create({
    data: {
      type: "contact",
      companyName: l.entreprise ?? `Entreprise ${compteur}`,
      contactName: l.nom ?? "Marie Dupontcanari",
      contactEmail: `canari${compteur}@exemple.fr`,
      contactPhone: "+33 6 39 98 12 34",
      details: { message: "TEXTE-SAISI-CANARI" },
      ...(l.effacee ? { deletedAt: new Date("2026-12-14T08:00:00Z") } : {}),
    },
  });
  const d = await prisma.teamMemberDemande.create({
    data: {
      submissionId: sub.id,
      memberId: membreId,
      informe: "avec_coordonnees",
      regime: l.regime === undefined ? "appel_v4" : l.regime,
      issue: l.issue ?? "en_cours",
      creeAt: l.creeAt,
      repriseAt: l.repriseAt ?? null,
      appelEtat: l.appelEtat ?? null,
      appelJusquAt: l.appelJusquAt ?? null,
    },
  });
  if (l.contact) {
    const c = await prisma.teamMemberDemandeAppel.create({
      data: {
        demandeId: d.id,
        auteur: l.contact.auteur,
        nature: "contact",
        faitAt: l.contact.declareAt,
        declareAt: l.contact.declareAt,
        moyen: "telephone",
        controle: "ok",
        note: "NOTE-CANARI",
      },
    });
    if (l.contact.remplace) {
      await prisma.teamMemberDemandeAppel.create({
        data: {
          demandeId: d.id,
          auteur: l.contact.auteur,
          nature: "contact",
          faitAt: l.contact.declareAt,
          declareAt: l.contact.declareAt,
          moyen: "telephone",
          controle: "ok",
          remplaceId: c.id,
        },
      });
    }
  }
  return d.id;
}

beforeEach(async (ctx) => {
  if (!pret) return ctx.skip();
  h.coupe = false;
  h.telegramOk = true;
  h.cible = true;
  envoyes.length = 0;
  emails.length = 0;
  jobsEnfiles.clear();
  oublierJourTraite();
  viderCacheInterrupteursEquipe();
  // DELETE et non TRUNCATE : un TRUNCATE en cascade atteindrait des journaux en ajout seul.
  for (const t of [
    "team_member_demande_appels",
    "team_member_demandes",
    "submissions",
    "team_member_events",
    "team_members",
    "site_settings",
  ]) {
    await prisma.$executeRawUnsafe(`DELETE FROM ${t}`);
  }
  const r = new IORedis(URL_REDIS);
  await r.flushdb();
  r.disconnect();
  const m = await prisma.teamMember.create({
    data: { slug: "anne", category: "commercial", firstName: "Anne", jobTitle: "Commerciale" },
  });
  membreId = m.id;
});

const evenementsEchec = () =>
  prisma.teamMemberEvent.count({ where: { action: ACTION_RESUME_ECHEC } });

// ── 1. La fenêtre ───────────────────────────────────────────────────────────────────────────

describe("résumé du jour : fenêtre (aucune lecture hors fenêtre)", () => {
  it.each([
    ["8 h 59", "2026-12-15T08:59"],
    ["12 h 00", "2026-12-15T12:00"],
    ["12 h 01", "2026-12-15T12:01"],
    ["samedi 10 h", "2026-12-19T10:00"],
    ["dimanche 10 h", "2026-12-20T10:00"],
    ["férié (25/12) 10 h", "2026-12-25T10:00"],
  ])("%s : sauté, sans toucher à la base", async (_n, quand) => {
    const r = await passerResumeDuJour(paris(quand), interdit, dependances());
    expect(r.statut).toBe("hors_fenetre");
    expect(envoyes).toHaveLength(0);
  });

  it.each([
    ["9 h 00", "2026-12-15T09:00"],
    ["11 h 59", "2026-12-15T11:59"],
  ])("%s : envoyé", async (_n, quand) => {
    await allumer();
    const r = await passerResumeDuJour(paris(quand), bd(), dependances());
    expect(r.statut).toBe("envoye");
    expect(envoyes).toHaveLength(1);
  });

  it("après 12 h, rien n'est rattrapé : le résumé du jour n'est pas parti et ne partira plus", async () => {
    await allumer();
    expect((await passerResumeDuJour(paris("2026-12-15T12:00"), bd(), dependances())).statut).toBe(
      "hors_fenetre",
    );
    expect((await passerResumeDuJour(paris("2026-12-15T15:30"), bd(), dependances())).statut).toBe(
      "hors_fenetre",
    );
    expect(envoyes).toHaveLength(0);
  });

  it("changement d'heure d'automne : 9 h à Paris, pas 9 h UTC", async () => {
    await allumer();
    // Lundi 26/10/2026, après le passage à l'heure d'hiver (UTC+1) : 8 h UTC = 9 h Paris.
    expect(
      (await passerResumeDuJour(new Date("2026-10-26T07:59:00Z"), interdit, dependances())).statut,
    ).toBe("hors_fenetre");
    expect(
      (await passerResumeDuJour(new Date("2026-10-26T08:00:00Z"), bd(), dependances())).statut,
    ).toBe("envoye");
  });

  it("changement d'heure de printemps : 9 h à Paris = 7 h UTC", async () => {
    await allumer();
    // Lundi 30/03/2026, après le passage à l'heure d'été (UTC+2).
    expect(
      (await passerResumeDuJour(new Date("2026-03-30T06:59:00Z"), interdit, dependances())).statut,
    ).toBe("hors_fenetre");
    expect(
      (await passerResumeDuJour(new Date("2026-03-30T07:00:00Z"), bd(), dependances())).statut,
    ).toBe("envoye");
  });

  it("le lundi de Pentecôte est travaillé : il part", async () => {
    await allumer();
    const r = await passerResumeDuJour(new Date("2026-05-25T07:30:00Z"), bd(), dependances());
    expect(r.statut).toBe("envoye");
  });
});

// ── 2. Une seule fois ───────────────────────────────────────────────────────────────────────

describe("résumé du jour : une seule fois par jour", () => {
  it("trois passages = un envoi (puis la mémoire du processus perdue : la clé Redis tient)", async () => {
    await allumer();
    const a = await passerResumeDuJour(paris("2026-12-15T09:00"), bd(), dependances());
    const b = await passerResumeDuJour(paris("2026-12-15T09:05"), bd(), dependances());
    oublierJourTraite();
    const c = await passerResumeDuJour(paris("2026-12-15T09:10"), bd(), dependances());
    expect([a.statut, b.statut, c.statut]).toEqual(["envoye", "deja_envoye", "deja_envoye"]);
    expect(envoyes).toHaveLength(1);
  });

  it("le lendemain, un autre jour de Paris : un nouvel envoi", async () => {
    await allumer();
    await passerResumeDuJour(paris("2026-12-15T09:00"), bd(), dependances());
    const r = await passerResumeDuJour(paris("2026-12-16T09:00"), bd(), dependances());
    expect(r.statut).toBe("envoye");
    expect(envoyes).toHaveLength(2);
  });

  it("deux passages simultanés : un seul envoi", async () => {
    await allumer();
    const [x, y] = await Promise.all([
      passerResumeDuJour(MARDI_9H, bd(), dependances()),
      passerResumeDuJour(MARDI_9H, bd(), dependances()),
    ]);
    expect(envoyes).toHaveLength(1);
    expect([x.statut, y.statut]).toContain("envoye");
    expect([x.statut, y.statut].filter((v) => v === "envoye")).toHaveLength(1);
  });

  it("le message part SANS son", async () => {
    await allumer();
    await passerResumeDuJour(MARDI_9H, bd(), dependances());
    expect(envoyes[0]?.silent).toBe(true);
  });
});

// ── 3. Échecs ───────────────────────────────────────────────────────────────────────────────

describe("résumé du jour : échecs d'envoi", () => {
  it("échec puis reprise : la clé est libérée, le passage suivant envoie, aucun e-mail", async () => {
    await allumer();
    h.telegramOk = false;
    const a = await passerResumeDuJour(paris("2026-12-15T09:00"), bd(), dependances());
    expect(a.statut).toBe("echec");
    expect(await evenementsEchec()).toBe(1);
    h.telegramOk = true;
    const b = await passerResumeDuJour(paris("2026-12-15T09:05"), bd(), dependances());
    expect(b.statut).toBe("envoye");
    expect(envoyes).toHaveLength(1);
    expect(emails).toHaveLength(0);
  });

  it("trois échecs = un seul e-mail interne, avec le même texte, quel que soit le nombre de passages", async () => {
    await allumer();
    await poser({ creeAt: paris("2026-12-14T10:00"), repriseAt: paris("2026-12-14T11:00") });
    h.telegramOk = false;
    const statuts: string[] = [];
    for (const m of ["09:00", "09:05", "09:10", "09:15", "09:20", "09:25"]) {
      statuts.push(
        (await passerResumeDuJour(paris(`2026-12-15T${m}`), bd(), dependances())).statut,
      );
    }
    // Après le repli, la journée est traitée : plus d'essai, plus de lecture.
    expect(statuts).toEqual([
      "echec",
      "echec",
      "repli",
      "deja_envoye",
      "deja_envoye",
      "deja_envoye",
    ]);
    expect(emails).toHaveLength(1);
    expect(emails[0]?.jobId).toBe(jobIdRepliResume("2026-12-15"));
    expect(await evenementsEchec()).toBe(3);
    // Le même texte que celui qui serait parti sur Telegram (mémoire du processus perdue : un redémarrage).
    oublierJourTraite();
    h.telegramOk = true;
    await passerResumeDuJour(paris("2026-12-15T09:30"), bd(), dependances());
    expect(emails[0]?.lignes.join("\n")).toBe(envoyes[0]?.text);
  });

  it("Telegram non configuré : l'e-mail part tout de suite, une seule fois", async () => {
    await allumer();
    h.cible = false;
    const a = await passerResumeDuJour(paris("2026-12-15T09:00"), bd(), dependances());
    const b = await passerResumeDuJour(paris("2026-12-15T09:05"), bd(), dependances());
    expect([a.statut, b.statut]).toEqual(["repli", "deja_envoye"]);
    expect(emails).toHaveLength(1);
    expect(envoyes).toHaveLength(0);
  });

  it("après le repli par e-mail, la journée est traitée : aucune lecture, aucun essai, aucune alerte", async () => {
    await allumer();
    h.cible = false;
    const a = await passerResumeDuJour(paris("2026-12-15T09:00"), bd(), dependances());
    expect(a.statut).toBe("repli");
    const echecsAvant = await evenementsEchec();
    // `interdit` lève à toute lecture ou écriture ; l'alerteur espion ne doit pas être appelé.
    const alerter = vi.fn();
    const b = await passerResumeDuJour(paris("2026-12-15T09:05"), interdit, {
      ...dependances(),
      alerter: alerter as unknown as DependancesResume["alerter"],
    });
    expect(b.statut).toBe("deja_envoye");
    expect(alerter).not.toHaveBeenCalled();
    expect(await evenementsEchec()).toBe(echecsAvant);
    expect(emails).toHaveLength(1);
  });

  it("délai dépassé : résultat inconnu, pas de second canal, journée traitée, journal sans donnée", async () => {
    await allumer();
    await poser({ creeAt: paris("2026-12-14T10:00"), repriseAt: paris("2026-12-14T11:00") });
    const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const lent = vi.fn(() => new Promise<never>(() => undefined));
    const dep = {
      ...dependances(),
      delaiTelegramMs: 20,
      alerter: lent as unknown as DependancesResume["alerter"],
    };
    const a = await passerResumeDuJour(paris("2026-12-15T09:00"), bd(), dep);
    expect(a.statut).toBe("inconnu");
    expect(emails).toHaveLength(0);
    expect(await evenementsEchec()).toBe(0);
    const lignes = journal.mock.calls.map((c) => String(c[0])).join("\n");
    expect(lignes).toContain("envoi-inconnu");
    expect(lignes).not.toMatch(/Entreprise|Marie|canari|@/i);
    journal.mockRestore();
    // Journée traitée : le passage suivant ne lit rien et n'alerte plus.
    const b = await passerResumeDuJour(paris("2026-12-15T09:05"), interdit, dep);
    expect(b.statut).toBe("deja_envoye");
    expect(lent).toHaveBeenCalledTimes(1);
  });

  it("un vrai refus du canal garde le repli par e-mail", async () => {
    await allumer();
    const dep = {
      ...dependances(),
      alerter: (async () => "echec") as unknown as DependancesResume["alerter"],
    };
    const statuts: string[] = [];
    for (const m of ["09:00", "09:05", "09:10"]) {
      statuts.push((await passerResumeDuJour(paris(`2026-12-15T${m}`), bd(), dep)).statut);
    }
    expect(statuts).toEqual(["echec", "echec", "repli"]);
    expect(emails).toHaveLength(1);
  });
});

// ── 4. Redis indisponible ───────────────────────────────────────────────────────────────────

describe("résumé du jour : Redis indisponible (même choix que les alertes d'appel)", () => {
  it("seul le premier passage de la fenêtre envoie", async () => {
    await allumer();
    h.coupe = true;
    expect((await passerResumeDuJour(paris("2026-12-15T09:02"), bd(), dependances())).statut).toBe(
      "envoye",
    );
    oublierJourTraite();
    expect((await passerResumeDuJour(paris("2026-12-15T09:05"), bd(), dependances())).statut).toBe(
      "sans_garde",
    );
    expect((await passerResumeDuJour(paris("2026-12-15T10:00"), bd(), dependances())).statut).toBe(
      "sans_garde",
    );
    expect(envoyes).toHaveLength(1);
  });

  it("si le premier passage a été manqué, rien ne part (jamais un message toutes les 5 minutes)", async () => {
    await allumer();
    h.coupe = true;
    for (const m of ["09:05", "09:10", "09:15", "09:20"]) {
      await passerResumeDuJour(paris(`2026-12-15T${m}`), bd(), dependances());
    }
    expect(envoyes).toHaveLength(0);
  });
});

// ── 5. Interrupteur ─────────────────────────────────────────────────────────────────────────

describe("résumé du jour : interrupteur éteint", () => {
  it("éteint et aucune ligne appel_v4 ouverte : rien du tout, aucune écriture", async () => {
    await poser({ creeAt: paris("2026-12-14T10:00"), regime: "garde_v3" });
    await poser({ creeAt: paris("2026-12-14T10:00"), issue: "devis" });
    const avant = await prisma.teamMemberEvent.count();
    const r = await passerResumeDuJour(MARDI_9H, bd(), dependances());
    expect(r.statut).toBe("eteint");
    expect(envoyes).toHaveLength(0);
    expect(emails).toHaveLength(0);
    expect(await prisma.teamMemberEvent.count()).toBe(avant);
    const r2 = await new IORedis(URL_REDIS).keys("*");
    expect(r2).toEqual([]);
  });

  it("éteint, même avec une ligne appel_v4 ouverte : sortie immédiate, aucune lecture métier, rien n'est écrit", async () => {
    await poser({ creeAt: paris("2026-12-14T10:00"), repriseAt: paris("2026-12-14T11:00") });
    const lectures = vi.fn();
    const base = {
      ...bd(),
      $queryRaw: lectures,
      teamMemberDemande: new Proxy({}, { get: lectures }),
      teamMemberEvent: new Proxy({}, { get: lectures }),
      emailLog: new Proxy({}, { get: lectures }),
    } as unknown as Parameters<typeof passerResumeDuJour>[1];
    const avant = await prisma.teamMemberEvent.count();
    const r = await passerResumeDuJour(MARDI_9H, base, dependances());
    expect(r.statut).toBe("eteint");
    expect(lectures).not.toHaveBeenCalled();
    expect(envoyes).toHaveLength(0);
    expect(emails).toHaveLength(0);
    expect(await prisma.teamMemberEvent.count()).toBe(avant);
    expect(await new IORedis(URL_REDIS).keys("*")).toEqual([]);
  });

  it("allumé et rien à signaler : la phrase prévue", async () => {
    await allumer();
    await passerResumeDuJour(MARDI_9H, bd(), dependances());
    expect(envoyes[0]?.text).toMatch(/^☀️ Demandes du .* : rien à appeler\./);
  });
});

// ── 6. Pannes de lecture ────────────────────────────────────────────────────────────────────

describe("résumé du jour : une lecture impossible n'arrête rien", () => {
  it("colonne absente : sortie silencieuse avec le code « erreur », rien n'est compté comme échec d'envoi", async () => {
    await allumer();
    const casse = {
      ...bd(),
      $queryRaw: async () => {
        throw Object.assign(new Error("column does not exist"), { code: "P2010" });
      },
    } as unknown as Parameters<typeof passerResumeDuJour>[1];
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await passerResumeDuJour(MARDI_9H, casse, dependances());
    spy.mockRestore();
    expect(r.statut).toBe("erreur");
    expect(envoyes).toHaveLength(0);
    expect(await evenementsEchec()).toBe(0);
    // La clé n'est pas posée : le passage suivant, base rétablie, envoie.
    expect((await passerResumeDuJour(paris("2026-12-15T09:05"), bd(), dependances())).statut).toBe(
      "envoye",
    );
  });
});

// ── 7. Comptages exacts sur Postgres ────────────────────────────────────────────────────────

describe("résumé du jour : comptages exacts (Postgres réel)", () => {
  async function scenario() {
    const debut = new Date("2026-12-13T23:00:00Z"); // lundi 14/12 00:00 Paris
    const fin = new Date("2026-12-14T23:00:00Z"); // mardi 15/12 00:00 Paris
    // A : reçue lundi, passée à Axion-IA.com lundi, jamais appelée.
    await poser({
      entreprise: "Alpha",
      creeAt: paris("2026-12-14T10:00"),
      repriseAt: paris("2026-12-14T14:00"),
    });
    // B : reçue lundi, essai en cours chez la collaboratrice, fin mercredi.
    await poser({
      entreprise: "Bravo",
      creeAt: paris("2026-12-14T11:00"),
      appelEtat: "essai",
      appelJusquAt: paris("2026-12-16T18:00"),
    });
    // C : ancienne, option chez la collaboratrice jusqu'à mardi 12 h, appelée lundi.
    await poser({
      entreprise: "Charlie",
      creeAt: paris("2026-12-10T10:00"),
      appelEtat: "option",
      appelJusquAt: paris("2026-12-15T12:00"),
      contact: { auteur: "apporteur", declareAt: paris("2026-12-14T15:00") },
    });
    // Exclues : doublon, effacée, test, autre régime, issue close.
    await poser({ entreprise: "Doublon", creeAt: paris("2026-12-14T10:00"), issue: "doublon" });
    await poser({ entreprise: "Effacee", creeAt: paris("2026-12-14T10:00"), effacee: true });
    await poser({ entreprise: "Essai", creeAt: paris("2026-12-14T10:00"), nom: "Test Dupont" });
    await poser({ entreprise: "Garde", creeAt: paris("2026-12-14T10:00"), regime: "garde_v3" });
    await poser({ entreprise: "Close", creeAt: paris("2026-12-14T10:00"), issue: "devis" });
    // H : reçue samedi (avant la période), reprise samedi, jamais appelée.
    await poser({
      entreprise: "Hotel",
      creeAt: paris("2026-12-12T09:00"),
      repriseAt: paris("2026-12-12T10:00"),
    });
    // Bornes : K à minuit pile (dedans), J à minuit suivant (dehors).
    await poser({ entreprise: "Kilo", creeAt: debut });
    await poser({ entreprise: "Juliet", creeAt: fin });
  }

  it("lundi à mardi 9 h : chaque total est exact", async () => {
    await scenario();
    const d = await lireDonneesResume(MARDI_9H, bd());
    expect({
      aAppeler: d.aAppeler,
      chez: d.chezCollaborateur,
      recues: d.recues,
      appelees: d.appeleesParCollaborateur,
      essais: d.essaisEnCours,
      passees: d.passeesAAxion,
      nonAppelees: d.nonAppeleesTotal,
    }).toEqual({
      aAppeler: 2,
      chez: 2,
      // A, B, K et « Close » : une demande close le jour même reste une demande reçue.
      recues: 4,
      appelees: 1,
      essais: 1,
      passees: 1,
      nonAppelees: 4,
    });
    expect(d.finLaPlusProche?.toISOString()).toBe(paris("2026-12-15T12:00").toISOString());
    expect(d.nonAppelees.map((n) => n.entreprise)).toEqual(["Hotel", "Kilo", "Alpha", "Bravo"]);
    expect(d.nonAppelees.every((n) => n.collaborateur === "Anne")).toBe(true);
  });

  it("une déclaration remplacée n'est plus comptée : la demande redevient « pas appelée »", async () => {
    await poser({
      entreprise: "Remplacee",
      creeAt: paris("2026-12-10T10:00"),
      contact: { auteur: "apporteur", declareAt: paris("2026-12-14T15:00"), remplace: true },
    });
    const d = await lireDonneesResume(MARDI_9H, bd());
    // La première est remplacée, mais la seconde (le remplacement) tient : une déclaration reste valable.
    expect(d.nonAppeleesTotal).toBe(0);
    expect(d.appeleesParCollaborateur).toBe(1);
  });

  it("au plus 5 noms, puis « et N autres »", async () => {
    for (let i = 0; i < 8; i += 1) {
      await poser({
        entreprise: `Societe ${i}`,
        creeAt: paris(`2026-12-1${i < 2 ? 1 : 2}T0${i}:00`),
        repriseAt: paris("2026-12-14T10:00"),
      });
    }
    const d = await lireDonneesResume(MARDI_9H, bd());
    expect(d.nonAppelees).toHaveLength(5);
    expect(d.nonAppeleesTotal).toBe(8);
    const texte = texteResumeDuJour(d, MARDI_9H);
    expect(texte).toContain("Toujours pas appelées");
    expect(texte).toContain("et 3 autres");
  });

  it("lundi : la période couvre vendredi, samedi et dimanche", async () => {
    const lundi = paris("2026-12-21T09:00");
    await poser({ entreprise: "Ven", creeAt: paris("2026-12-18T00:00") });
    await poser({ entreprise: "Sam", creeAt: paris("2026-12-19T12:00") });
    await poser({ entreprise: "Dim", creeAt: paris("2026-12-20T23:59") });
    await poser({ entreprise: "Jeu", creeAt: paris("2026-12-17T23:59") });
    await poser({ entreprise: "Lun", creeAt: paris("2026-12-21T00:00") });
    expect((await lireDonneesResume(lundi, bd())).recues).toBe(3);
  });

  it("après un jour férié (25/12) : la période remonte au dernier jour ouvré, le jeudi 24", async () => {
    const lundi = paris("2026-12-28T09:00");
    await poser({ entreprise: "Mercredi", creeAt: paris("2026-12-23T23:59") });
    await poser({ entreprise: "Jeudi", creeAt: paris("2026-12-24T00:00") });
    await poser({ entreprise: "Noel", creeAt: paris("2026-12-25T10:00") });
    await poser({ entreprise: "Samedi", creeAt: paris("2026-12-26T10:00") });
    expect((await lireDonneesResume(lundi, bd())).recues).toBe(3);
  });

  it("changement d'heure : le lundi 26/10 couvre vendredi minuit (été) à lundi minuit (hiver)", async () => {
    const lundi = new Date("2026-10-26T08:00:00Z");
    await poser({ entreprise: "Avant", creeAt: new Date("2026-10-22T21:59:00Z") });
    await poser({ entreprise: "Debut", creeAt: new Date("2026-10-22T22:00:00Z") });
    await poser({ entreprise: "Dimanche", creeAt: new Date("2026-10-25T22:30:00Z") });
    await poser({ entreprise: "Lundi", creeAt: new Date("2026-10-25T23:00:00Z") });
    expect((await lireDonneesResume(lundi, bd())).recues).toBe(2);
  });
});

// ── 8. Confidentialité ──────────────────────────────────────────────────────────────────────

describe("résumé du jour : aucune donnée personnelle ni statistique par apporteur", () => {
  it("le message envoyé ne porte ni nom, ni e-mail, ni téléphone, ni note", async () => {
    await allumer();
    await poser({
      entreprise: "Alpha",
      creeAt: paris("2026-12-14T10:00"),
      repriseAt: paris("2026-12-14T11:00"),
      contact: { auteur: "apporteur", declareAt: paris("2026-12-14T15:00") },
    });
    await poser({ entreprise: "Bravo", creeAt: paris("2026-12-14T10:00") });
    await passerResumeDuJour(MARDI_9H, bd(), dependances());
    const texte = envoyes[0]?.text ?? "";
    expect(texte).toContain("Bravo");
    for (const interdit of ["Dupontcanari", "canari", "exemple.fr", "6 39 98 12 34", "CANARI"]) {
      expect(texte).not.toContain(interdit);
    }
  });

  it("deux collaboratrices, un même total : jamais de chiffre par personne", async () => {
    await allumer();
    const autre = await prisma.teamMember.create({
      data: { slug: "paul", category: "commercial", firstName: "Paul", jobTitle: "Commercial" },
    });
    await poser({ creeAt: paris("2026-12-14T10:00"), repriseAt: paris("2026-12-14T11:00") });
    const id = await poser({
      creeAt: paris("2026-12-14T10:00"),
      repriseAt: paris("2026-12-14T11:00"),
    });
    await prisma.teamMemberDemande.update({ where: { id }, data: { memberId: autre.id } });
    await passerResumeDuJour(MARDI_9H, bd(), dependances());
    const texte = envoyes[0]?.text ?? "";
    expect(texte).toContain("À appeler par Axion-IA.com : 2");
    expect(texte).not.toMatch(/Anne\s*:\s*\d|Paul\s*:\s*\d/);
  });
});
