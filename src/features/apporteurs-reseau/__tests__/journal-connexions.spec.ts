import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const m = vi.hoisted(() => ({
  findFirst: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  findUnique: vi.fn(),
  limite: vi.fn(),
  signaler: vi.fn(),
  logs: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurConnexion: { findFirst: m.findFirst, create: m.create, update: m.update },
    apporteurReseau: { findUnique: m.findUnique },
    emailLog: { findMany: m.logs },
  },
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.limite }));
const retrait = vi.hoisted(() => vi.fn(async () => null as Date | null));
vi.mock("../retrait", () => ({ retraitDe: (...a: unknown[]) => retrait(...(a as [])) }));
vi.mock("../signaler", () => ({ signalerErreurReseau: m.signaler }));

import { jetonDossier } from "../jeton";
import { entreeDepuisEntetes, motifEchecLien, noterConnexion } from "../journal-connexions";

const ID = "11111111-1111-4111-8111-111111111111";
const IP = "203.0.113.77";
const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
const entree = {
  apporteurId: ID,
  evenement: "ouverture" as const,
  ip: IP,
  ua: UA,
  pays: "FR",
  ville: "Lyon",
  versionLien: 1,
};
const il_y_a = (min: number) => new Date(Date.now() - min * 60_000);

async function ligneExistante(minutes: number, surcharge: Record<string, unknown> = {}) {
  await noterConnexion(entree); // pour récupérer l'empreinte calculée
  const empreinte = m.create.mock.calls[0]![0].data.ipHash as string;
  m.create.mockClear();
  return {
    id: "ligne-1",
    evenement: "ouverture",
    debutAt: il_y_a(minutes),
    finAt: il_y_a(minutes),
    ipHash: empreinte,
    appareil: "telephone",
    systeme: "iOS",
    navigateur: "Safari",
    ...surcharge,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  m.findFirst.mockResolvedValue(null);
  m.create.mockResolvedValue({});
  m.update.mockResolvedValue({});
  m.limite.mockResolvedValue({ allowed: true });
});

describe("noterConnexion : création et regroupement", () => {
  it("crée une ligne pour une première ouverture", async () => {
    await noterConnexion(entree);
    expect(m.create).toHaveBeenCalledTimes(1);
    expect(m.create.mock.calls[0]![0].data).toMatchObject({
      apporteurId: ID,
      evenement: "ouverture",
      appareil: "telephone",
      systeme: "iOS",
      navigateur: "Safari",
      automatique: false,
      pays: "FR",
      ville: "Lyon",
    });
  });
  it("regroupe dans la visite à 29 minutes (nombre + 1, jamais de création)", async () => {
    m.findFirst.mockResolvedValue(await ligneExistante(29));
    await noterConnexion(entree);
    expect(m.create).not.toHaveBeenCalled();
    expect(m.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "ligne-1" },
        data: expect.objectContaining({ nombre: { increment: 1 } }),
      }),
    );
  });
  it("ne regroupe pas à 31 minutes", async () => {
    m.findFirst.mockResolvedValue(await ligneExistante(31));
    await noterConnexion(entree);
    expect(m.update).not.toHaveBeenCalled();
    expect(m.create).toHaveBeenCalledTimes(1);
  });
  it("ne regroupe pas avec un autre appareil", async () => {
    m.findFirst.mockResolvedValue(await ligneExistante(5, { appareil: "ordinateur" }));
    await noterConnexion(entree);
    expect(m.update).not.toHaveBeenCalled();
    expect(m.create).toHaveBeenCalledTimes(1);
  });
  it("regroupe les échecs (même événement, même IP)", async () => {
    const e = { ...entree, evenement: "echec_ancien_lien" as const };
    await noterConnexion(e);
    const empreinte = m.create.mock.calls[0]![0].data.ipHash as string;
    m.create.mockClear();
    m.findFirst.mockResolvedValue({
      id: "ech-1",
      evenement: "echec_ancien_lien",
      debutAt: il_y_a(3),
      finAt: null,
      ipHash: empreinte,
      appareil: "telephone",
      systeme: "iOS",
      navigateur: "Safari",
    });
    await noterConnexion(e);
    expect(m.update).toHaveBeenCalledTimes(1);
    expect(m.create).not.toHaveBeenCalled();
  });
});

describe("noterConnexion : plafond", () => {
  it("plafond atteint : aucune création, signalé", async () => {
    m.limite.mockResolvedValue({ allowed: false });
    await noterConnexion(entree);
    expect(m.create).not.toHaveBeenCalled();
    expect(m.signaler).toHaveBeenCalledTimes(1);
  });
  it("le plafond est 60/heure, par apporteur, et laisse passer sur panne Redis", async () => {
    await noterConnexion(entree);
    expect(m.limite).toHaveBeenCalledWith(`apporteur:journal:${ID}`, {
      limit: 60,
      windowSec: 3600,
      surPanne: "laisser-passer",
    });
  });
  it("le plafond ne vaut pas pour un regroupement", async () => {
    m.findFirst.mockResolvedValue(await ligneExistante(2));
    m.limite.mockClear();
    await noterConnexion(entree);
    expect(m.limite).not.toHaveBeenCalled();
  });
});

describe("noterConnexion : ne casse jamais la page", () => {
  it("Prisma qui lève : aucune exception, signalé", async () => {
    m.findFirst.mockRejectedValue(new Error("base en panne"));
    await expect(noterConnexion(entree)).resolves.toBeUndefined();
    expect(m.signaler).toHaveBeenCalledTimes(1);
  });
  it("création qui lève : aucune exception", async () => {
    m.create.mockRejectedValue(new Error("boum"));
    await expect(noterConnexion(entree)).resolves.toBeUndefined();
  });
  it("table absente (P2021) : aucune exception, rien à signaler", async () => {
    m.findFirst.mockRejectedValue(Object.assign(new Error("table absente"), { code: "P2021" }));
    await expect(noterConnexion(entree)).resolves.toBeUndefined();
    expect(m.signaler).not.toHaveBeenCalled();
  });
  it("identifiant qui n'est pas un UUID : aucune écriture", async () => {
    await noterConnexion({ ...entree, apporteurId: "pas-un-uuid" });
    expect(m.create).not.toHaveBeenCalled();
    expect(m.findFirst).not.toHaveBeenCalled();
  });
});

describe("noterConnexion : IP jamais en clair", () => {
  it("n'écrit ni l'IP, ni la chaîne brute du navigateur", async () => {
    await noterConnexion(entree);
    const data = m.create.mock.calls[0]![0].data;
    const tout = JSON.stringify(data);
    expect(tout).not.toContain(IP);
    expect(tout).not.toContain("203.0.113");
    expect(tout).not.toContain("Mozilla");
    expect(data.ipHash).toMatch(/^[0-9a-f]{16}$/);
    expect(data).not.toHaveProperty("ip");
    expect(data).not.toHaveProperty("ua");
  });
  it("la recherche d'une visite à regrouper n'emploie pas non plus l'IP en clair", async () => {
    await noterConnexion(entree);
    expect(JSON.stringify(m.findFirst.mock.calls[0]![0])).not.toContain(IP);
  });
  it("ville tronquée à 80 caractères, pays invalide écarté", async () => {
    await noterConnexion({ ...entree, ville: "V".repeat(200), pays: "XX" });
    const data = m.create.mock.calls[0]![0].data;
    expect(data.ville).toHaveLength(80);
    expect(data.pays).toBeNull();
  });
});

describe("motifEchecLien", () => {
  it("identifiant inconnu ou mal formé : null, aucune ligne", async () => {
    expect(await motifEchecLien("pas-un-uuid", "x".repeat(43))).toBeNull();
    m.findUnique.mockResolvedValue(null);
    expect(await motifEchecLien(ID, "x".repeat(43))).toBeNull();
    expect(m.create).not.toHaveBeenCalled();
  });
  it("jeton de la version précédente : echec_ancien_lien avec la version trouvée", async () => {
    m.findUnique.mockResolvedValue({ versionLien: 4 });
    const ancien = jetonDossier(ID, 3);
    expect(ancien).not.toBeNull();
    expect(await motifEchecLien(ID, ancien!)).toEqual({
      evenement: "echec_ancien_lien",
      versionLien: 3,
    });
  });
  it("jeton quelconque : echec_lien_invalide", async () => {
    m.findUnique.mockResolvedValue({ versionLien: 4 });
    expect(await motifEchecLien(ID, "x".repeat(43))).toEqual({
      evenement: "echec_lien_invalide",
      versionLien: null,
    });
  });
  it("jeton de la version courante : ce n'est pas un échec", async () => {
    m.findUnique.mockResolvedValue({ versionLien: 4 });
    expect(await motifEchecLien(ID, jetonDossier(ID, 4)!)).toBeNull();
  });
  it("au-delà de 20 versions en arrière : lien invalide", async () => {
    m.findUnique.mockResolvedValue({ versionLien: 30 });
    expect((await motifEchecLien(ID, jetonDossier(ID, 5)!))?.evenement).toBe("echec_lien_invalide");
  });
});

describe("motifEchecLien : lien expiré", () => {
  const fiche = (o: Record<string, unknown> = {}) => ({
    versionLien: 4,
    statut: "dossier_en_cours",
    signeParApporteurAt: null,
    submissionId: null,
    creeAt: new Date(Date.now() - 90 * 86_400_000),
    ...o,
  });
  it("jeton valide, dossier en cours, plus de 30 jours : echec_lien_expire", async () => {
    m.findUnique.mockResolvedValue(fiche());
    m.logs.mockResolvedValue([]);
    expect(await motifEchecLien(ID, jetonDossier(ID, 4)!)).toEqual({
      evenement: "echec_lien_expire",
      versionLien: 4,
    });
  });
  it("fiche retirée du réseau + expirée : aucune ligne « lien expiré »", async () => {
    m.findUnique.mockResolvedValue(fiche());
    m.logs.mockResolvedValue([]);
    retrait.mockResolvedValueOnce(new Date());
    expect(await motifEchecLien(ID, jetonDossier(ID, 4)!)).toBeNull();
  });
  it("jeton valide, dossier signé : pas un échec", async () => {
    m.findUnique.mockResolvedValue(fiche({ statut: "signe", signeParApporteurAt: new Date() }));
    expect(await motifEchecLien(ID, jetonDossier(ID, 4)!)).toBeNull();
  });
  it("jeton falsifié sur un dossier expiré : lien invalide, jamais « expiré »", async () => {
    m.findUnique.mockResolvedValue(fiche());
    expect((await motifEchecLien(ID, "x".repeat(43)))?.evenement).toBe("echec_lien_invalide");
  });
});

describe("entreeDepuisEntetes", () => {
  const h = (o: Record<string, string>) => ({ get: (k: string) => o[k.toLowerCase()] ?? null });
  it("hors relais Cloudflare, les en-têtes cf-* sont ignorés", () => {
    const r = entreeDepuisEntetes(
      h({
        "x-real-ip": "198.51.100.9",
        "cf-ipcountry": "FR",
        "cf-ipcity": "Paris",
        "user-agent": UA,
      }),
    );
    expect(r.pays).toBeNull();
    expect(r.ville).toBeNull();
    expect(r.ua).toBe(UA);
  });
  it("derrière Cloudflare : pays et ville lus, ville décodée et limitée à 80", () => {
    const r = entreeDepuisEntetes(
      h({
        "x-real-ip": "173.245.48.1",
        "cf-connecting-ip": IP,
        "cf-ipcountry": "fr",
        "cf-ipcity": "Saint-%C3%89tienne",
      }),
    );
    expect(r.ip).toBe(IP);
    expect(r.pays).toBe("FR");
    expect(r.ville).toBe("Saint-Étienne");
    const longue = entreeDepuisEntetes(
      h({ "x-real-ip": "173.245.48.1", "cf-ipcity": "a".repeat(300) }),
    );
    expect(longue.ville).toHaveLength(80);
  });
});

describe("aucune suppression de ligne (on ne purge pas les personnes)", () => {
  it("le module d'écriture n'appelle ni delete ni deleteMany", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/features/apporteurs-reseau/journal-connexions.ts", "utf8");
    expect(src).not.toMatch(/\.(deleteMany|delete)\s*\(/);
  });
});
