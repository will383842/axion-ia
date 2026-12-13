// Les actions de la console : droits, confirmation, idempotence, journal sans donnée personnelle.

import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => vi.fn());
vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));

const activityCreate = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({
  prisma: { activityLog: { create: (...a: unknown[]) => activityCreate(...a) } },
}));

const apercuMasque = vi.hoisted(() => vi.fn());
vi.mock("@/features/apporteurs-reseau/apercu-masque", () => ({
  apercuMasque: (...a: unknown[]) => apercuMasque(...a),
}));

const moteur = vi.hoisted(() => ({
  preparer: vi.fn(),
  envoyer: vi.fn(),
}));
vi.mock("../apres-echange", () => ({
  MOT_PERSONNEL_MAX_APRES_ECHANGE: 800,
  preparerApresEchange: (...a: unknown[]) => moteur.preparer(...a),
  envoyerApresEchange: (...a: unknown[]) => moteur.envoyer(...a),
}));

import { apercuApresEchangeAction, envoyerApresEchangeAction } from "../apres-echange-actions";

const ID = "11111111-1111-4111-8111-111111111111";
const PREP_OK = {
  ok: true,
  fiche: { id: ID, contactEmailHash: "h:x" },
  envoi: {
    gabarit: "apporteur-apres-echange",
    destinataire: "camille@exemple.fr",
    locale: "fr",
    payload: {
      contactName: "Camille Martin",
      piecesJointes: ["rejoindre-le-reseau"],
      motPersonnel: "Merci",
    },
    attachments: [
      {
        filename: "Axion-IA.com-Rejoindre-le-reseau.pdf",
        r2Key: "documents-apporteurs/generes/x-0123456789ab.pdf",
        contentType: "application/pdf",
        facultative: true,
      },
      {
        filename: "Fiche-des-commissions-Axion-IA.pdf",
        r2Key: "documents-apporteurs/fiche-des-commissions.pdf",
        contentType: "application/pdf",
        facultative: true,
      },
    ],
  },
  avertissement: null,
  manques: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  auth.mockResolvedValue({ user: { id: "adm-1", role: "super_admin" } });
  moteur.preparer.mockResolvedValue(PREP_OK);
  moteur.envoyer.mockResolvedValue({ statut: "envoye" });
  apercuMasque.mockResolvedValue({
    sujet: "S",
    html: "<p>x</p>",
    destinataire: "camille@exemple.fr",
    apercu: {},
  });
});

describe("droits", () => {
  it("session absente ou rôle sans droit : refus, rien préparé", async () => {
    auth.mockResolvedValue(null);
    expect(await apercuApresEchangeAction({ submissionId: ID })).toMatchObject({ ok: false });
    auth.mockResolvedValue({ user: { id: "e", role: "editor" } });
    expect(await apercuApresEchangeAction({ submissionId: ID })).toMatchObject({ ok: false });
    expect(await envoyerApresEchangeAction({ submissionId: ID, confirmer: true })).toMatchObject({
      ok: false,
    });
    expect(moteur.preparer).not.toHaveBeenCalled();
    expect(moteur.envoyer).not.toHaveBeenCalled();
  });

  it("identifiant invalide ou mot personnel trop long : refus", async () => {
    expect(await apercuApresEchangeAction({ submissionId: "pas-un-uuid" })).toMatchObject({
      ok: false,
    });
    expect(
      await envoyerApresEchangeAction({
        submissionId: ID,
        motPersonnel: "x".repeat(801),
        confirmer: true,
      }),
    ).toMatchObject({ ok: false });
    expect(moteur.preparer).not.toHaveBeenCalled();
  });
});

describe("aperçu", () => {
  it("n'envoie rien, ne dépose rien, n'écrit rien", async () => {
    const r = await apercuApresEchangeAction({ submissionId: ID, motPersonnel: "Merci" });
    expect(r).toMatchObject({
      ok: true,
      piecesFabriquees: ["Axion-IA.com-Rejoindre-le-reseau.pdf"],
    });
    expect(moteur.preparer).toHaveBeenCalledWith(expect.objectContaining({ pourEnvoi: false }));
    expect(moteur.envoyer).not.toHaveBeenCalled();
    expect(activityCreate).not.toHaveBeenCalled();
  });

  it("un refus du moteur remonte tel quel", async () => {
    moteur.preparer.mockResolvedValue({ ok: false, message: "Déjà envoyé le 08/12" });
    expect(await apercuApresEchangeAction({ submissionId: ID })).toEqual({
      ok: false,
      message: "Déjà envoyé le 08/12",
    });
  });
});

describe("envoi", () => {
  it("rien ne part sans confirmation", async () => {
    expect(await envoyerApresEchangeAction({ submissionId: ID })).toMatchObject({ ok: false });
    expect(await envoyerApresEchangeAction({ submissionId: ID, confirmer: false })).toMatchObject({
      ok: false,
    });
    expect(moteur.envoyer).not.toHaveBeenCalled();
  });

  it("confirmé : part, avec dépôt R2 (pourEnvoi), et journal SANS donnée personnelle", async () => {
    const r = await envoyerApresEchangeAction({
      submissionId: ID,
      motPersonnel: "Merci",
      confirmer: true,
    });
    expect(r).toEqual({ ok: true, message: "L'e-mail est parti." });
    expect(moteur.preparer).toHaveBeenCalledWith(expect.objectContaining({ pourEnvoi: true }));
    expect(activityCreate).toHaveBeenCalledTimes(1);
    const data = activityCreate.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      adminUserId: "adm-1",
      action: "apporteur.apres_echange_envoye",
      targetType: "submission",
      targetId: ID,
    });
    const brut = JSON.stringify(data);
    expect(brut).not.toContain("camille");
    expect(brut).not.toContain("Camille");
    expect(brut).not.toContain("Merci");
    expect(brut).not.toContain("@");
  });

  it("idempotence : le second clic est refusé par le moteur (« Déjà envoyé »), aucun nouvel envoi", async () => {
    await envoyerApresEchangeAction({ submissionId: ID, confirmer: true });
    moteur.preparer.mockResolvedValue({
      ok: false,
      message: "Déjà envoyé le 10/12 (ou en attente de validation) : il ne sera pas renvoyé.",
    });
    const r = await envoyerApresEchangeAction({ submissionId: ID, confirmer: true });
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining("Déjà envoyé") });
    expect(moteur.envoyer).toHaveBeenCalledTimes(1);
  });

  it("une pièce absente : l'e-mail part quand même, et la console le dit", async () => {
    moteur.preparer.mockResolvedValue({ ...PREP_OK, manques: ["la fiche Loi IA"] });
    const r = await envoyerApresEchangeAction({ submissionId: ID, confirmer: true });
    expect(r).toMatchObject({ ok: true });
    expect(r.message).toContain("la fiche Loi IA");
    expect(moteur.envoyer).toHaveBeenCalledTimes(1);
  });

  it("adresse retenue ou file en panne : « PAS parti », aucun journal", async () => {
    moteur.envoyer.mockResolvedValue({ statut: "retenu" });
    expect(await envoyerApresEchangeAction({ submissionId: ID, confirmer: true })).toMatchObject({
      ok: false,
    });
    moteur.envoyer.mockResolvedValue({ statut: "file-indisponible" });
    expect(await envoyerApresEchangeAction({ submissionId: ID, confirmer: true })).toMatchObject({
      ok: false,
    });
    expect(activityCreate).not.toHaveBeenCalled();
  });

  it("en validation : succès, message dédié", async () => {
    moteur.envoyer.mockResolvedValue({ statut: "en-validation" });
    const r = await envoyerApresEchangeAction({ submissionId: ID, confirmer: true });
    expect(r).toMatchObject({ ok: true, message: expect.stringContaining("Envois à valider") });
  });

  it("panne inattendue : message neutre, pas d'exception", async () => {
    moteur.preparer.mockRejectedValue(new Error("base en panne"));
    const r = await envoyerApresEchangeAction({ submissionId: ID, confirmer: true });
    expect(r).toMatchObject({ ok: false });
  });
});
