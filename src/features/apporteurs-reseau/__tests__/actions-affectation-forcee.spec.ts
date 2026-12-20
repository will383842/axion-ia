// [E10b] Affectation forcée : l'écran de Will. super_admin SEUL ; motif obligatoire ; le refus
// « autre occupant » s'affiche tel quel, sans confirmation possible (Q1 tranchée, décision n° 60).
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  auth: vi.fn(),
  affecterDeForce: vi.fn(),
  revalidatePath: vi.fn(),
  capture: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: () => h.auth() }));
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => h.revalidatePath(...a) }));
vi.mock("@sentry/nextjs", () => ({ captureException: (...a: unknown[]) => h.capture(...a) }));
vi.mock("../affectation-forcee", () => ({
  affecterDeForce: (...a: unknown[]) => h.affecterDeForce(...a),
}));

import { affecterDeForceAction } from "../actions-affectation-forcee";

const APP = "11111111-1111-4111-8111-111111111111";
const DEM = "22222222-2222-4222-8222-222222222222";
const SIRET = "73282932000074";
const MOTIF = "Visio tenue avec Will, la commande est confirmée.";

function formulaire(o: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const base: Record<string, string> = {
    apporteurId: APP,
    siret: SIRET,
    motif: MOTIF,
    personneNom: "Camille Martin",
    personneEmail: "camille@exemple.fr",
    ...o,
  };
  for (const [k, v] of Object.entries(base)) if (v !== "") fd.set(k, v);
  return fd;
}
const initial = { etat: "initial" } as const;
const connecteComme = (role: string) => h.auth.mockResolvedValue({ user: { id: "admin-1", role } });

beforeEach(() => {
  vi.clearAllMocks();
  connecteComme("super_admin");
  h.affecterDeForce.mockResolvedValue({ ok: true, presentationId: "p1" });
});

describe("droits : super_admin seulement", () => {
  it.each(["admin", "responsable_qualite", "secretaire", "editor", "reader", ""])(
    "le rôle « %s » est refusé, rien n'est appelé",
    async (role) => {
      connecteComme(role);
      const r = await affecterDeForceAction(initial, formulaire());
      expect(r.etat).toBe("erreur");
      expect(h.affecterDeForce).not.toHaveBeenCalled();
    },
  );
  it("sans session : refus", async () => {
    h.auth.mockResolvedValue(null);
    const r = await affecterDeForceAction(initial, formulaire());
    expect(r).toEqual({ etat: "erreur", message: "Session expirée : reconnectez-vous." });
    expect(h.affecterDeForce).not.toHaveBeenCalled();
  });
});

describe("saisie", () => {
  it("motif vide : refus, rien n'est appelé", async () => {
    const r = await affecterDeForceAction(initial, formulaire({ motif: "   " }));
    expect(r).toEqual({ etat: "erreur", message: "Le motif est obligatoire." });
    expect(h.affecterDeForce).not.toHaveBeenCalled();
  });
  it("collaborateur invalide : refus", async () => {
    const r = await affecterDeForceAction(initial, formulaire({ apporteurId: "x" }));
    expect(r.etat).toBe("erreur");
    expect(h.affecterDeForce).not.toHaveBeenCalled();
  });
  it("demande invalide : refus", async () => {
    const r = await affecterDeForceAction(initial, formulaire({ demandeId: "pas-un-uuid" }));
    expect(r.etat).toBe("erreur");
    expect(h.affecterDeForce).not.toHaveBeenCalled();
  });
});

describe("appel du cœur E10a", () => {
  it("transmet l'identifiant de l'administrateur, jamais un nom, et AUCUNE confirmation d'autre occupant", async () => {
    const r = await affecterDeForceAction(initial, formulaire());
    expect(r.etat).toBe("ok");
    expect(h.affecterDeForce).toHaveBeenCalledTimes(1);
    const e = h.affecterDeForce.mock.calls[0]![0] as Record<string, unknown>;
    expect(e).toMatchObject({
      apporteurId: APP,
      siret: SIRET,
      motif: MOTIF,
      parId: "admin-1",
      personneNom: "Camille Martin",
      personneEmail: "camille@exemple.fr",
    });
    expect(e).not.toHaveProperty("confirmeAutreOccupant");
  });
  it("depuis une demande : demandeId transmis", async () => {
    await affecterDeForceAction(initial, formulaire({ demandeId: DEM }));
    expect(h.affecterDeForce.mock.calls[0]![0]).toMatchObject({ demandeId: DEM });
  });
  it("depuis une visio : evenementId transmis, sans demande", async () => {
    await affecterDeForceAction(initial, formulaire({ evenementId: "evt-42" }));
    const e = h.affecterDeForce.mock.calls[0]![0] as Record<string, unknown>;
    expect(e["evenementId"]).toBe("evt-42");
    expect(e["demandeId"]).toBeUndefined();
  });
  it("autre occupant : le message du refus s'affiche tel quel", async () => {
    const msg = "Entreprise déjà suivie par Marie : la commande lui revient";
    h.affecterDeForce.mockResolvedValue({ ok: false, message: msg });
    const r = await affecterDeForceAction(initial, formulaire());
    expect(r).toEqual({ etat: "erreur", message: msg });
    expect(h.revalidatePath).not.toHaveBeenCalled();
  });
  it("double clic : le second appel rend « Ce collaborateur suit déjà cette entreprise. »", async () => {
    h.affecterDeForce
      .mockResolvedValueOnce({ ok: true, presentationId: "p1" })
      .mockResolvedValueOnce({
        ok: false,
        message: "Ce collaborateur suit déjà cette entreprise.",
      });
    const a = await affecterDeForceAction(initial, formulaire());
    const b = await affecterDeForceAction(initial, formulaire());
    expect(a.etat).toBe("ok");
    expect(b).toEqual({ etat: "erreur", message: "Ce collaborateur suit déjà cette entreprise." });
  });
  it("succès : message en français simple, pages rafraîchies", async () => {
    const r = await affecterDeForceAction(initial, formulaire());
    expect(r).toEqual({
      etat: "ok",
      message: "Entreprise attribuée à ce collaborateur.",
    });
    expect(h.revalidatePath).toHaveBeenCalled();
  });
  it("succès : le prénom du collaborateur est nommé ; liste ET fiche rafraîchies", async () => {
    h.affecterDeForce.mockResolvedValue({ ok: true, presentationId: "p1", prenom: "Marie" });
    const r = await affecterDeForceAction(initial, formulaire());
    expect(r).toEqual({ etat: "ok", message: "Entreprise attribuée à Marie." });
    const chemins = h.revalidatePath.mock.calls.map((c) => String(c[0]));
    expect(chemins.some((c) => c.endsWith("/apporteurs"))).toBe(true);
    expect(chemins.some((c) => c.endsWith(`/apporteurs/${APP}`))).toBe(true);
  });
  it("double envoi : « C'est déjà fait. » en succès", async () => {
    h.affecterDeForce.mockResolvedValue({ ok: true, presentationId: "p1", dejaFait: true });
    expect(await affecterDeForceAction(initial, formulaire({ demandeId: DEM }))).toEqual({
      etat: "ok",
      message: "C'est déjà fait.",
    });
  });
  it("la confirmation « même entreprise » : transmise seulement si la case est cochée", async () => {
    await affecterDeForceAction(initial, formulaire());
    expect(h.affecterDeForce.mock.calls[0]![0]).toMatchObject({ confirmeMemeEntreprise: false });
    await affecterDeForceAction(initial, formulaire({ confirmeMemeEntreprise: "oui" }));
    expect(h.affecterDeForce.mock.calls[1]![0]).toMatchObject({ confirmeMemeEntreprise: true });
  });
  it("l'option d'un autre ne se confirme pas : un champ « confirmeAutreOption » n'est jamais transmis", async () => {
    await affecterDeForceAction(initial, formulaire({ confirmeAutreOption: "oui" }));
    expect(h.affecterDeForce.mock.calls[0]![0]).not.toHaveProperty("confirmeAutreOption");
  });
  it("le refus pendant l'option d'un autre remonte tel quel, avec son code", async () => {
    h.affecterDeForce.mockResolvedValue({
      ok: false,
      message: "Un autre apporteur suit cette demande jusqu'au samedi 19 décembre à 18 h.",
      code: "option_autre_en_cours",
    });
    expect(await affecterDeForceAction(initial, formulaire())).toEqual({
      etat: "erreur",
      message: "Un autre apporteur suit cette demande jusqu'au samedi 19 décembre à 18 h.",
      code: "option_autre_en_cours",
    });
  });
  it("le code du refus remonte au formulaire", async () => {
    h.affecterDeForce.mockResolvedValue({
      ok: false,
      message: "m",
      code: "confirmation_meme_entreprise",
    });
    expect(await affecterDeForceAction(initial, formulaire())).toEqual({
      etat: "erreur",
      message: "m",
      code: "confirmation_meme_entreprise",
    });
  });
  it("administrateur simple : message dédié, rien n'est appelé", async () => {
    connecteComme("admin");
    expect(await affecterDeForceAction(initial, formulaire())).toEqual({
      etat: "erreur",
      message: "Seul le super administrateur peut attribuer une entreprise.",
    });
    expect(h.affecterDeForce).not.toHaveBeenCalled();
  });
  it("panne inattendue : message neutre, remonté à Sentry", async () => {
    h.affecterDeForce.mockRejectedValue(new Error("boom"));
    const r = await affecterDeForceAction(initial, formulaire());
    expect(r.etat).toBe("erreur");
    expect(h.capture).toHaveBeenCalled();
  });
  it("journal d'activité en échec : message neutre, aucun détail de l'erreur, aucune page rafraîchie", async () => {
    h.affecterDeForce.mockRejectedValue(new Error('insert into "activity_logs" a échoué'));
    const r = await affecterDeForceAction(initial, formulaire());
    expect(r).toEqual({
      etat: "erreur",
      message: "L'attribution a échoué. Réessayez dans un instant.",
    });
    expect(JSON.stringify(r)).not.toContain("activity_logs");
  });
});
