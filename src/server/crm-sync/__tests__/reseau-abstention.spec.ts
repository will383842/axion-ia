// Liste « ne pas démarcher » envoyée au CRM (contrat, art. 3.5). Éteinte par défaut. Aucune donnée réelle.
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  type Ligne = Record<string, unknown>;
  const etat = {
    presentations: [] as Ligne[],
    reservations: [] as Ligne[],
    etablissements: [] as Ligne[],
    propositions: [] as Ligne[],
    attentes: [] as Ligne[],
    apporteurs: [] as Ligne[],
    verifications: [] as Ligne[],
    priseSociete: false,
    horsEssai: null as null | Set<string>,
    lectures: 0,
    panne: null as null | { table: string; erreur: unknown },
    redis: new Map<string, string>(),
  };
  function vrai(valeur: unknown, filtre: unknown): boolean {
    if (filtre === null || typeof filtre !== "object") return valeur === filtre;
    const f = filtre as Record<string, unknown>;
    if ("not" in f) return (valeur ?? null) !== f["not"];
    if ("in" in f) return (f["in"] as unknown[]).includes(valeur);
    const v = valeur as Date;
    const bornes = Object.entries(f);
    return (
      valeur != null &&
      bornes.length > 0 &&
      bornes.every(([op, b]) => {
        if (op === "gte") return v >= (b as Date);
        if (op === "gt") return v > (b as Date);
        if (op === "lte") return v <= (b as Date);
        if (op === "lt") return v < (b as Date);
        return false;
      })
    );
  }
  const table = (nom: keyof typeof etat) => ({
    findMany: vi.fn(async (a: { where?: Ligne }) => {
      etat.lectures += 1;
      if (etat.panne?.table === nom) throw etat.panne.erreur;
      return (etat[nom] as Ligne[]).filter((l) =>
        Object.entries(a.where ?? {}).every(([k, f]) => vrai(l[k] ?? null, f)),
      );
    }),
  });
  return {
    etat,
    prisma: {
      presentationEntreprise: table("presentations"),
      presentationReservation: table("reservations"),
      presentationEtablissement: table("etablissements"),
      propositionRendezVousPresentation: table("propositions"),
      declarationEnAttente: table("attentes"),
      apporteurReseau: table("apporteurs"),
      apporteurVerification: table("verifications"),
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
  idsApporteursHorsEssai: vi.fn(async (ids: string[]) => h.etat.horsEssai ?? new Set(ids)),
}));
vi.mock("@/features/apporteurs-reseau/occupation", () => ({
  priseEnChargeSocieteOccupe: vi.fn(async () => h.etat.priseSociete),
}));

import {
  balayerAbstentionsReseau,
  CLE_ETAT_ABSTENTION,
  corpsAbstention,
  finDeLAbstention,
} from "../reseau-abstention";

const SECRET = "s".repeat(64);
const paris = (s: string) => new Date(s);

let appels: { url: string; init: RequestInit }[] = [];
let reponse: (corps: string) => Response | Promise<Response>;

const ok = (corps: string) => {
  const n = (JSON.parse(corps) as { entreprises: unknown[] }).entreprises.length;
  return new Response(JSON.stringify({ recues: n, ajoutees: n }), { status: 200 });
};

/** Une présentation finie à son terme sans validation (déclaration du 10 janvier). */
function finie(n: number, extra: Record<string, unknown> = {}) {
  const id = `p${String(n).padStart(5, "0")}`;
  h.etat.presentations.push({
    id,
    apporteurId: "a1",
    siren: String(100000000 + n),
    statut: "terminee",
    recueAt: paris("2027-01-10T10:00:00+01:00"),
    confirmeeAt: null,
    protegeeJusquAt: null,
    ...extra,
  });
  h.etat.reservations.push({
    presentationId: id,
    reserveeJusquAt: paris("2027-03-10T23:59:59.999+01:00"),
    echueAt: paris("2027-03-11T06:00:00+01:00"),
    valideeAt: null,
    rendezVousPrisAt: null,
  });
  return id;
}

const MAINTENANT = paris("2027-03-12T08:00:00+01:00");
const lignes = (i = 0) =>
  (JSON.parse(String(appels[i]!.init.body)) as { entreprises: Record<string, string>[] })
    .entreprises;

beforeEach(() => {
  Object.assign(h.etat, {
    presentations: [],
    reservations: [],
    etablissements: [],
    propositions: [],
    attentes: [],
    apporteurs: [],
    verifications: [],
    priseSociete: false,
    horsEssai: null,
    lectures: 0,
    panne: null,
  });
  h.etat.redis.clear();
  h.alerte.mockClear();
  appels = [];
  reponse = ok;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      appels.push({ url, init });
      return reponse(String(init.body));
    }),
  );
  vi.stubEnv("CRM_SYNC_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_ABSTENTION_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_URL", "https://crm.example.test/api/internal/site-sync");
  vi.stubEnv("SITE_SYNC_HMAC_SECRET", SECRET);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("finDeLAbstention", () => {
  const reservation = {
    reserveeJusquAt: paris("2027-03-10T23:59:59.999+01:00"),
    echueAt: paris("2027-03-11T06:00:00+01:00"),
    valideeAt: null,
    retenue: false,
  };
  const base = {
    statut: "terminee",
    recueAt: paris("2027-01-10T10:00:00+01:00"),
    confirmeeAt: null,
    reservation,
  };

  it("exemple du contrat : 10 janvier, réservée jusqu'au 10 mars, fin le 9 avril", () => {
    expect(finDeLAbstention(base)).toBe("2027-04-09");
  });

  it("un passage en retard ne prolonge pas ; un rendez-vous qui a retenu compte la fin réelle", () => {
    const tard = { ...reservation, echueAt: paris("2027-03-25T06:00:00+01:00") };
    expect(finDeLAbstention({ ...base, reservation: tard })).toBe("2027-04-09");
    expect(finDeLAbstention({ ...base, reservation: { ...tard, retenue: true } })).toBe(
      "2027-04-23",
    );
  });

  it("changement d'heure : les jours restent des jours de Paris", () => {
    // Refus reçu peu après minuit avant le passage à l'heure d'été, et peu avant minuit avant
    // le retour à l'heure d'hiver.
    const refus = (d: string) =>
      finDeLAbstention({
        statut: "hors_champ",
        recueAt: paris(d),
        confirmeeAt: null,
        reservation: null,
      });
    expect(refus("2027-03-20T00:10:00+01:00")).toBe("2027-04-19");
    expect(refus("2027-10-10T23:50:00+02:00")).toBe("2027-11-09");
  });

  it("refus hors champ : réception + 30 jours", () => {
    expect(finDeLAbstention({ ...base, statut: "hors_champ", reservation: null })).toBe(
      "2027-02-09",
    );
  });

  it.each(["reservee", "confirmee", "deja_connue", "dementie"])("%s : rien", (statut) => {
    expect(finDeLAbstention({ ...base, statut })).toBeNull();
  });

  it("validée, confirmée après coup, non échue ou sans ligne : rien", () => {
    const v = { ...reservation, valideeAt: paris("2027-03-20T10:00:00+01:00") };
    expect(finDeLAbstention({ ...base, reservation: v })).toBeNull();
    expect(finDeLAbstention({ ...base, confirmeeAt: MAINTENANT })).toBeNull();
    expect(
      finDeLAbstention({ ...base, reservation: { ...reservation, echueAt: null } }),
    ).toBeNull();
    expect(finDeLAbstention({ ...base, reservation: null })).toBeNull();
  });
});

describe("corpsAbstention", () => {
  it("clés exactes, triées ; la fin la plus tardive l'emporte ; lignes fausses écartées", () => {
    const r = corpsAbstention([
      { cle: "200000000", finLe: "2027-04-09" },
      { cle: "100000000", finLe: "2027-04-01" },
      { cle: "100000000", finLe: "2027-04-20" },
      { cle: "30000000000017", finLe: "2027-04-09" },
      { cle: "12345", finLe: "2027-04-09" },
      { cle: "400000000", finLe: "2027-02-30" },
    ]);
    expect(r.ecartees).toBe(2);
    expect(r.entreprises).toEqual([
      { siren: "100000000", fin_le: "2027-04-20" },
      { siren: "200000000", fin_le: "2027-04-09" },
      { siret: "30000000000017", fin_le: "2027-04-09" },
    ]);
  });
});

describe("balayerAbstentionsReseau", () => {
  it.each(["CRM_SYNC_ENABLED", "CRM_SYNC_RESEAU_ENABLED", "CRM_SYNC_RESEAU_ABSTENTION_ENABLED"])(
    "%s éteint : aucune lecture ni appel",
    async (cle) => {
      finie(1);
      vi.stubEnv(cle, "false");
      await balayerAbstentionsReseau(MAINTENANT);
      expect(h.etat.lectures).toBe(0);
      expect(h.redis.get).not.toHaveBeenCalled();
      expect(appels).toEqual([]);
    },
  );

  it("bonne adresse, bonne signature, corps à clés exactes", async () => {
    finie(1);
    const bilan = await balayerAbstentionsReseau(MAINTENANT);
    expect(bilan.arret).toBeNull();
    expect(appels).toHaveLength(1);
    expect(appels[0]!.url).toBe("https://crm.example.test/api/internal/ne-pas-demarcher");
    const entetes = appels[0]!.init.headers as Record<string, string>;
    expect(entetes["X-Site-Signature"]).toBe(
      createHmac("sha256", SECRET)
        .update(`${entetes["X-Site-Timestamp"]}.${String(appels[0]!.init.body)}`)
        .digest("hex"),
    );
    expect(String(appels[0]!.init.body)).toBe(
      '{"entreprises":[{"siren":"100000001","fin_le":"2027-04-09"}]}',
    );
  });

  it("SIRET pour un établissement, SIREN pour toute l'entreprise", async () => {
    const a = finie(1);
    const b = finie(2);
    h.etat.etablissements.push(
      { presentationId: a, siret: "10000000100011", entreprise: false },
      { presentationId: b, siret: "10000000200019", entreprise: true },
    );
    await balayerAbstentionsReseau(MAINTENANT);
    expect(lignes()).toEqual([
      { siret: "10000000100011", fin_le: "2027-04-09" },
      { siren: "100000002", fin_le: "2027-04-09" },
    ]);
  });

  it("deux fins distinctes, et un refus hors champ", async () => {
    finie(1);
    h.etat.presentations.push({
      id: "h1",
      apporteurId: "a2",
      siren: "200000000",
      statut: "hors_champ",
      recueAt: paris("2027-03-01T10:00:00+01:00"),
      confirmeeAt: null,
    });
    await balayerAbstentionsReseau(MAINTENANT);
    expect(lignes().map((l) => l["fin_le"])).toEqual(["2027-04-09", "2027-03-31"]);
  });

  it("absentes : confirmée, déjà connue, démentie, en attente, essai", async () => {
    finie(1, { statut: "confirmee" });
    finie(2, { statut: "deja_connue" });
    finie(3, { statut: "dementie" });
    const attente = finie(5);
    h.etat.attentes.push({ presentationId: attente, statut: "en_attente" });
    finie(6, { apporteurId: "essai" });
    h.etat.horsEssai = new Set(["a1"]);
    await balayerAbstentionsReseau(MAINTENANT);
    expect(appels).toEqual([]);
  });

  it("refus hors champ sur une entreprise occupée par un autre : absent", async () => {
    h.etat.presentations.push(
      {
        id: "h1",
        apporteurId: "a2",
        siren: "200000000",
        statut: "hors_champ",
        recueAt: paris("2027-03-01T10:00:00+01:00"),
      },
      {
        id: "o1",
        apporteurId: "a3",
        siren: "200000000",
        statut: "reservee",
        recueAt: paris("2027-02-01T10:00:00+01:00"),
      },
    );
    await balayerAbstentionsReseau(MAINTENANT);
    expect(appels).toEqual([]);
    h.etat.presentations.pop();
    h.etat.priseSociete = true;
    await balayerAbstentionsReseau(MAINTENANT);
    expect(appels).toEqual([]);
  });

  describe("vérifications « disponible » de moins de 30 jours", () => {
    const verifiee = (n: number, extra: Record<string, unknown> = {}) =>
      h.etat.verifications.push({
        apporteurId: "a1",
        siren: String(100000000 + n),
        siret: `${100000000 + n}00011`,
        reponse: "disponible",
        verifieeAt: paris("2027-03-01T10:00:00+01:00"),
        effaceeAt: null,
        ...extra,
      });

    it("partent seules ou avec les autres, au format inchangé ; la fin la plus tardive l'emporte", async () => {
      verifiee(1);
      await balayerAbstentionsReseau(MAINTENANT);
      expect(String(appels[0]!.init.body)).toBe(
        '{"entreprises":[{"siret":"10000000100011","fin_le":"2027-03-31"}]}',
      );
      const id = finie(1);
      h.etat.etablissements.push({
        presentationId: id,
        siret: "10000000100011",
        entreprise: false,
      });
      finie(2);
      await balayerAbstentionsReseau(MAINTENANT);
      expect(lignes(1)).toEqual([
        { siret: "10000000100011", fin_le: "2027-04-09" },
        { siren: "100000002", fin_le: "2027-04-09" },
      ]);
    });

    it("autre réponse, essai, plus de 30 jours : rien", async () => {
      verifiee(1, { reponse: "non_disponible" });
      verifiee(2, { apporteurId: "essai" });
      verifiee(3, { verifieeAt: paris("2027-02-09T10:00:00+01:00") });
      h.etat.horsEssai = new Set(["a1"]);
      await balayerAbstentionsReseau(MAINTENANT);
      expect(appels).toEqual([]);
    });

    it("table pas encore migrée : la liste d'avant part ; autre panne : rien ne part", async () => {
      finie(1);
      const panne = (code: string) => ({
        table: "verifications",
        erreur: Object.assign(new Error("x"), { code }),
      });
      h.etat.panne = panne("P2021");
      await balayerAbstentionsReseau(MAINTENANT);
      expect(lignes()).toEqual([{ siren: "100000001", fin_le: "2027-04-09" }]);
      h.etat.redis.clear();
      h.etat.panne = panne("P1001");
      expect((await balayerAbstentionsReseau(MAINTENANT)).arret).toBe("P1001");
      expect(appels).toHaveLength(1);
    });
  });

  it("une fin passée n'est plus envoyée ; liste vide : aucun appel", async () => {
    finie(1);
    await balayerAbstentionsReseau(paris("2027-04-10T08:00:00+02:00"));
    expect(appels).toEqual([]);
  });

  it("le dernier jour est encore envoyé", async () => {
    finie(1);
    await balayerAbstentionsReseau(paris("2027-04-09T23:00:00+02:00"));
    expect(appels).toHaveLength(1);
  });

  it("deux passages = un envoi ; renvoyée après 24 h, ou dès que la liste change", async () => {
    finie(1);
    await balayerAbstentionsReseau(MAINTENANT);
    await balayerAbstentionsReseau(new Date(MAINTENANT.getTime() + 3_600_000));
    expect(appels).toHaveLength(1);
    await balayerAbstentionsReseau(new Date(MAINTENANT.getTime() + 25 * 3_600_000));
    expect(appels).toHaveLength(2);
    finie(2);
    await balayerAbstentionsReseau(new Date(MAINTENANT.getTime() + 26 * 3_600_000));
    expect(appels).toHaveLength(3);
  });

  it("1001 lignes = 2 lots", async () => {
    for (let i = 0; i < 1001; i++) finie(i);
    await balayerAbstentionsReseau(MAINTENANT);
    expect(appels).toHaveLength(2);
    expect(lignes(0)).toHaveLength(1000);
    expect(lignes(1)).toHaveLength(1);
  });

  it("422 : le même contenu n'est pas renvoyé avant 24 h, une alerte de refus", async () => {
    finie(1);
    reponse = () => new Response("{}", { status: 422 });
    await balayerAbstentionsReseau(MAINTENANT);
    await balayerAbstentionsReseau(new Date(MAINTENANT.getTime() + 23 * 3_600_000));
    expect(appels).toHaveLength(1);
    expect(h.alerte).toHaveBeenCalledWith(expect.objectContaining({ kind: "reseau_refus" }));
    finie(2);
    reponse = ok;
    await balayerAbstentionsReseau(new Date(MAINTENANT.getTime() + 23.5 * 3_600_000));
    expect(appels).toHaveLength(2);
  });

  it.each([503, 429, 500, 502])("%i : repris au passage suivant, sans alerte", async (statut) => {
    finie(1);
    reponse = () => new Response("", { status: statut });
    expect((await balayerAbstentionsReseau(MAINTENANT)).arret).toBe(String(statut));
    await balayerAbstentionsReseau(MAINTENANT);
    expect(appels).toHaveLength(2);
    expect(h.alerte).not.toHaveBeenCalled();
  });

  it("délai dépassé : repris au passage suivant", async () => {
    finie(1);
    reponse = () => Promise.reject(Object.assign(new Error("x"), { name: "TimeoutError" }));
    expect((await balayerAbstentionsReseau(MAINTENANT)).arret).toBe("delai");
    await balayerAbstentionsReseau(MAINTENANT);
    expect(appels).toHaveLength(2);
  });

  it.each([401, 403, 404])("%i : alerte de canal", async (statut) => {
    finie(1);
    reponse = () => new Response("", { status: statut });
    await balayerAbstentionsReseau(MAINTENANT);
    expect(h.alerte).toHaveBeenCalledWith(expect.objectContaining({ kind: "reseau_canal" }));
  });

  it("200 dont `recues` ne correspond pas : non acquitté", async () => {
    finie(1);
    reponse = () => new Response('{"recues":0,"ajoutees":0}', { status: 200 });
    expect((await balayerAbstentionsReseau(MAINTENANT)).arret).toBe("200_non_conforme");
    await balayerAbstentionsReseau(MAINTENANT);
    expect(appels).toHaveLength(2);
  });

  it.each(["P2021", "P2022", "P1001"])("panne %s : aucune liste partielle", async (code) => {
    finie(1);
    h.etat.panne = { table: "etablissements", erreur: Object.assign(new Error("x"), { code }) };
    const bilan = await balayerAbstentionsReseau(MAINTENANT);
    expect(bilan.arret).not.toBeNull();
    expect(appels).toEqual([]);
  });

  it("Redis perdu : simple renvoi", async () => {
    finie(1);
    await balayerAbstentionsReseau(MAINTENANT);
    h.etat.redis.clear();
    await balayerAbstentionsReseau(MAINTENANT);
    expect(appels).toHaveLength(2);
  });

  const h24 = (n: number) => new Date(MAINTENANT.getTime() + n * 3_600_000);
  const reservationDe = (id: string) =>
    h.etat.reservations.find((r) => r["presentationId"] === id)!;
  const VALIDE_LE = paris("2027-03-11T12:00:00+01:00");

  describe("levée d'une réservation échue puis validée", () => {
    it.each([
      ["valideeAt", { statut: "terminee" }, { valideeAt: VALIDE_LE }],
      ["confirmeeAt", { statut: "confirmee", confirmeeAt: VALIDE_LE }, {}],
      ["les deux", { statut: "confirmee", confirmeeAt: VALIDE_LE }, { valideeAt: VALIDE_LE }],
    ])("%s : même clé, fin à la veille de la réception, stable", async (_n, p, r) => {
      const id = finie(1, p);
      Object.assign(reservationDe(id), r);
      await balayerAbstentionsReseau(MAINTENANT);
      expect(lignes()).toEqual([{ siren: "100000001", fin_le: "2027-01-09" }]);
      h.etat.redis.clear();
      await balayerAbstentionsReseau(h24(72));
      expect(lignes(1)).toEqual(lignes(0));
    });

    it("même SIRET que la fin envoyée ; la veille est un jour de Paris", async () => {
      const id = finie(1, {
        statut: "confirmee",
        confirmeeAt: VALIDE_LE,
        recueAt: paris("2027-01-01T00:10:00+01:00"),
      });
      h.etat.etablissements.push({
        presentationId: id,
        siret: "10000000100011",
        entreprise: false,
      });
      await balayerAbstentionsReseau(MAINTENANT);
      expect(lignes()).toEqual([{ siret: "10000000100011", fin_le: "2026-12-31" }]);
    });

    it("une fin plus tardive d'une autre ligne sur la même clé garde la priorité", async () => {
      finie(1, { statut: "confirmee", confirmeeAt: VALIDE_LE });
      finie(2, { siren: "100000001" });
      await balayerAbstentionsReseau(MAINTENANT);
      expect(lignes()).toEqual([{ siren: "100000001", fin_le: "2027-04-09" }]);
    });

    it("essai, en attente, terme antérieur à la réception : rien", async () => {
      finie(1, { confirmeeAt: VALIDE_LE, apporteurId: "essai" });
      const attente = finie(2, { confirmeeAt: VALIDE_LE });
      h.etat.attentes.push({ presentationId: attente, statut: "informee" });
      finie(3, { confirmeeAt: VALIDE_LE, recueAt: paris("2027-03-11T00:00:00+01:00") });
      h.etat.horsEssai = new Set(["a1"]);
      await balayerAbstentionsReseau(MAINTENANT);
      expect(appels).toEqual([]);
    });
  });

  describe("réservation coupée par la résiliation", () => {
    function coupee(n: number, extra: Record<string, unknown> = {}, r = {}) {
      const id = finie(n, extra);
      Object.assign(reservationDe(id), {
        echueAt: null,
        reserveeJusquAt: paris("2027-02-15T11:00:00+01:00"),
        ...r,
      });
      return id;
    }

    it("fin comptée depuis le terme ramené", async () => {
      coupee(1);
      await balayerAbstentionsReseau(MAINTENANT);
      expect(lignes()).toEqual([{ siren: "100000001", fin_le: "2027-03-17" }]);
    });

    it("un rendez-vous pris avant la coupure ne change pas la fin", async () => {
      coupee(1, {}, { rendezVousPrisAt: paris("2027-02-01T10:00:00+01:00") });
      await balayerAbstentionsReseau(MAINTENANT);
      expect(lignes()).toEqual([{ siren: "100000001", fin_le: "2027-03-17" }]);
    });

    it("terme à venir, avant la réception, validée ou confirmée : rien", async () => {
      coupee(1, {}, { reserveeJusquAt: paris("2027-03-20T11:00:00+01:00") });
      coupee(2, {}, { reserveeJusquAt: paris("2027-01-09T11:00:00+01:00") });
      coupee(3, {}, { valideeAt: VALIDE_LE });
      coupee(4, { confirmeeAt: VALIDE_LE });
      coupee(5, { statut: "reservee" });
      await balayerAbstentionsReseau(MAINTENANT);
      expect(appels).toEqual([]);
    });
  });

  describe("rendez-vous qui a retenu la réservation", () => {
    const TARD = paris("2027-03-25T06:00:00+01:00");
    const DANS = paris("2027-03-01T10:00:00+01:00");
    const APRES = paris("2027-03-26T08:00:00+01:00");
    async function finEnvoyee(
      reservation: Record<string, unknown>,
      proposition?: Record<string, unknown>,
    ) {
      const id = finie(1);
      Object.assign(reservationDe(id), { echueAt: TARD, ...reservation });
      if (proposition) h.etat.propositions.push({ presentationId: id, ...proposition });
      await balayerAbstentionsReseau(APRES);
      return lignes()[0]!["fin_le"];
    }

    it("rendez-vous pris dans la fenêtre : fin réelle", async () => {
      expect(await finEnvoyee({ rendezVousPrisAt: DANS })).toBe("2027-04-23");
    });
    it("proposition retenue : fin réelle", async () => {
      expect(await finEnvoyee({}, { prisAt: DANS, ecarteeAt: null })).toBe("2027-04-23");
    });
    it("proposition écartée avant le terme : fin au terme", async () => {
      const ecarteeAt = paris("2027-03-05T10:00:00+01:00");
      expect(await finEnvoyee({}, { prisAt: DANS, ecarteeAt })).toBe("2027-04-09");
    });
    it("rendez-vous hors fenêtre : fin au terme", async () => {
      const hors = paris("2027-03-15T10:00:00+01:00");
      expect(await finEnvoyee({ rendezVousPrisAt: hors }, { prisAt: hors, ecarteeAt: null })).toBe(
        "2027-04-09",
      );
    });
  });

  describe("refus hors champ : l'occupant qui ne compte pas", () => {
    async function envoye(occupant: Record<string, unknown>, terme?: Date) {
      h.etat.presentations.push(
        {
          id: "h1",
          apporteurId: "a2",
          siren: "200000000",
          statut: "hors_champ",
          recueAt: paris("2027-03-01T10:00:00+01:00"),
        },
        {
          id: "o1",
          apporteurId: "a3",
          siren: "200000000",
          statut: "reservee",
          recueAt: paris("2027-02-01T10:00:00+01:00"),
          ...occupant,
        },
      );
      if (terme)
        h.etat.reservations.push({
          presentationId: "o1",
          reserveeJusquAt: terme,
          echueAt: null,
          valideeAt: VALIDE_LE,
        });
      await balayerAbstentionsReseau(MAINTENANT);
      return appels.length === 1 ? lignes() : [];
    }
    const REFUS = [{ siren: "200000000", fin_le: "2027-03-31" }];

    it("reçu après le refus", async () => {
      expect(await envoye({ recueAt: paris("2027-03-02T10:00:00+01:00") })).toEqual(REFUS);
    });
    it("autre établissement", async () => {
      h.etat.etablissements.push(
        { presentationId: "h1", siret: "20000000000011", entreprise: false },
        { presentationId: "o1", siret: "20000000000029", entreprise: false },
      );
      expect(await envoye({})).toEqual([{ siret: "20000000000011", fin_le: "2027-03-31" }]);
    });
    it("occupant terminé avant le refus", async () => {
      const terme = paris("2027-02-20T23:59:59+01:00");
      expect(await envoye({ statut: "terminee" }, terme)).toEqual(REFUS);
    });
  });

  it.each([
    ["3xx", () => new Response("", { status: 302, headers: { Location: "https://x.test/" } })],
    ["statut 0", () => Response.error()],
  ])("redirection (%s) : jamais suivie, alerte de canal", async (_n, rep) => {
    finie(1);
    reponse = rep;
    await balayerAbstentionsReseau(MAINTENANT);
    expect(appels).toHaveLength(1);
    expect(appels[0]!.init.redirect).toBe("manual");
    expect(h.alerte).toHaveBeenCalledWith(expect.objectContaining({ kind: "reseau_canal" }));
  });

  it("422 : un seul nouvel essai par 24 h, même liste inchangée, l'alerte reste", async () => {
    finie(1);
    reponse = () => new Response("{}", { status: 422 });
    for (const n of [0, 1, 23, 24, 25, 47, 48]) await balayerAbstentionsReseau(h24(n));
    expect(appels).toHaveLength(3);
    expect(h.alerte.mock.calls.filter(([a]) => a["kind"] === "reseau_refus")).toHaveLength(3);
  });

  it("422 : le nouvel essai n'attend pas le renvoi quotidien de la liste", async () => {
    for (let i = 0; i < 1001; i++) finie(i);
    reponse = (c) =>
      (JSON.parse(c) as { entreprises: unknown[] }).entreprises.length === 1
        ? new Response("{}", { status: 422 })
        : ok(c);
    await balayerAbstentionsReseau(h24(0));
    // Le premier lot change à 23 h, le lot refusé non.
    h.etat.presentations[0]!["siren"] = "050000000";
    await balayerAbstentionsReseau(h24(23));
    const avant = appels.length;
    await balayerAbstentionsReseau(h24(25));
    expect(appels.length).toBeGreaterThan(avant);
  });

  it.each([503, 429])("%i pendant plus de 24 h : alerte de canal", async (statut) => {
    finie(1);
    reponse = () => new Response("", { status: statut });
    await balayerAbstentionsReseau(h24(0));
    await balayerAbstentionsReseau(h24(23));
    expect(h.alerte).not.toHaveBeenCalled();
    await balayerAbstentionsReseau(h24(25));
    expect(h.alerte).toHaveBeenCalledWith(expect.objectContaining({ kind: "reseau_canal" }));
  });

  it("un envoi réussi efface le début de la série d'échecs", async () => {
    finie(1);
    const echec = () => new Response("", { status: 503 });
    reponse = echec;
    await balayerAbstentionsReseau(h24(0));
    reponse = ok;
    await balayerAbstentionsReseau(h24(1));
    finie(2);
    reponse = echec;
    await balayerAbstentionsReseau(h24(30));
    expect(h.alerte).not.toHaveBeenCalled();
  });

  describe("série d'échecs : close quand il n'y a plus rien à envoyer", () => {
    const echec = () => new Response("", { status: 503 });
    const etat = () =>
      JSON.parse(h.etat.redis.get(CLE_ETAT_ABSTENTION)!) as Record<string, unknown>;

    it("échec, liste vide, puis échec 10 jours après : pas d'alerte", async () => {
      finie(1);
      reponse = echec;
      await balayerAbstentionsReseau(h24(0));
      h.etat.presentations = [];
      await balayerAbstentionsReseau(h24(1));
      expect(etat()["echecDepuis"]).toBeNull();
      finie(2);
      await balayerAbstentionsReseau(h24(241));
      expect(h.alerte).not.toHaveBeenCalled();
    });

    it("liste vide ou inchangée : série close, empreinte et refus gardés, une seule écriture", async () => {
      finie(1);
      await balayerAbstentionsReseau(h24(0));
      const bon = etat();
      finie(2);
      reponse = echec;
      await balayerAbstentionsReseau(h24(1));
      // La liste revient à celle déjà acquittée.
      h.etat.presentations.pop();
      h.redis.set.mockClear();
      await balayerAbstentionsReseau(h24(2));
      expect(etat()).toMatchObject({
        echecDepuis: null,
        empreinte: bon["empreinte"],
        envoyeLe: bon["envoyeLe"],
        refuses: [],
      });
      await balayerAbstentionsReseau(h24(3));
      h.etat.presentations = [];
      await balayerAbstentionsReseau(h24(4));
      expect(h.redis.set).toHaveBeenCalledTimes(1);
    });

    it("503, passage tout en 422, puis 503 plus de 24 h après le premier : pas d'alerte", async () => {
      finie(1);
      reponse = echec;
      await balayerAbstentionsReseau(h24(0));
      await balayerAbstentionsReseau(h24(20));
      reponse = () => new Response("{}", { status: 422 });
      await balayerAbstentionsReseau(h24(21));
      finie(2);
      reponse = echec;
      await balayerAbstentionsReseau(h24(26));
      expect(appels).toHaveLength(4);
      expect(h.alerte).not.toHaveBeenCalledWith(expect.objectContaining({ kind: "reseau_canal" }));
    });

    it("échec, canal éteint 10 jours, échec : la série repart de zéro", async () => {
      finie(1);
      reponse = echec;
      await balayerAbstentionsReseau(h24(0));
      vi.stubEnv("CRM_SYNC_RESEAU_ABSTENTION_ENABLED", "false");
      await balayerAbstentionsReseau(h24(24));
      vi.stubEnv("CRM_SYNC_RESEAU_ABSTENTION_ENABLED", "true");
      await balayerAbstentionsReseau(h24(240));
      expect(h.alerte).not.toHaveBeenCalled();
      expect(etat()["echecDepuis"]).toBe(h24(240).getTime());
    });

    it("ancien état sans l'heure du dernier échec : reste lu", async () => {
      finie(1);
      h.etat.redis.set(
        CLE_ETAT_ABSTENTION,
        JSON.stringify({
          empreinte: null,
          envoyeLe: 0,
          refuses: [],
          echecDepuis: h24(0).getTime(),
        }),
      );
      reponse = echec;
      await balayerAbstentionsReseau(h24(25));
      expect(h.alerte).toHaveBeenCalledWith(expect.objectContaining({ kind: "reseau_canal" }));
    });
  });

  describe("réservation retenue puis contrat résilié", () => {
    const EFFET = paris("2027-04-01T00:00:00+02:00");
    const APRES = paris("2027-04-02T08:00:00+02:00");
    function retenue(n: number, terme: string) {
      const id = finie(n);
      Object.assign(reservationDe(id), { echueAt: null, reserveeJusquAt: paris(terme) });
      return id;
    }
    const resilie = () => h.etat.apporteurs.push({ id: "a1", resilieAt: EFFET });

    it("terme 10 mars, résiliation le 1er avril : fin comptée depuis le 1er avril", async () => {
      retenue(1, "2027-03-10T23:59:59.999+01:00");
      resilie();
      await balayerAbstentionsReseau(APRES);
      expect(lignes()).toEqual([{ siren: "100000001", fin_le: "2027-05-01" }]);
    });

    it("terme plus vieux que la fenêtre de lecture, résiliation récente : lue", async () => {
      retenue(1, "2027-01-20T23:59:59.999+01:00");
      resilie();
      await balayerAbstentionsReseau(paris("2027-04-10T08:00:00+02:00"));
      expect(lignes()).toEqual([{ siren: "100000001", fin_le: "2027-05-01" }]);
    });

    it("apporteur non résilié : inchangé", async () => {
      retenue(1, "2027-03-10T23:59:59.999+01:00");
      h.etat.apporteurs.push({ id: "a1", resilieAt: null });
      await balayerAbstentionsReseau(APRES);
      expect(lignes()).toEqual([{ siren: "100000001", fin_le: "2027-04-09" }]);
    });

    it("échue au terme avant la résiliation, ou validée : la résiliation ne change rien", async () => {
      finie(1);
      finie(2, { statut: "confirmee", confirmeeAt: VALIDE_LE });
      resilie();
      await balayerAbstentionsReseau(APRES);
      expect(lignes()).toEqual([
        { siren: "100000001", fin_le: "2027-04-09" },
        { siren: "100000002", fin_le: "2027-01-09" },
      ]);
    });
  });

  describe("levée d'une attribution à toute l'entreprise dont le SIRET est connu", () => {
    const SIRET = "10000000100011";
    const validee = (siret: string) => {
      const id = finie(1, { statut: "confirmee", confirmeeAt: VALIDE_LE });
      h.etat.etablissements.push({ presentationId: id, siret, entreprise: true });
    };

    it("SIREN et SIRET levés, même date", async () => {
      validee(SIRET);
      await balayerAbstentionsReseau(MAINTENANT);
      expect(lignes()).toEqual([
        { siren: "100000001", fin_le: "2027-01-09" },
        { siret: SIRET, fin_le: "2027-01-09" },
      ]);
    });

    it.each(["", "20000000000011", "100000001"])("SIRET inconnu (%s) : SIREN seul", async (v) => {
      validee(v);
      await balayerAbstentionsReseau(MAINTENANT);
      expect(lignes()).toEqual([{ siren: "100000001", fin_le: "2027-01-09" }]);
    });

    it("une abstention en cours d'une autre présentation sur le SIRET n'est pas levée", async () => {
      validee(SIRET);
      const autre = finie(2, { siren: "100000001" });
      h.etat.etablissements.push({ presentationId: autre, siret: SIRET, entreprise: false });
      await balayerAbstentionsReseau(MAINTENANT);
      expect(lignes()).toEqual([
        { siren: "100000001", fin_le: "2027-01-09" },
        { siret: SIRET, fin_le: "2027-04-09" },
      ]);
    });
  });
});
