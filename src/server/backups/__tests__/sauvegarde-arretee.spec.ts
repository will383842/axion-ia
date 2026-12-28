/**
 * Une sauvegarde qui ne tourne plus se voit et prévient une seule fois, puis au retour.
 * Une tâche jamais vue ou retirée exprès ne crie pas.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = {
  component: string;
  kind: string;
  status: string;
  startedAt: Date;
  remotePath: string | null;
  failReason: string | null;
};

const etat = vi.hoisted(() => ({
  lignes: [] as unknown[],
  reglages: new Map<string, unknown>(),
  notify: vi.fn(),
  ecritureEnPanne: false,
}));
const lignes = etat.lignes as Ligne[];

type OuNull = { OR: Array<Record<string, unknown>> };
function commencePar(ou: OuNull, champ: "remotePath" | "failReason"): string {
  const non = ou.OR.find((c) => "NOT" in c) as { NOT: Record<string, { startsWith: string }> };
  expect(ou.OR).toContainEqual({ [champ]: null });
  return non.NOT[champ]!.startsWith;
}

vi.mock("@/lib/prisma", () => ({
  prisma: {
    backupRun: {
      findFirst: vi.fn(
        async ({
          where,
        }: {
          where: { component: string; kind?: string; AND?: [OuNull, OuNull] };
        }) => {
          let l = lignes.filter((x) => x.component === where.component);
          if (where.kind) l = l.filter((x) => x.kind === where.kind);
          if (where.AND) {
            const chemin = commencePar(where.AND[0], "remotePath");
            const raison = commencePar(where.AND[1], "failReason");
            l = l.filter(
              (x) => !x.remotePath?.startsWith(chemin) && !x.failReason?.startsWith(raison),
            );
          }
          return [...l].sort((a, b) => +b.startedAt - +a.startedAt)[0] ?? null;
        },
      ),
    },
    restoreDrill: { findFirst: vi.fn(async () => null) },
    setting: {
      findUnique: vi.fn(async ({ where }: { where: { key: string } }) =>
        etat.reglages.has(where.key) ? { value: etat.reglages.get(where.key) } : null,
      ),
      upsert: vi.fn(
        async ({ where, update }: { where: { key: string }; update: { value: unknown } }) => {
          if (etat.ecritureEnPanne) throw new Error("base en panne");
          etat.reglages.set(where.key, JSON.parse(JSON.stringify(update.value)));
        },
      ),
    },
  },
}));
vi.mock("@/server/notifications", () => ({ notify: etat.notify }));

import { computeBanners, getBackupAlerts, getBackupOverview } from "../queries";
import { surveillerSauvegardes } from "../surveillance";
import { CADENCES, evaluerTache, TACHES_PLANIFIEES, type CadenceTache } from "../taches";

const H = 3_600_000;
const J = 24 * H;
const T0 = new Date("2026-12-28T03:00:00Z");
const apres = (ms: number) => new Date(T0.getTime() + ms);

function passage(component: string, kind: string, startedAt: Date, p: Partial<Ligne> = {}): void {
  lignes.push({
    component,
    kind,
    startedAt,
    status: "success",
    remotePath: `${component}/${kind}/x`,
    failReason: null,
    ...p,
  });
}
const messages = () =>
  etat.notify.mock.calls.map(
    ([m]) => m as { category: string; payload: { type: string; error?: string } },
  );

beforeEach(() => {
  lignes.length = 0;
  etat.reglages.clear();
  etat.ecritureEnPanne = false;
  etat.notify.mockReset();
  etat.notify.mockResolvedValue({ ok: true, channels: { telegram: "sent", sentry: "sent" } });
});

describe("le retard se calcule à la lecture, selon la cadence", () => {
  it.each([
    ["daily", 27 * H],
    ["weekly", 7 * J + 6 * H],
    ["monthly", 31 * J + 12 * H],
  ] as const)("%s : à l'heure jusqu'à la marge, à l'arrêt juste après", (cadence, limite) => {
    const dernier = { startedAt: T0, status: "success" as const };
    expect(evaluerTache("postgres", cadence, dernier, apres(limite)).situation).toBe("a_l_heure");
    const t = evaluerTache("postgres", cadence, dernier, apres(limite + 60_000));
    expect(t).toMatchObject({ situation: "arretee", retardMin: 1 });
  });

  it("jamais vue, suspendue exprès, ou datée d'après maintenant : pas à l'arrêt", () => {
    expect(evaluerTache("postgres", "daily", null, T0).situation).toBe("jamais_vue");
    const vieux = { startedAt: apres(-90 * J), status: "skipped" as const };
    expect(evaluerTache("postgres", "daily", vieux, T0).situation).toBe("suspendue");
    const futur = { startedAt: apres(H), status: "success" as const };
    expect(evaluerTache("postgres", "daily", futur, T0).situation).toBe("a_l_heure");
  });

  it("la liste des tâches est celle du crontab du serveur", () => {
    const cron = readFileSync(
      path.join(process.cwd(), "scripts/vps/crontab.snapshot.txt"),
      "utf8",
    ).split("\n");
    const SCRIPTS: Record<string, string[]> = {
      "run-r2-backup.sh": ["postgres"],
      "run-secrets-backup.sh": ["secrets"],
      "run-docuseal-backup.sh": ["docuseal"],
      "run-plausible-backup.sh": ["plausible_pg", "plausible_clickhouse"],
      "run-files-backup.sh": ["files_utilisateurs"],
      "run-documents-mirror.sh": ["files_documents"],
    };
    // Sans compte rendu en console : copie horaire (cf. backup-lib.sh), bilan, miroir hors serveur.
    const SANS_COMPTE_RENDU = [
      "run-pg-hourly-backup.sh",
      "run-backup-digest.sh",
      "run-storagebox-mirror.sh",
    ];
    const duCron = new Set<string>();
    for (const l of cron) {
      if (l.startsWith("#")) continue;
      const m = /\/opt\/axion-ia\/(run-[\w-]+\.sh)(?:\s+(daily|weekly|monthly))?/.exec(l);
      if (!m || SANS_COMPTE_RENDU.includes(m[1]!)) continue;
      expect(SCRIPTS, `${m[1]} : tâche inconnue de la console`).toHaveProperty([m[1]!]);
      for (const c of SCRIPTS[m[1]!]!) duCron.add(`${c}:${m[2] ?? "daily"}`);
    }
    const deLaListe = Object.entries(TACHES_PLANIFIEES).flatMap(([c, k]) =>
      k.map((x) => `${c}:${x}`),
    );
    expect(duCron.size).toBeGreaterThan(5);
    expect([...duCron].sort()).toEqual(deLaListe.sort());
  });
});

describe("la console montre l'arrêt", () => {
  const ligne = async (now: Date) =>
    (await getBackupOverview(now)).find((o) => o.component === "postgres")!;

  it("une dernière copie réussie il y a trois jours n'est plus verte", async () => {
    passage("postgres", "daily", T0);
    expect(await ligne(apres(2 * H))).toMatchObject({ tone: "success", arretee: false });
    const o = await ligne(apres(3 * J));
    expect(o).toMatchObject({ tone: "destructive", arretee: true });
    expect(computeBanners([o])).toMatchObject({
      missedBackup: true,
      details: [expect.stringMatching(/Quotidienne : à l'arrêt, 45 h de retard/)],
    });
  });

  it("la copie hebdomadaire ou horaire ne cache pas la quotidienne arrêtée", async () => {
    passage("postgres", "daily", T0);
    passage("postgres", "weekly", apres(3 * J));
    passage("postgres", "daily", apres(3 * J), { remotePath: "postgres/hourly/x" });
    passage("postgres", "daily", apres(3 * J), {
      status: "failed",
      remotePath: null,
      failReason: "copie horaire, pg_dump_hourly",
    });
    expect((await ligne(apres(3 * J))).arretee).toBe(true);
  });

  it("un passage en échec prouve que la tâche tourne : échec, pas arrêt", async () => {
    passage("postgres", "daily", T0, { status: "failed", remotePath: null, failReason: "export" });
    expect(await ligne(apres(H))).toMatchObject({ tone: "destructive", arretee: false });
  });

  it("page des alertes : arrêt critique, jamais vu en simple information", async () => {
    passage("postgres", "daily", T0);
    vi.useFakeTimers({ now: apres(3 * J), toFake: ["Date"] });
    try {
      const a = (await getBackupAlerts("x")).filter((x) => x.title.startsWith("Sauvegarde"));
      expect(a.filter((x) => x.severity === "critical").map((x) => x.title)).toEqual([
        "Sauvegarde PostgreSQL (dump) à l'arrêt",
      ]);
      expect(a.filter((x) => x.detail === "aucun compte rendu reçu").length).toBeGreaterThan(3);
      expect(computeBanners(await getBackupOverview()).details).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("prévenir une seule fois, puis au retour", () => {
  it("un arrêt, un message ; le retour, un message ; un second arrêt, un nouveau message", async () => {
    passage("secrets", "daily", T0);
    await surveillerSauvegardes(apres(20 * H));
    expect(messages()).toHaveLength(0);

    for (let h = 28; h < 28 + 72; h++) await surveillerSauvegardes(apres(h * H));
    expect(messages()).toHaveLength(1);
    expect(messages()[0]).toMatchObject({ category: "BACKUP_FAILED" });
    expect(messages()[0]!.payload.type).toContain("Secrets & config, quotidienne");

    passage("secrets", "daily", apres(100 * H));
    for (let h = 101; h < 110; h++) await surveillerSauvegardes(apres(h * H));
    expect(messages().map((m) => m.category)).toEqual(["BACKUP_FAILED", "BACKUP_SUCCESS"]);

    await surveillerSauvegardes(apres(128 * H));
    await surveillerSauvegardes(apres(129 * H));
    expect(messages().map((m) => m.category)).toEqual([
      "BACKUP_FAILED",
      "BACKUP_SUCCESS",
      "BACKUP_FAILED",
    ]);
  });

  it("plusieurs tâches arrêtées ensemble : un seul message qui les nomme", async () => {
    passage("secrets", "daily", T0);
    passage("docuseal", "daily", T0);
    await surveillerSauvegardes(apres(2 * J));
    expect(messages()).toHaveLength(1);
    expect(messages()[0]!.payload.type).toMatch(/Docuseal.*Secrets|Secrets.*Docuseal/);
  });

  it("jamais vue ou suspendue exprès : silence, même après un arrêt signalé", async () => {
    await surveillerSauvegardes(apres(400 * J));
    passage("secrets", "daily", T0);
    await surveillerSauvegardes(apres(2 * J));
    passage("secrets", "daily", apres(2 * J), { status: "skipped" });
    await surveillerSauvegardes(apres(3 * J));
    await surveillerSauvegardes(apres(300 * J));
    expect(messages()).toHaveLength(1);
    expect([...etat.reglages.values()]).toEqual([{}]);
  });

  it("un passage en échec n'est pas annoncé comme un retour ; s'il s'arrête encore, on le dit", async () => {
    passage("secrets", "daily", T0);
    await surveillerSauvegardes(apres(2 * J));
    passage("secrets", "daily", apres(2 * J), { status: "failed" });
    await surveillerSauvegardes(apres(2 * J + H));
    expect(messages()).toHaveLength(1);
    await surveillerSauvegardes(apres(4 * J));
    await surveillerSauvegardes(apres(5 * J));
    expect(messages().map((m) => m.category)).toEqual(["BACKUP_FAILED", "BACKUP_FAILED"]);
  });

  it("message non parti : retenté ; parti : plus jamais", async () => {
    passage("secrets", "daily", T0);
    etat.notify.mockResolvedValueOnce({
      ok: true,
      channels: { telegram: "failed", sentry: "sent" },
    });
    await surveillerSauvegardes(apres(2 * J));
    expect(etat.reglages.size).toBe(0);
    await surveillerSauvegardes(apres(2 * J + H));
    await surveillerSauvegardes(apres(2 * J + 2 * H));
    expect(messages()).toHaveLength(2);
  });

  it("mémoire illisible ou abîmée : pas de plantage, l'arrêt est redit", async () => {
    passage("secrets", "daily", T0);
    etat.reglages.set("sauvegardes.arrets_signales", { "secrets:daily": { dernierLe: 3 } });
    await surveillerSauvegardes(apres(2 * J));
    expect(messages()).toHaveLength(1);
  });

  it("le passage horaire du worker appelle la surveillance", () => {
    const src = readFileSync(
      path.join(process.cwd(), "src/server/queue/workers/content-monitoring-worker.ts"),
      "utf8",
    );
    expect(src).toMatch(/\["sauvegardesArretees", surveillerSauvegardes\(\)\]/);
  });
});

it("chaque cadence a une marge", () => {
  for (const c of Object.keys(CADENCES) as CadenceTache[])
    expect(CADENCES[c].margeMin).toBeGreaterThan(0);
});
