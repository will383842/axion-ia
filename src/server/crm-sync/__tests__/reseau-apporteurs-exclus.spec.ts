// Apporteurs à ne pas démarcher, envoyés au CRM avec la liste « ne pas démarcher ». Éteint par défaut.
// Aucune donnée réelle : SIREN fictifs.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  type Ligne = Record<string, unknown>;
  const etat = {
    apporteurs: [] as Ligne[],
    presentations: [] as Ligne[],
    reservations: [] as Ligne[],
    essais: new Set<string>(),
    lecturesApporteurs: 0,
    lecturesAutres: 0,
    panneApporteurs: false,
    redis: new Map<string, string>(),
  };
  const lire = (rows: Ligne[], a: { where?: Record<string, unknown> }) =>
    rows.filter((l) =>
      Object.entries(a.where ?? {}).every(([k, f]) => {
        if (f && typeof f === "object" && "in" in f) return (f.in as unknown[]).includes(l[k]);
        if (f && typeof f === "object") return true;
        return l[k] === f;
      }),
    );
  return {
    etat,
    prisma: {
      apporteurReseau: {
        findMany: vi.fn(
          async (a: {
            take?: number;
            cursor?: { id: string };
            where?: Record<string, unknown>;
          }) => {
            // Seule la lecture par pages (avec `take`) compte : l'autre est celle des résiliations.
            if (a.take) etat.lecturesApporteurs += 1;
            if (a.take && etat.panneApporteurs) throw new Error("panne");
            const tous = [...etat.apporteurs].sort((x, y) =>
              String(x.id).localeCompare(String(y.id)),
            );
            const debut = a.cursor ? tous.findIndex((l) => l.id === a.cursor!.id) + 1 : 0;
            return a.take ? tous.slice(debut, debut + a.take) : [];
          },
        ),
      },
      presentationEntreprise: {
        findMany: vi.fn(async (a: { where?: Record<string, unknown> }) => {
          etat.lecturesAutres += 1;
          return lire(etat.presentations, a);
        }),
      },
      presentationReservation: {
        findMany: vi.fn(async (a: { where?: Record<string, unknown> }) => {
          etat.lecturesAutres += 1;
          return lire(etat.reservations, a);
        }),
      },
      presentationEtablissement: { findMany: vi.fn(async () => []) },
      propositionRendezVousPresentation: { findMany: vi.fn(async () => []) },
      declarationEnAttente: { findMany: vi.fn(async () => []) },
      apporteurVerification: { findMany: vi.fn(async () => []) },
    },
    redis: {
      get: vi.fn(async (k: string) => etat.redis.get(k) ?? null),
      set: vi.fn(async (k: string, v: string) => {
        etat.redis.set(k, v);
        return "OK";
      }),
    },
    alerte: vi.fn(async (_a: Record<string, unknown>) => undefined),
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/lib/redis", () => ({ redis: h.redis }));
vi.mock("../alerts", () => ({ alertCrmSync: h.alerte }));
vi.mock("@/features/apporteurs-reseau/dossiers-essai-lecture", () => ({
  idsApporteursHorsEssai: vi.fn(async (ids: string[]) => new Set(ids)),
  idsDossiersEssai: vi.fn(
    async (ids: string[]) => new Set(ids.filter((i) => h.etat.essais.has(i))),
  ),
}));
vi.mock("@/features/apporteurs-reseau/occupation", () => ({
  priseEnChargeSocieteOccupe: vi.fn(async () => false),
}));

import { balayerAbstentionsReseau, corpsAbstention } from "../reseau-abstention";

const MAINTENANT = new Date("2027-03-12T08:00:00+01:00");
let appels: string[] = [];
let reponse: (corps: string) => Response;
const ok = (corps: string) => {
  const n = (JSON.parse(corps) as { entreprises: unknown[] }).entreprises.length;
  return new Response(JSON.stringify({ recues: n, ajoutees: n }), { status: 200 });
};
const lignes = (i = 0) =>
  (JSON.parse(appels[i]!) as { entreprises: Record<string, string>[] }).entreprises;

let n = 0;
function apporteur(siren: string | null, extra: Record<string, unknown> = {}) {
  n += 1;
  const id = `a${String(n).padStart(5, "0")}`;
  h.etat.apporteurs.push({ id, siren, effaceLe: null, statut: "signe", ...extra });
  return id;
}
/** Une abstention ordinaire (fin le 9 avril) sur ce SIREN. */
function abstention(siren: string) {
  const id = `p${siren}`;
  h.etat.presentations.push({
    id,
    apporteurId: "autre",
    siren,
    statut: "terminee",
    recueAt: new Date("2027-01-10T10:00:00+01:00"),
    confirmeeAt: null,
    protegeeJusquAt: null,
  });
  h.etat.reservations.push({
    presentationId: id,
    reserveeJusquAt: new Date("2027-03-10T23:59:59.999+01:00"),
    echueAt: new Date("2027-03-11T06:00:00+01:00"),
    valideeAt: null,
    rendezVousPrisAt: null,
  });
}
/** Une levée (réservation échue puis validée) sur ce SIREN. */
function levee(siren: string) {
  abstention(siren);
  const r = h.etat.reservations.at(-1)!;
  r["valideeAt"] = new Date("2027-03-11T07:00:00+01:00");
  h.etat.presentations.at(-1)!["statut"] = "confirmee";
  h.etat.presentations.at(-1)!["confirmeeAt"] = new Date("2027-03-11T07:00:00+01:00");
}

const regler = (ancien: boolean, neuf: boolean) => {
  vi.stubEnv("CRM_SYNC_RESEAU_ABSTENTION_ENABLED", String(ancien));
  vi.stubEnv("CRM_SYNC_RESEAU_APPORTEURS_EXCLUS_ENABLED", String(neuf));
};

beforeEach(() => {
  Object.assign(h.etat, {
    apporteurs: [],
    presentations: [],
    reservations: [],
    essais: new Set<string>(),
    lecturesApporteurs: 0,
    lecturesAutres: 0,
    panneApporteurs: false,
  });
  h.etat.redis.clear();
  h.alerte.mockClear();
  appels = [];
  reponse = ok;
  n = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_u: string, init: RequestInit) => {
      appels.push(String(init.body));
      return reponse(String(init.body));
    }),
  );
  vi.stubEnv("CRM_SYNC_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_URL", "https://crm.example.test/api/internal/site-sync");
  vi.stubEnv("SITE_SYNC_HMAC_SECRET", "s".repeat(64));
  regler(false, true);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("apporteurs à ne pas démarcher", () => {
  it.each(["dossier_en_cours", "a_verifier", "a_completer", "signe", "refuse", "resilie"])(
    "le statut %s est envoyé, sans fin",
    async (statut) => {
      apporteur("100000001", { statut });
      await balayerAbstentionsReseau(MAINTENANT);
      expect(appels[0]).toBe('{"entreprises":[{"siren":"100000001"}]}');
    },
  );

  it("essai et effacé écartés, SIREN absent ou mal formé comptés, doublon en une ligne", async () => {
    apporteur("100000001");
    apporteur("100000001");
    apporteur("100000002");
    const essai = apporteur("100000003");
    h.etat.essais.add(essai);
    apporteur("100000004", { effaceLe: new Date("2027-01-01") });
    apporteur(null);
    apporteur("12345    ");
    apporteur("12345678A");
    const bilan = await balayerAbstentionsReseau(MAINTENANT);
    expect(lignes().map((l) => l["siren"])).toEqual(["100000001", "100000002"]);
    expect(bilan.apporteurs).toEqual({
      lus: 8,
      envoyees: 3,
      sansSiren: 1,
      sirenMalForme: 2,
      essais: 1,
      effaces: 1,
      recues: 2,
    });
    const c = bilan.apporteurs!;
    expect(c.lus).toBe(c.envoyees + c.sansSiren + c.sirenMalForme + c.essais + c.effaces);
  });

  it("lecture par pages : plus d'apporteurs qu'une page", async () => {
    for (let i = 0; i < 1203; i += 1) apporteur(String(200000000 + i));
    const bilan = await balayerAbstentionsReseau(MAINTENANT);
    expect(bilan.apporteurs!.lus).toBe(1203);
    expect(appels).toHaveLength(2);
    expect(bilan.apporteurs!.recues).toBe(1203);
    expect(h.etat.lecturesApporteurs).toBeGreaterThan(1);
  });

  it("la ligne sans fin l'emporte sur une fin et sur une levée du même SIREN", async () => {
    apporteur("100000001");
    apporteur("100000002");
    abstention("100000001");
    levee("100000002");
    abstention("100000003");
    regler(true, true);
    await balayerAbstentionsReseau(MAINTENANT);
    expect(lignes()).toEqual([
      { siren: "100000001" },
      { siren: "100000002" },
      { siren: "100000003", fin_le: "2027-04-09" },
    ]);
  });

  it("combinaisons : ancien seul inchangé, neuf seul = apporteurs seuls, les deux éteints = rien", async () => {
    apporteur("100000001");
    abstention("100000003");
    regler(true, false);
    await balayerAbstentionsReseau(MAINTENANT);
    expect(appels[0]).toBe('{"entreprises":[{"siren":"100000003","fin_le":"2027-04-09"}]}');
    expect(h.etat.lecturesApporteurs).toBe(0);

    appels = [];
    h.etat.redis.clear();
    h.etat.lecturesAutres = 0;
    regler(false, true);
    await balayerAbstentionsReseau(MAINTENANT);
    expect(appels[0]).toBe('{"entreprises":[{"siren":"100000001"}]}');
    expect(h.etat.lecturesAutres).toBe(0);

    appels = [];
    h.etat.redis.clear();
    h.etat.lecturesApporteurs = 0;
    regler(false, false);
    await balayerAbstentionsReseau(MAINTENANT);
    expect(appels).toEqual([]);
    expect(h.etat.lecturesApporteurs + h.etat.lecturesAutres).toBe(0);
  });

  it("le réglage neuf ne dépend que du drapeau maître, pas du drapeau réseau", async () => {
    apporteur("100000001");
    vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "false");
    await balayerAbstentionsReseau(MAINTENANT);
    expect(appels).toHaveLength(1);
    appels = [];
    vi.stubEnv("CRM_SYNC_ENABLED", "false");
    await balayerAbstentionsReseau(MAINTENANT);
    expect(appels).toEqual([]);
  });

  it("lecture en échec : aucun appel, aucune liste partielle", async () => {
    apporteur("100000001");
    h.etat.panneApporteurs = true;
    const erreur = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const bilan = await balayerAbstentionsReseau(MAINTENANT);
    expect(appels).toEqual([]);
    expect(bilan.arret).not.toBeNull();
    expect(JSON.stringify([erreur.mock.calls, h.alerte.mock.calls])).not.toContain("100000001");
  });

  it("un refus 422 d'un lot ne perd pas les autres", async () => {
    for (let i = 0; i < 1500; i += 1) apporteur(String(300000000 + i));
    reponse = (corps) =>
      corps.includes('"300000000"') ? new Response("{}", { status: 422 }) : ok(corps);
    const bilan = await balayerAbstentionsReseau(MAINTENANT);
    expect(appels).toHaveLength(2);
    expect(bilan.refus).toBe(1);
    expect(bilan.acquittes).toBe(1);
    expect(bilan.apporteurs!.recues).toBe(500);
  });

  it("le compte ne porte que des nombres : aucun SIREN dans le bilan", async () => {
    apporteur("100000001");
    const bilan = await balayerAbstentionsReseau(MAINTENANT);
    expect(JSON.stringify(bilan)).not.toContain("100000001");
    expect(Object.values(bilan.apporteurs!).every((v) => typeof v === "number")).toBe(true);
  });
});

describe("corpsAbstention avec exclusions", () => {
  it("sans exclusion : inchangé", () => {
    expect(corpsAbstention([{ cle: "100000001", finLe: "2027-04-09" }]).entreprises).toEqual([
      { siren: "100000001", fin_le: "2027-04-09" },
    ]);
  });
});
