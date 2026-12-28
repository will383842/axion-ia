// @vitest-environment node
/** Messages internes du contrôle des fichiers : vrai client antivirus, Redis en mémoire. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { FauxClamd } from "@/server/careers/__tests__/faux-clamd";
import { FauxRedis } from "./faux-redis";

const h = vi.hoisted(() => ({
  redis: null as unknown as import("./faux-redis").FauxRedis,
  notify: vi.fn(),
  create: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { activityLog: { create: h.create } } }));
vi.mock("@/lib/redis", () => ({
  get redis() {
    return h.redis;
  },
}));
vi.mock("@/server/notifications", () => ({ notify: h.notify }));

import { signalerVerdict } from "../alertes-fichiers";

const INFECTE = { issue: "infecte", signature: "Signature.Essai" } as const;
const MUET = { issue: "indisponible", raison: "délai dépassé" } as const;
const SAIN = { issue: "sain" } as const;
const HEURE = 3_600_000;

type Envoi = { payload: { kind: string; details: Record<string, unknown> } };
const envois = (): Envoi["payload"][] => h.notify.mock.calls.map((c) => (c[0] as Envoi).payload);

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-04T09:00:00Z") });
  vi.stubEnv("SECURITE_ALERTES_ENABLED", "");
  h.redis = new FauxRedis();
  h.notify.mockResolvedValue({ ok: true, channels: { telegram: "sent" } });
  h.create.mockResolvedValue({});
});
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const avancer = (ms: number) => vi.setSystemTime(Date.now() + ms);

describe("fichier refusé", () => {
  it("message immédiat : signature et origine, rien d'autre", async () => {
    await signalerVerdict(INFECTE, "candidature");
    expect(envois()).toHaveLength(1);
    expect(envois()[0]!.details).toEqual({
      nombre: 1,
      origine: "candidature",
      signature: "Signature.Essai",
      heure: expect.any(String),
    });
    expect(h.create.mock.calls[0]![0].data).toMatchObject({
      action: "securite.fichier.refuse",
      changes: { code: "infecte", origine: "candidature", signature: "Signature.Essai" },
    });
  });

  it("fichier reçu et conservé : le message le dit ; le dossier n'est que dans le journal", async () => {
    const id = "22222222-2222-4222-8222-222222222222";
    await signalerVerdict(INFECTE, {
      circuit: "candidature",
      conserve: true,
      dossier: { type: "JobApplication", id },
    });
    expect(envois()[0]!.kind).toBe("Fichier infecté reçu, conservé : ne pas l'ouvrir");
    expect(JSON.stringify(h.notify.mock.calls)).not.toContain(id);
    expect(h.create.mock.calls[0]![0].data).toMatchObject({
      targetType: "JobApplication",
      targetId: id,
      changes: { code: "infecte", conserve: true, origine: "candidature" },
    });
  });

  it("fichier refusé à l'entrée ou à l'ouverture : le message dit « refusé »", async () => {
    await signalerVerdict(INFECTE, { circuit: "CV de candidature, à l'ouverture" });
    expect(envois()[0]!.kind).toBe("Fichier reçu refusé par l'antivirus");
  });

  it("cent détections : un message ; le suivant porte le cumul", async () => {
    for (let i = 0; i < 100; i++) await signalerVerdict(INFECTE, "candidature");
    expect(envois()).toHaveLength(1);
    expect(h.create).toHaveBeenCalledTimes(100);
    avancer(HEURE + 1000);
    await signalerVerdict(INFECTE, "candidature");
    expect(envois()).toHaveLength(2);
    expect(envois()[1]!.details.nombre).toBe(100);
  });

  it("un circuit n'en masque pas un autre", async () => {
    await signalerVerdict(INFECTE, "candidature");
    await signalerVerdict(INFECTE, "photo d'avis client");
    expect(envois()).toHaveLength(2);
  });

  it("message non remis : nouvel essai plus tard, cumul gardé", async () => {
    h.notify.mockResolvedValueOnce({ ok: false, channels: { telegram: "failed" } });
    await signalerVerdict(INFECTE, "candidature");
    avancer(301_000);
    await signalerVerdict(INFECTE, "candidature");
    expect(envois()[1]!.details.nombre).toBe(2);
  });

  it("compteurs en panne : le message part, sans se répéter", async () => {
    h.redis.enPanne = true;
    for (let i = 0; i < 5; i++) await signalerVerdict(INFECTE, "candidature");
    expect(envois()).toHaveLength(1);
  });

  it("journal en panne : le message part ; rien ne lève", async () => {
    h.create.mockRejectedValue(new Error("base"));
    h.notify.mockRejectedValue(new Error("réseau"));
    await expect(signalerVerdict(INFECTE, "candidature")).resolves.toBeUndefined();
    expect(h.notify).toHaveBeenCalledTimes(1);
  });

  it("journal borné sur une heure", async () => {
    for (let i = 0; i < 700; i++) await signalerVerdict(INFECTE, "candidature");
    expect(h.create.mock.calls.length).toBeLessThan(310);
  });

  it("messages éteints : le journal reste", async () => {
    vi.stubEnv("SECURITE_ALERTES_ENABLED", "false");
    await signalerVerdict(INFECTE, "candidature");
    expect(h.notify).not.toHaveBeenCalled();
    expect(h.create).toHaveBeenCalledTimes(1);
  });
});

describe("antivirus muet", () => {
  const muet = async (n: number) => {
    for (let i = 0; i < n; i++) await signalerVerdict(MUET, "candidature");
  };

  it("deux échecs : rien ; trois : un message ; silence, puis rappel", async () => {
    await muet(2);
    expect(envois()).toHaveLength(0);
    await muet(20);
    expect(envois()).toHaveLength(1);
    avancer(6 * HEURE + 1000);
    await muet(3);
    expect(envois()).toHaveLength(2);
  });

  it("trois échecs espacés : rien", async () => {
    for (let i = 0; i < 3; i++) {
      await muet(1);
      avancer(6 * 60_000);
    }
    expect(envois()).toHaveLength(0);
  });

  it("au retour : « rétabli », une seule fois, et seulement après un message", async () => {
    await signalerVerdict(SAIN, "candidature");
    expect(envois()).toHaveLength(0);
    await muet(3);
    await signalerVerdict(SAIN, "candidature");
    await signalerVerdict(SAIN, "candidature");
    expect(envois()).toHaveLength(2);
    expect(envois()[1]!.kind).toContain("rétabli");
  });

  it("seconde panne une heure après le retour : un nouveau message", async () => {
    await muet(3);
    await signalerVerdict(SAIN, "candidature");
    avancer(HEURE);
    await muet(30);
    expect(envois().map((e) => e.kind)).toEqual([
      "Antivirus : ne répond pas",
      "Antivirus : rétabli",
      "Antivirus : ne répond pas",
    ]);
  });

  it("panne qui va et vient dans la même minute : pas de rafale de messages", async () => {
    for (let i = 0; i < 10; i++) {
      await muet(3);
      await signalerVerdict(SAIN, "candidature");
    }
    expect(envois()).toHaveLength(2);
  });

  it("fichier trop gros : son propre message, une fois par jour, jamais « ne répond pas »", async () => {
    const tropGros = {
      issue: "indisponible",
      raison: "INSTREAM size limit exceeded. ERROR",
    } as const;
    for (let i = 0; i < 5; i++) await signalerVerdict(tropGros, "vidéo de candidature");
    expect(envois().map((e) => e.kind)).toEqual(["Antivirus : fichier trop gros, non contrôlé"]);
    expect(envois()[0]!.details.origine).toBe("vidéo de candidature");
  });

  it("une réponse « trop gros » prouve que l'antivirus est revenu", async () => {
    await muet(3);
    await signalerVerdict(
      { issue: "indisponible", raison: "INSTREAM size limit exceeded. ERROR" },
      "vidéo de candidature",
    );
    expect(envois().map((e) => e.kind)).toContain("Antivirus : rétabli");
  });

  it.each(["read ECONNRESET", "write ECONNRESET", "write EPIPE"])(
    "envoi coupé (%s) : son propre message, une fois par jour, jamais « ne répond pas »",
    async (raison) => {
      const coupe = { issue: "indisponible", raison } as const;
      for (let i = 0; i < 5; i++) await signalerVerdict(coupe, "vidéo de candidature");
      expect(envois().map((e) => e.kind)).toEqual([
        "Antivirus : envoi coupé, fichier non contrôlé (trop gros, ou antivirus interrompu)",
      ]);
      expect(envois()[0]!.details.origine).toBe("vidéo de candidature");
    },
  );

  it("envoi coupé : ne prouve pas le retour de l'antivirus", async () => {
    await muet(3);
    await signalerVerdict({ issue: "indisponible", raison: "read ECONNRESET" }, "candidature");
    expect(envois().map((e) => e.kind)).not.toContain("Antivirus : rétabli");
  });

  it("connexion refusée : c'est bien une panne", async () => {
    const refus = { issue: "indisponible", raison: "connect ECONNREFUSED 127.0.0.1:3310" } as const;
    for (let i = 0; i < 3; i++) await signalerVerdict(refus, "candidature");
    expect(envois().map((e) => e.kind)).toEqual(["Antivirus : ne répond pas"]);
  });

  it("une lecture de fichier impossible n'est pas une panne de l'antivirus", async () => {
    for (let i = 0; i < 5; i++) {
      await signalerVerdict({ issue: "indisponible", raison: "lecture : ENOENT" }, "candidature");
    }
    expect(envois()).toHaveLength(0);
  });

  it("compteurs en panne : rien ne lève", async () => {
    h.redis.enPanne = true;
    await expect(muet(4)).resolves.toBeUndefined();
  });
});

describe("raccordement au client antivirus", () => {
  const clamd = new FauxClamd();
  let client: typeof import("@/server/careers/clamav");
  beforeAll(async () => {
    await clamd.demarrer();
    vi.stubEnv("CLAMAV_HOST", "127.0.0.1");
    vi.stubEnv("CLAMAV_PORT", String(clamd.port));
    client = await import("@/server/careers/clamav");
  });
  afterAll(() => clamd.arreter());

  async function* flux() {
    yield new Uint8Array([1, 2, 3]);
  }

  it.each([
    ["octets", () => client.analyserOctets(new Uint8Array([1]), 2000, "circuit A"), "circuit A"],
    ["flux", () => client.analyserFlux(flux(), 2000, "circuit B"), "circuit B"],
    ["fichier", () => client.analyserFichier(__filename), "vidéo de candidature"],
  ])("%s : un verdict « infecté » produit un message", async (_nom, analyser, origine) => {
    await clamd.passer("infecte");
    expect((await analyser()).issue).toBe("infecte");
    await vi.waitFor(() => expect(envois()).toHaveLength(1));
    expect(envois()[0]!.details.origine).toBe(origine);
  });

  it("fichier du disque, connexion coupée en plein envoi : signalée comme telle", async () => {
    await clamd.passer("coupe");
    expect((await client.analyserFichier(__filename)).issue).toBe("indisponible");
    await vi.waitFor(() => expect(envois()).toHaveLength(1));
    expect(envois()[0]!.kind).toContain("envoi coupé");
  });
});
