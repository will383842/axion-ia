/**
 * @vitest-environment node
 *
 * [B3a2] Actions de la console : administrateur d'abord, interrupteur ensuite, résultat → phrase.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  admin: vi.fn(),
  actif: vi.fn(),
  envoyer: vi.fn(),
  noter: vi.fn(),
  accord: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("@/server/equipe-garde", () => ({ exigerAdministrateur: m.admin }));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({
  maPageV2Active: m.actif,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-invitation", () => ({
  envoyerInvitationPage: m.envoyer,
  noterInvitationRang0: m.noter,
}));

import { demanderNouvelAccordAction, inviterACreerSaPageAction } from "../page-equipe-invitation";

const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.resetAllMocks();
  m.admin.mockResolvedValue({ userId: "u", role: "admin" });
  m.actif.mockResolvedValue(true);
  m.noter.mockResolvedValue(undefined);
});

describe("actions d'invitation à la page", () => {
  it("non-administrateur : refus, aucune lecture", async () => {
    m.admin.mockRejectedValue(new Error("forbidden"));
    for (const f of [inviterACreerSaPageAction, demanderNouvelAccordAction]) {
      const r = await f(ID);
      expect(r.ok).toBe(false);
    }
    expect(m.actif).not.toHaveBeenCalled();
    expect(m.envoyer).not.toHaveBeenCalled();
  });
  it("interrupteur éteint : « L'invitation n'est pas encore allumée. », rien n'est envoyé", async () => {
    m.actif.mockResolvedValue(false);
    expect(await inviterACreerSaPageAction(ID)).toEqual({
      ok: false,
      erreur: "L'invitation n'est pas encore allumée.",
    });
    expect(m.envoyer).not.toHaveBeenCalled();
  });
  it("identifiant invalide : refus avant tout envoi", async () => {
    expect((await inviterACreerSaPageAction("pas-un-uuid")).ok).toBe(false);
    expect(m.envoyer).not.toHaveBeenCalled();
  });
  it.each([
    [{ resultat: "envoye", jobId: "j" }, true, "Invitation envoyée."],
    [
      { resultat: "en-validation", jobId: "j" },
      true,
      "Invitation garée dans « E-mails à valider ».",
    ],
    [
      { resultat: "retenu", jobId: "j" },
      false,
      "Non envoyée : la personne s'est opposée aux sollicitations.",
    ],
    ["preavis", false, "Pas d'invitation pendant un préavis de résiliation."],
    ["refus", false, "Elle a indiqué ne pas souhaiter de page."],
    ["page_demandee", false, "Sa page est déjà demandée."],
    ["brouillon", false, "Elle a déjà commencé sa page."],
    ["non_signe", false, "Invitation impossible pour ce dossier."],
    [{ resultat: "indisponible", jobId: "j" }, false, "Invitation impossible pour ce dossier."],
  ])("résultat %j", async (res, ok, phrase) => {
    m.envoyer.mockResolvedValue(res);
    const r = await inviterACreerSaPageAction(ID);
    expect(r.ok).toBe(ok);
    expect(JSON.stringify(r)).toContain(phrase);
    expect(m.envoyer.mock.calls[0]![0]).toMatchObject({
      apporteurId: ID,
      variante: "invitation",
      rappel: 0,
    });
  });
  it("nouvel accord : variante accord_v2", async () => {
    m.envoyer.mockResolvedValue({ resultat: "envoye", jobId: "j" });
    await demanderNouvelAccordAction(ID);
    expect(m.envoyer.mock.calls[0]![0]).toMatchObject({ variante: "accord_v2", rappel: 0 });
  });
  it("[B3b] invitation envoyée : la ligne de rang 0 est écrite (source console, par l'administrateur)", async () => {
    m.envoyer.mockResolvedValue({ resultat: "envoye", jobId: "j" });
    await inviterACreerSaPageAction(ID);
    expect(m.noter).toHaveBeenCalledWith(
      expect.objectContaining({
        apporteurId: ID,
        source: "console",
        jobId: "j",
        resultat: "envoye",
        parId: "u",
      }),
    );
  });
});
