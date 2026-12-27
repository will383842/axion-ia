import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  charger: vi.fn(),
  refus: vi.fn(),
  appliquer: vi.fn(),
  signalements: vi.fn(),
  dejaEnvoye: vi.fn(),
  opposition: vi.fn(),
  count: vi.fn(),
  creer: vi.fn(),
  ajouter: vi.fn(),
  telegram: vi.fn(),
  retrait: vi.fn(),
  reception: vi.fn(async (_id: string): Promise<Date | null> => null),
}));

vi.mock("../reponse-presentation", () => ({
  chargerDonneesEnvoi: m.charger,
  refusBienRecu: m.refus,
  appliquerReponse: m.appliquer,
}));
vi.mock("../signalements-presentation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../signalements-presentation")>()),
  lireSignalements: m.signalements,
}));
vi.mock("../reception-appel", () => ({ lireReceptionAppel: m.reception }));
vi.mock("../etablissement-presentation", () => ({
  lireEtablissements: async () => new Map([["p1", { siret: null, entreprise: false, exclus: [] }]]),
}));
vi.mock("../fenetre-page", () => ({ lireFenetrePage: async () => null }));
vi.mock("../commissions", () => ({ dejaEnvoye: m.dejaEnvoye }));
vi.mock("../opposition-adresse", () => ({ adresseEnOpposition: m.opposition }));
vi.mock("../retrait", () => ({ retraitDe: m.retrait }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    activityLog: { count: m.count, create: m.creer },
    presentationEntreprise: { updateMany: vi.fn(async () => ({ count: 1 })) },
  },
}));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/admin/${p}` }));
vi.mock("@/lib/site-url", () => ({ SITE_URL: "https://exemple.test" }));
vi.mock("@/server/queue/queues", () => ({ apporteurCronsQueue: { add: m.ajouter } }));
vi.mock("@/server/notifications/channels/telegram", () => ({ sendTelegramRaw: m.telegram }));
vi.mock("@/server/notifications/dedup", () => ({
  isDuplicate: async () => false,
  libererDedup: async () => undefined,
}));
vi.mock("@/server/notifications/personne", () => ({ prenomEtInitiale: () => "Claire D." }));
vi.mock("@/server/notifications/routing", () => ({
  resolveTelegramTarget: () => ({ chatId: "1", botToken: "t" }),
}));

import {
  debutJourParis,
  jobIdContactAuto,
  passerContactAuto,
  programmerContactAuto,
} from "../contact-auto";

const MAINTENANT = new Date("2026-12-10T10:00:00Z");

function donnees(sur: Record<string, unknown> = {}) {
  return {
    statut: "reservee",
    contactEnvoyeAt: null,
    siren: "123456789",
    apporteurSiren: "987654321",
    regle: "rendez_vous",
    presentation: {
      id: "p1",
      denomination: "Boulangerie Test",
      recueAt: MAINTENANT,
      personneNom: "Marie Martin",
      personneEmail: "marie@exemple.test",
    },
    apporteur: { id: "a1", prenom: "Claire", nom: "Durand", email: "claire@exemple.test" },
    ...sur,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.APPORTEURS_CONTACT_AUTO = "true";
  m.charger.mockResolvedValue(donnees());
  m.refus.mockResolvedValue(null);
  m.appliquer.mockResolvedValue({ ok: true, message: "ok" });
  m.signalements.mockResolvedValue([]);
  m.dejaEnvoye.mockResolvedValue(false);
  m.opposition.mockResolvedValue(false);
  m.retrait.mockResolvedValue(null);
  m.count.mockResolvedValue(0);
  m.creer.mockResolvedValue({});
  m.telegram.mockResolvedValue(true);
});

const aucunEmailEntreprise = () =>
  expect(m.appliquer.mock.calls.filter((c) => c[1] === "bien_recu")).toHaveLength(0);

describe("envoi automatique « m'a parlé de vous »", () => {
  it("envoie une fois, par le texte par défaut, et trace l'acteur système", async () => {
    expect(await passerContactAuto("p1", MAINTENANT)).toBe("envoye");
    expect(m.appliquer).toHaveBeenCalledTimes(1);
    expect(m.appliquer.mock.calls[0]![1]).toBe("bien_recu");
    // Aucun texte réécrit à la console.
    expect(m.appliquer.mock.calls[0]![2]).toEqual({ civilite: "", nomFamille: "" });
    expect(m.creer.mock.calls[0]![0].data).toMatchObject({
      adminUserId: null,
      changes: { acteur: "systeme", presentationId: "p1" },
    });
  });

  it("interrupteur éteint (absent, « TRUE », « 1 ») : rien ne part, aucune tâche posée", async () => {
    for (const v of [undefined, "TRUE", "1", " true"]) {
      if (v === undefined) delete process.env.APPORTEURS_CONTACT_AUTO;
      else process.env.APPORTEURS_CONTACT_AUTO = v;
      expect(await passerContactAuto("p1", MAINTENANT)).toBe("eteint");
      expect(await programmerContactAuto("p1")).toBe(false);
    }
    expect(m.appliquer).not.toHaveBeenCalled();
    expect(m.ajouter).not.toHaveBeenCalled();
  });

  it("une seule fois par déclaration (rejeu) : ligne déjà prise ou e-mail déjà parti", async () => {
    m.charger.mockResolvedValue(donnees({ contactEnvoyeAt: MAINTENANT }));
    expect(await passerContactAuto("p1", MAINTENANT)).toBe("deja");
    m.charger.mockResolvedValue(donnees());
    m.dejaEnvoye.mockResolvedValue(true);
    expect(await passerContactAuto("p1", MAINTENANT)).toBe("deja");
    aucunEmailEntreprise();
    expect(m.appliquer).not.toHaveBeenCalled();
  });

  it("contrat 2.6 inchangé : rien ne part", async () => {
    m.charger.mockResolvedValue(donnees({ regle: null }));
    expect(await passerContactAuto("p1", MAINTENANT)).toBe("regle-2-6");
    expect(m.appliquer).not.toHaveBeenCalled();
    // ni tâche posée
    expect(await programmerContactAuto("p1")).toBe(false);
    expect(m.ajouter).not.toHaveBeenCalled();
  });

  it("déclaration déjà répondue (statut autre que reservee) : rien", async () => {
    m.charger.mockResolvedValue(donnees({ statut: "deja_connue" }));
    expect(await passerContactAuto("p1", MAINTENANT)).toBe("deja");
    expect(m.appliquer).not.toHaveBeenCalled();
  });

  it("indisponibilité (art. 3.5) : « Pas disponible » sans clic, jamais d'e-mail à l'entreprise", async () => {
    m.refus.mockResolvedValue("Cette entreprise est déjà attribuée à un autre apporteur");
    expect(await passerContactAuto("p1", MAINTENANT)).toBe("non-disponible");
    expect(m.appliquer).toHaveBeenCalledTimes(1);
    expect(m.appliquer.mock.calls[0]![1]).toBe("pas_disponible");
    aucunEmailEntreprise();
    expect(m.creer).not.toHaveBeenCalled();
  });

  it("déjà cliente : « Déjà connue » automatique, Telegram avec « Rendre disponible », aucun e-mail à l'entreprise", async () => {
    m.signalements.mockResolvedValue([{ type: "facture_recente", nombre: 1 }]);
    expect(await passerContactAuto("p1", MAINTENANT, "https://exemple.test/admin")).toBe(
      "deja-cliente",
    );
    expect(m.appliquer.mock.calls.map((c) => c[1])).toEqual(["deja_connue"]);
    // B4 : la trace d'écartement automatique, seule à autoriser « Rendre disponible ».
    expect(m.creer.mock.calls.map((c) => c[0].data)).toContainEqual(
      expect.objectContaining({
        action: "apporteur_reseau.contact_auto_deja_cliente",
        targetType: "presentation_entreprise",
        targetId: "p1",
      }),
    );
    const t = m.telegram.mock.calls[0]![0];
    expect(t.boutons).toEqual([{ texte: "Rendre disponible", url: "https://exemple.test/admin" }]);
    expect(t.text).not.toContain("marie@exemple.test");
    expect(t.text).not.toContain("!");
  });

  it("devis signé non facturé et devis récent comptent aussi comme déjà cliente", async () => {
    for (const s of [
      { type: "devis_signe_non_facture", nombre: 1 },
      { type: "devis_recent", nombre: 2 },
    ]) {
      m.appliquer.mockClear();
      m.signalements.mockResolvedValue([s]);
      expect(await passerContactAuto("p1", MAINTENANT)).toBe("deja-cliente");
      expect(m.appliquer.mock.calls[0]![1]).toBe("deja_connue");
    }
  });

  it("autre signalement (déjà présentée, inopposable) : rien ne part, Will tranche", async () => {
    for (const s of [
      { type: "deja_presentee", apporteur: "X", statut: "reservee", jusquAu: null },
      { type: "facture_recente", nombre: 1, posterieureA: MAINTENANT },
      { type: "devis_signe_non_facture", nombre: 1, soldeAnnule: true },
    ]) {
      m.signalements.mockResolvedValue([s]);
      expect(await passerContactAuto("p1", MAINTENANT)).toBe("signalement");
    }
    expect(m.appliquer).not.toHaveBeenCalled();
  });

  it("demande d'appel : un devis, une commande signée ou une facture POSTÉRIEURS à la réception ne font pas « déjà connue »", async () => {
    const recue = new Date("2026-12-08T09:00:00Z");
    m.reception.mockResolvedValue(recue);
    for (const s of [
      { type: "devis_signe_non_facture", nombre: 1, demandeRecueLe: recue },
      { type: "devis_recent", nombre: 1, demandeRecueLe: recue },
      { type: "facture_recente", nombre: 1, demandeRecueLe: recue },
    ]) {
      m.signalements.mockResolvedValue([s]);
      expect(await passerContactAuto("p1", MAINTENANT)).toBe("signalement");
    }
    expect(m.appliquer).not.toHaveBeenCalled();
    // La date de réception est passée à la lecture des signalements.
    expect(m.signalements.mock.calls[0]![5]).toEqual({ recueAt: recue });
    m.reception.mockResolvedValue(null);
  });

  it("demande d'appel : un élément ANTÉRIEUR reste « déjà connue », même avec un élément postérieur", async () => {
    const recue = new Date("2026-12-08T09:00:00Z");
    m.reception.mockResolvedValue(recue);
    m.signalements.mockResolvedValue([
      { type: "devis_signe_non_facture", nombre: 1 },
      { type: "devis_recent", nombre: 1, demandeRecueLe: recue },
    ]);
    expect(await passerContactAuto("p1", MAINTENANT)).toBe("deja-cliente");
    expect(m.appliquer.mock.calls[0]![1]).toBe("deja_connue");
    m.reception.mockResolvedValue(null);
  });

  it("présentation sans demande d'appel : aucune date passée (comportement inchangé)", async () => {
    m.signalements.mockResolvedValue([]);
    await passerContactAuto("p1", MAINTENANT);
    expect(m.signalements.mock.calls[0]![5]).toBeUndefined();
  });

  it("la décision ne demande jamais l'indication « déjà cliente » de la console (aucune option)", async () => {
    await passerContactAuto("p1", MAINTENANT);
    expect(m.signalements.mock.calls[0]![6]).toBeUndefined();
  });

  it("adresse au registre d'opposition : rien ne part", async () => {
    m.opposition.mockResolvedValue(true);
    expect(await passerContactAuto("p1", MAINTENANT)).toBe("opposition");
    expect(m.appliquer).not.toHaveBeenCalled();
    expect(m.opposition).toHaveBeenCalledWith("marie@exemple.test");
  });

  it("lissage : 10 par jour et par apporteur, le 11e est reporté au lendemain, jamais perdu", async () => {
    m.count.mockResolvedValue(9);
    expect(await passerContactAuto("p1", MAINTENANT)).toBe("envoye");
    m.appliquer.mockClear();
    m.count.mockResolvedValue(10);
    expect(await passerContactAuto("p1", MAINTENANT)).toBe("reporte");
    expect(m.appliquer).not.toHaveBeenCalled();
    const [nom, charge, options] = m.ajouter.mock.calls[0]!;
    expect(nom).toBe("contact-auto");
    expect(charge.presentationId).toBe("p1");
    // Autre jobId que celui de la 1re tâche (déjà terminée), et lendemain matin (Paris).
    expect(options.jobId).toBe(`${jobIdContactAuto("p1")}-2026-12-11`);
    expect(new Date(MAINTENANT.getTime() + options.delay).toISOString()).toBe(
      "2026-12-11T08:00:00.000Z",
    );
  });

  it("pose la tâche différée de 2 h avec un jobId stable", async () => {
    expect(await programmerContactAuto("p1")).toBe(true);
    const [nom, charge, options] = m.ajouter.mock.calls[0]!;
    expect(nom).toBe("contact-auto");
    expect(charge).toEqual({ type: "contact-auto", presentationId: "p1" });
    expect(options).toEqual({ jobId: "contact-auto-p1", delay: 2 * 3600 * 1000 });
  });

  it("le jour se compte à l'heure de Paris", () => {
    expect(debutJourParis(new Date("2026-12-10T10:00:00Z")).toISOString()).toBe(
      "2026-12-09T23:00:00.000Z",
    );
    expect(debutJourParis(new Date("2026-07-10T10:00:00Z")).toISOString()).toBe(
      "2026-07-09T22:00:00.000Z",
    );
  });

  describe("dossiers d'essai (B1)", () => {
    const presentation = (sur: Record<string, unknown>) => ({
      id: "p1",
      denomination: "Boulangerie Test",
      recueAt: MAINTENANT,
      personneNom: "Marie Martin",
      personneEmail: "marie@exemple.test",
      ...sur,
    });
    it.each([
      ["SIREN de l'apporteur", { apporteurSiren: "108018631" }],
      ["SIREN de la déclaration", { siren: "108 018 631" }],
      ["dénomination ESSAI", { presentation: presentation({ denomination: "Boulangerie essai" }) }],
      ["nom ESSAI", { presentation: presentation({ personneNom: "Jean ESSAI" }) }],
      ["adresse +essai", { presentation: presentation({ personneEmail: "x+Essai@exemple.test" }) }],
    ])("%s : rien ne part, rien n'est posé", async (_n, sur) => {
      m.charger.mockResolvedValue(donnees(sur));
      expect(await passerContactAuto("p1", MAINTENANT)).toBe("essai");
      expect(m.appliquer).not.toHaveBeenCalled();
      expect(m.creer).not.toHaveBeenCalled();
      expect(m.telegram).not.toHaveBeenCalled();
      expect(await programmerContactAuto("p1")).toBe(false);
      expect(m.ajouter).not.toHaveBeenCalled();
    });
  });

  it("apporteur retiré du réseau entre la déclaration et l'envoi : rien ne part (B2)", async () => {
    m.retrait.mockResolvedValue(new Date("2026-12-10T08:00:00Z"));
    expect(await passerContactAuto("p1", MAINTENANT)).toBe("retire");
    expect(m.retrait).toHaveBeenCalledWith("a1");
    expect(m.appliquer).not.toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
  });
});
