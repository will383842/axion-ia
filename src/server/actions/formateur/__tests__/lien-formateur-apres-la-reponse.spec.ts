// @vitest-environment node
// Espace formateur. Adresse connue ou non : la réponse part avant tout travail, donc sa durée ne dit rien.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  taches: [] as Array<() => Promise<void>>,
  findUnique: vi.fn(),
  interrupteur: vi.fn(),
  creer: vi.fn(),
  enqueueEmail: vi.fn(),
  capturer: vi.fn(),
  message: vi.fn(),
  debit: vi.fn(),
}));
vi.mock("next/server", () => ({ after: (t: () => Promise<void>) => void m.taches.push(t) }));
vi.mock("@/lib/prisma", () => ({ prisma: { trainer: { findUnique: m.findUnique } } }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "127.0.0.1" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.debit }));
vi.mock("@/lib/observability/sentry-capture", () => ({
  capturerException: m.capturer,
  capturerMessage: m.message,
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueueEmail }));
vi.mock("@/server/formateur/magic-link", () => ({ createFormateurMagicLink: m.creer }));
vi.mock("@/server/formateur/cookie", () => ({ clearFormateurCookie: async () => undefined }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
// La vraie règle `accesFormateur` est jouée ; seul l'interrupteur est doublé.
vi.mock("@/server/qualiopi/formateurs-independants/interrupteur-allume", () => ({
  interrupteurAllume: m.interrupteur,
}));

import { sendFormateurMagicLinkAction } from "../auth.actions";

const ADRESSE = "personne@exemple-fictif.fr";
const FICHE = {
  id: "t1",
  prenom: "Camille",
  nom: "Exemple",
  actif: true,
  statut: "sous_traitant",
  finCollaborationAt: null as Date | null,
};
const CLOSE = { ...FICHE, actif: false, finCollaborationAt: new Date("2026-10-01T00:00:00Z") };
const demander = () => {
  const fd = new FormData();
  fd.set("email", ADRESSE);
  return sendFormateurMagicLinkAction(undefined, fd);
};
const jouerApres = async () => {
  for (const t of m.taches.splice(0)) await t();
};

describe("lien formateur : travail après la réponse", () => {
  const journal = vi.spyOn(console, "error").mockImplementation(() => undefined);

  beforeEach(() => {
    vi.clearAllMocks();
    m.taches.length = 0;
    m.debit.mockResolvedValue({ allowed: true });
    m.findUnique.mockResolvedValue(FICHE);
    m.interrupteur.mockResolvedValue(true);
    m.creer.mockResolvedValue("jeton");
    m.enqueueEmail.mockResolvedValue({ enqueued: true });
  });

  it("répond avant de chercher l'adresse, puis crée et envoie le lien", async () => {
    const reponse = await demander();
    expect(reponse.ok).toBe(true);
    expect(m.findUnique).not.toHaveBeenCalled();
    expect(m.creer).not.toHaveBeenCalled();
    expect(m.enqueueEmail).not.toHaveBeenCalled();

    await jouerApres();
    expect(m.creer).toHaveBeenCalledWith("t1", "127.0.0.1");
    expect(m.enqueueEmail.mock.calls).toEqual([
      [
        "formateur-magic-link",
        ADRESSE,
        "fr",
        { magicLink: expect.stringContaining("jeton"), prenom: "Camille", expiresInMin: 15 },
      ],
    ]);
  });

  it.each([
    ["indépendant, collaboration close, interrupteur allumé", CLOSE, true, 1],
    ["indépendant, collaboration close, interrupteur coupé", CLOSE, false, 0],
    ["salarié, collaboration close", { ...CLOSE, statut: "salarie" }, true, 0],
    ["fiche désactivée sans fin de collaboration", { ...FICHE, actif: false }, true, 0],
  ])("%s : %#", async (_cas, fiche, allume, envois) => {
    m.findUnique.mockResolvedValue(fiche);
    m.interrupteur.mockResolvedValue(allume);
    expect((await demander()).ok).toBe(true);
    await jouerApres();
    expect(m.creer).toHaveBeenCalledTimes(envois);
    expect(m.enqueueEmail).toHaveBeenCalledTimes(envois);
  });

  it("adresse inconnue : même réponse, même tâche programmée, aucun envoi", async () => {
    const connue = await demander();
    const nombre = m.taches.length;
    m.taches.length = 0;
    m.findUnique.mockResolvedValue(null);
    expect(await demander()).toEqual(connue);
    expect(m.taches).toHaveLength(nombre);
    await jouerApres();
    expect(m.creer).not.toHaveBeenCalled();
    expect(m.enqueueEmail).not.toHaveBeenCalled();
  });

  it("une erreur ne change pas la réponse, et laisse une trace sans l'adresse", async () => {
    m.enqueueEmail.mockRejectedValue(new Error(`file en panne pour ${ADRESSE}`));
    expect((await demander()).ok).toBe(true);
    await expect(jouerApres()).resolves.toBeUndefined();
    expect(m.capturer).toHaveBeenCalledTimes(1);
    expect(journal).toHaveBeenCalledTimes(1);
    expect(String(journal.mock.calls[0]?.[0])).not.toContain(ADRESSE);
  });

  it("un e-mail refusé par la file : journal et alerte, sans adresse ni lien ni jeton", async () => {
    m.enqueueEmail.mockResolvedValue({ enqueued: false });
    await demander();
    await jouerApres();
    expect(journal).toHaveBeenCalledWith(expect.stringContaining("e-mail non accepté"));
    expect(m.message).toHaveBeenCalledTimes(1);
    expect(m.message.mock.calls[0]?.[1]).toMatchObject({
      level: "warning",
      tags: { origine: "formateur:lien" },
      extra: { destinataireId: "t1" },
    });
    const traces = JSON.stringify([m.message.mock.calls, journal.mock.calls]);
    for (const secret of [ADRESSE, "jeton", "http"]) expect(traces).not.toContain(secret);
  });

  it("une adresse sur liste de suppression n'est pas une panne : aucune alerte", async () => {
    m.enqueueEmail.mockResolvedValue({ enqueued: false, retenu: "rebond_dur" });
    await demander();
    await jouerApres();
    expect(m.message).not.toHaveBeenCalled();
  });

  it("au-delà de la limite, rien n'est programmé", async () => {
    m.debit.mockResolvedValue({ allowed: false });
    expect((await demander()).ok).toBe(true);
    expect(m.taches).toHaveLength(0);
    // Une IP refusée ne consomme pas le quota de l'adresse visée.
    expect(m.debit).toHaveBeenCalledTimes(1);
    expect(m.debit.mock.calls[0]?.[0]).toBe("formateur:magic:ip:127.0.0.1");
  });

  it("adresse déjà trop demandée : même réponse, rien n'est programmé", async () => {
    m.debit.mockResolvedValueOnce({ allowed: true }).mockResolvedValueOnce({ allowed: false });
    expect((await demander()).ok).toBe(true);
    expect(m.debit.mock.calls[1]?.[0]).toBe(`formateur:magic:email:${ADRESSE}`);
    expect(m.taches).toHaveLength(0);
  });
});
