// @vitest-environment node
/**
 * Une vraie personne n'est jamais bloquée par la vérification anti-spam : la candidature est
 * enregistrée et marquée. Tant qu'elle n'est pas vérifiée, aucun e-mail automatique ne part vers
 * l'adresse saisie. Champ piège, fréquence, consentement et fichiers restent stricts.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RateLimitConfig } from "@/lib/rate-limit";

const m = vi.hoisted(() => ({
  verifier: vi.fn(),
  cadence: vi.fn(),
  creer: vi.fn(),
  consigner: vi.fn(),
  deja: vi.fn(),
  notify: vi.fn(),
  enqueue: vi.fn(),
  ranger: vi.fn(),
  leurre: vi.fn(),
  ip: vi.fn(),
  somme: vi.fn(),
  compter: vi.fn(),
}));

vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.cadence }));
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: m.verifier }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: m.ip }));
vi.mock("@/lib/prisma", () => {
  const tx = {
    jobApplication: { create: m.creer, updateMany: vi.fn(async () => ({ count: 1 })) },
    jobApplicationEvent: { create: m.consigner },
  };
  return {
    prisma: {
      ...tx,
      jobOffer: { findUnique: vi.fn(async () => null) },
      jobApplication: {
        ...tx.jobApplication,
        findUnique: m.deja,
        findMany: async () => [],
        aggregate: m.somme,
        count: m.compter,
      },
      emailLog: { findFirst: async () => null },
      $transaction: async (f: (t: unknown) => Promise<unknown>) => f(tx),
    },
  };
});
vi.mock("@/server/careers/cv-storage", () => ({
  storeCv: m.ranger,
  deleteCv: vi.fn(),
  CV_MAX_BYTES: 8 * 1024 * 1024,
  CV_ALLOWED_EXTENSIONS: [".pdf", ".doc", ".docx"] as const,
  CV_ALLOWED_MIME: ["application/pdf"] as const,
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (v: string) => `enc:${v}` }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "hash" }));
vi.mock("@/lib/security/honeypot-observable", () => ({ signalerHoneypot: m.leurre }));
vi.mock("@/server/notifications", () => ({ notify: m.notify }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueue }));
vi.mock("@/lib/consents", () => ({
  recordConsentEvent: async () => true,
  CONSENT_FORM_REFS: { jobApplication: "a", jobApplicationVivier: "b" },
}));
vi.mock("@/lib/admin-path", () => ({ adminPath: () => "/admin" }));

import { MARQUE_ANTISPAM } from "@/lib/careers/antispam-non-verifie";
import { submitJobApplicationAction } from "../actions";

function formulaire(champs: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const tous = {
    firstName: "Camille",
    lastName: "Essai",
    email: "camille@example.com",
    phone: "0600000001",
    consent: "true",
    locale: "fr",
    posteVise: "Monteur vidéo",
    ...champs,
  };
  for (const [k, v] of Object.entries(tous)) fd.set(k, v);
  return fd;
}
const envoyer = (fd = formulaire()) => submitJobApplicationAction({ ok: false, error: "" }, fd);
/** Fait refuser les seuls compteurs dont la clé contient `morceau`. */
const refuser = (morceau: string) =>
  m.cadence.mockImplementation(async (cle: string) => ({ allowed: !cle.includes(morceau) }));
const compteur = (morceau: string) =>
  m.cadence.mock.calls.find((c) => String(c[0]).includes(morceau))?.[1] as
    RateLimitConfig | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  m.verifier.mockResolvedValue(false);
  m.cadence.mockImplementation(async () => ({ allowed: true }));
  m.creer.mockResolvedValue({ id: "app-1", submittedAt: new Date() });
  m.consigner.mockResolvedValue({ id: "ev-1" });
  m.deja.mockResolvedValue(null);
  m.notify.mockResolvedValue({ ok: true });
  m.enqueue.mockResolvedValue(undefined);
  m.ranger.mockResolvedValue("/var/data/cv/x/CV.pdf");
  m.ip.mockResolvedValue("203.0.113.9");
  m.somme.mockResolvedValue({ _sum: { cvSizeBytes: 0 } });
  m.compter.mockResolvedValue(0);
});

describe("vérification anti-spam absente, refusée ou en panne", () => {
  it.each([
    ["sans jeton", {}, () => m.verifier.mockResolvedValue(false)],
    [
      "jeton refusé",
      { "cf-turnstile-response": "perime" },
      () => m.verifier.mockResolvedValue(false),
    ],
    ["vérification en erreur", {}, () => m.verifier.mockRejectedValue(new Error("x"))],
  ])("🔴 %s : la candidature est enregistrée et marquée", async (_nom, champs, preparer) => {
    preparer();
    expect(await envoyer(formulaire(champs as Record<string, string>))).toEqual({
      ok: true,
      applicationId: "app-1",
      antispamNonVerifie: true,
    });
    expect(m.creer).toHaveBeenCalledTimes(1);
    expect(m.consigner).toHaveBeenCalledTimes(1);
    expect(m.consigner.mock.calls[0]![0].data).toMatchObject({
      applicationId: "app-1",
      authorId: null,
      meta: MARQUE_ANTISPAM,
    });
  });

  it("🔴 aucun e-mail ne part vers l'adresse saisie", async () => {
    await envoyer();
    expect(m.creer).toHaveBeenCalledTimes(1);
    expect(m.enqueue).not.toHaveBeenCalled();
  });

  it("🔴 l'alerte interne dit « non vérifié », et s'arrête au-delà de son plafond", async () => {
    await envoyer();
    expect(m.notify.mock.calls[0]![0].payload).toMatchObject({ antispamNonVerifie: true });
    m.notify.mockClear();
    refuser(":alerte");
    expect((await envoyer()).ok).toBe(true);
    expect(m.creer).toHaveBeenCalledTimes(2);
    expect(m.notify).not.toHaveBeenCalled();
  });

  it("🔴 son compteur est à part, aussi large que celui d'un envoi vérifié (8 par heure)", async () => {
    await envoyer();
    const nonVerifie = compteur(":non-verifie:")!;
    m.cadence.mockClear();
    m.verifier.mockResolvedValue(true);
    await envoyer();
    const verifie = compteur(":accepted:")!;
    expect(compteur(":non-verifie:")).toBeUndefined();
    expect(nonVerifie).toEqual({ limit: 8, windowSec: 3600 });
    expect(verifie).toEqual({ limit: 8, windowSec: 3600 });
  });

  it("au-delà de cette limite : refus expliqué, rien n'est écrit", async () => {
    refuser(":non-verifie:");
    const r = await envoyer();
    expect(r).toMatchObject({ ok: false, error: expect.stringContaining("écrivez-nous") });
    expect(m.creer).not.toHaveBeenCalled();
    expect(m.ranger).not.toHaveBeenCalled();
  });

  it("un renvoi du même envoi est reconnu, et garde sa marque", async () => {
    m.deja.mockResolvedValue({ id: "app-1", events: [{ id: "ev-1" }] });
    m.verifier.mockResolvedValue(true);
    const fd = formulaire({ envoiId: "3f0c1c1e-8a55-4a0e-9d5b-0d7a3c1b2e4f" });
    expect(await envoyer(fd)).toEqual({
      ok: true,
      applicationId: "app-1",
      antispamNonVerifie: true,
    });
    expect(m.creer).not.toHaveBeenCalled();
  });
});

describe("ce qui reste strict sans vérification", () => {
  it("le champ piège : rien n'est enregistré", async () => {
    await envoyer(formulaire({ website: "http://robot" }));
    expect(m.leurre).toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("le consentement", async () => {
    expect((await envoyer(formulaire({ consent: "false" }))).ok).toBe(false);
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("le contrôle du fichier", async () => {
    const fd = formulaire();
    fd.set("cv", new File(["pas un pdf"], "cv.pdf", { type: "application/pdf" }));
    expect((await envoyer(fd)).ok).toBe(false);
    expect(m.creer).not.toHaveBeenCalled();
  });
});

it("vérification réussie : ni marque, ni différence, l'accusé part", async () => {
  m.verifier.mockResolvedValue(true);
  expect(await envoyer()).toEqual({ ok: true, applicationId: "app-1" });
  expect(m.consigner).not.toHaveBeenCalled();
  expect(m.enqueue.mock.calls.map((c) => c[0])).toEqual(["candidature-recue"]);
  expect(m.notify.mock.calls[0]![0].payload).not.toHaveProperty("antispamNonVerifie");
});

const avecCv = (champs: Record<string, string> = {}): FormData => {
  const fd = formulaire(champs);
  fd.set("cv", new File(["%PDF-1.4 essai"], "cv.pdf", { type: "application/pdf" }));
  return fd;
};
const clesDes = (morceau: string) =>
  m.cadence.mock.calls.map((c) => String(c[0])).filter((c) => c.includes(morceau));
const alertesVolume = () =>
  m.notify.mock.calls.filter((c) => c[0].category === "MONITORING_ALERT").length;

describe("un robot ne contourne pas la limite et ne remplit pas le disque", () => {
  it("🔴 IPv6 : deux adresses du même réseau /64 partagent les compteurs", async () => {
    m.ip.mockResolvedValue("2001:db8:1:2::1");
    await envoyer();
    m.ip.mockResolvedValue("2001:db8:1:2:ffff:aaaa:bbbb:cccc");
    await envoyer();
    for (const morceau of [":attempt:", ":non-verifie:"]) {
      const cles = clesDes(morceau);
      expect(cles).toHaveLength(2);
      expect(cles[0]).toBe(cles[1]);
    }
  });

  it("IPv4 : l'adresse exacte est gardée", async () => {
    await envoyer();
    expect(clesDes(":non-verifie:")).toEqual(["job-application:non-verifie:203.0.113.9"]);
  });

  it.each([
    ["le volume gardé", () => m.somme.mockResolvedValue({ _sum: { cvSizeBytes: 2 * 1024 ** 3 } })],
    ["les photos gardées", () => m.compter.mockResolvedValue(500)],
    ["le nombre de dépôts de l'heure", () => refuser("fichiers-antispam")],
  ])("🔴 %s au-delà du seuil : enregistrée SANS le fichier, et dit", async (_nom, preparer) => {
    preparer();
    expect(await envoyer(avecCv())).toEqual({
      ok: true,
      applicationId: "app-1",
      antispamNonVerifie: true,
      fichiersNonEnregistres: true,
    });
    expect(m.ranger).not.toHaveBeenCalled();
    expect(m.creer.mock.calls[0]![0].data).toMatchObject({
      cvStoragePath: null,
      cvOriginalName: null,
      cvSizeBytes: null,
    });
    expect(m.consigner.mock.calls[0]![0].data.meta).toMatchObject({ fichiersEcartes: true });
    expect(alertesVolume()).toBe(1);
  });

  it("🔴 au quart du seuil : le fichier est gardé, l'équipe est alertée", async () => {
    m.somme.mockResolvedValue({ _sum: { cvSizeBytes: 600 * 1024 ** 2 } });
    expect(await envoyer(avecCv())).not.toHaveProperty("fichiersNonEnregistres");
    expect(m.ranger).toHaveBeenCalledTimes(1);
    expect(alertesVolume()).toBe(1);
  });

  it("base muette sur le volume : le fichier est gardé", async () => {
    m.somme.mockRejectedValue(new Error("x"));
    await envoyer(avecCv());
    expect(m.ranger).toHaveBeenCalledTimes(1);
  });

  it("un envoi vérifié n'est jamais concerné", async () => {
    m.verifier.mockResolvedValue(true);
    m.somme.mockResolvedValue({ _sum: { cvSizeBytes: 9 * 1024 ** 3 } });
    await envoyer(avecCv());
    expect(m.ranger).toHaveBeenCalledTimes(1);
  });
});

it("🔴 plafond d'alertes atteint : une dernière dit que d'autres sont en attente", async () => {
  m.cadence.mockImplementation(async (cle: string) => ({
    allowed: cle !== "job-application:alerte-antispam",
  }));
  await envoyer();
  expect(m.notify).toHaveBeenCalledTimes(1);
  expect(m.notify.mock.calls[0]![0].payload).toMatchObject({ autresEnAttente: true });
});

it("🔴 double envoi simultané, le premier non vérifié : le second ne promet rien", async () => {
  m.verifier.mockResolvedValue(true);
  const envoiId = "3f0c1c1e-8a55-4a0e-9d5b-0d7a3c1b2e4f";
  // Rien à la première lecture ; la marque de l'autre envoi est là après le conflit.
  m.deja.mockResolvedValueOnce(null).mockResolvedValue({ id: envoiId, events: [{ meta: {} }] });
  m.creer.mockRejectedValue(Object.assign(new Error("doublon"), { code: "P2002" }));
  expect(await envoyer(formulaire({ envoiId }))).toEqual({
    ok: true,
    applicationId: envoiId,
    antispamNonVerifie: true,
  });
});
