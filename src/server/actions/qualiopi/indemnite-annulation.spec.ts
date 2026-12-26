/**
 * Lot D (M11) — « Écrire l'indemnité d'annulation » : un geste d'administrateur.
 * Interrupteur `missions_console` coupé : refus. Confirmation exigée. L'instant
 * saisi est une heure de PARIS, jamais dans le futur. Journal sur l'UUID de la mission.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const allume = vi.fn();
const ecrire = vi.fn();
const log = vi.fn();
const aucune = vi.fn();
const habilitation = vi.fn();
const redirect = vi.fn((u: string) => {
  throw new Error(`NEXT_REDIRECT ${u}`);
});

vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireHabilitation: (...a: unknown[]) => habilitation(...a),
  logQualiopiActivity: (...a: unknown[]) => log(...a),
}));
vi.mock("@/server/qualiopi/formateurs-independants/interrupteur-allume", () => ({
  interrupteurAllume: (...a: unknown[]) => allume(...a),
}));
vi.mock("@/server/qualiopi/formateurs-independants/paiement/indemnite-annulation-base", () => ({
  ecrireIndemniteDecidee: (...a: unknown[]) => ecrire(...a),
}));
vi.mock("@/server/qualiopi/formateurs-independants/paiement/aucune-indemnite", () => ({
  declarerAucuneIndemnite: (...a: unknown[]) => aucune(...a),
}));
vi.mock("next/navigation", () => ({ redirect: (u: string) => redirect(u) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  aucuneIndemniteDueFormAction,
  ecrireIndemniteAnnulationFormAction,
} from "./indemnite-annulation";

const M = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RETOUR = "/fr/adm/qualiopi/formateurs/missions";

function fd(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}
async function url(p: Promise<unknown>): Promise<string> {
  await expect(p).rejects.toThrow(/NEXT_REDIRECT/);
  return decodeURIComponent(String(redirect.mock.calls.at(-1)![0]));
}

beforeEach(() => {
  vi.clearAllMocks();
  allume.mockResolvedValue(true);
  habilitation.mockResolvedValue({ userId: "admin-uuid", role: "super_admin" });
  aucune.mockResolvedValue({ issue: "faite", envoi: "envoye" });
  ecrire.mockResolvedValue({ issue: "ecrite", montantHtCents: 45_000, totalTtcCents: 54_000 });
});

const ok = {
  retour: RETOUR,
  missionId: M,
  annuleeA: "2026-10-10T09:00",
  parAxion: "oui",
  confirmer: "oui",
  // Ce que l'administrateur a vu à l'aperçu (défaut 3 de la relecture lot D).
  vuAnnuleeA: "2026-10-10T09:00",
  vuParAxion: "oui",
  montantVuHtCents: "45000",
};

describe("ecrireIndemniteAnnulationFormAction", () => {
  it("écrit, avec l'instant saisi lu à Paris, et journalise sur la mission", async () => {
    const u = await url(ecrireIndemniteAnnulationFormAction(fd(ok)));
    expect(ecrire).toHaveBeenCalledWith({
      missionId: M,
      // Heure d'été : 09 h 00 à Paris = 07 h 00 UTC.
      annuleeA: new Date("2026-10-10T07:00:00Z"),
      parAxion: true,
      montantVuHtCents: 45_000,
    });
    expect(log.mock.calls[0]![0]).toMatchObject({
      targetType: "MissionFormateur",
      targetId: M,
      changes: { issue: "ecrite", montantHtCents: 45_000, parAxion: true },
    });
    expect(u).toMatch(/^\/fr\/adm\/qualiopi\/formateurs\/missions\?ok=.*450,00/);
    // Défaut 4 : le relevé fait foi (TVA recalculée sur l'ensemble du relevé).
    expect(u).toMatch(/relevé fait foi/);
  });

  it("sans confirmation, interrupteur coupé, date future ou mission forgée : rien n'est écrit", async () => {
    await url(ecrireIndemniteAnnulationFormAction(fd({ ...ok, confirmer: "" })));
    await url(ecrireIndemniteAnnulationFormAction(fd({ ...ok, annuleeA: "2999-01-01T09:00" })));
    await url(ecrireIndemniteAnnulationFormAction(fd({ ...ok, missionId: "x" })));
    allume.mockResolvedValue(false);
    await url(ecrireIndemniteAnnulationFormAction(fd(ok)));
    expect(ecrire).not.toHaveBeenCalled();
  });

  it("« Voir l'aperçu » : rien n'est écrit, retour sur l'aperçu à l'instant saisi", async () => {
    const u = await url(
      ecrireIndemniteAnnulationFormAction(
        fd({ ...ok, etape: "apercu", confirmer: "", annuleeA: "2026-10-09T15:30", parAxion: "" }),
      ),
    );
    expect(ecrire).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    expect(u).toBe(`${RETOUR}?apercu=${M}&annuleeA=2026-10-09T15:30&parAxion=non#indemnite-${M}`);
  });

  it("instant ou case modifiés après l'aperçu : rien n'est écrit, nouvel aperçu", async () => {
    let u = await url(
      ecrireIndemniteAnnulationFormAction(fd({ ...ok, annuleeA: "2026-10-09T15:30" })),
    );
    expect(u).toContain(`apercu=${M}&annuleeA=2026-10-09T15:30&parAxion=oui`);
    u = await url(ecrireIndemniteAnnulationFormAction(fd({ ...ok, parAxion: "" })));
    expect(u).toContain("parAxion=non");
    expect(ecrire).not.toHaveBeenCalled();
  });

  it("aucun montant vu : rien n'est écrit", async () => {
    await url(ecrireIndemniteAnnulationFormAction(fd({ ...ok, montantVuHtCents: "" })));
    expect(ecrire).not.toHaveBeenCalled();
  });

  it("le montant a changé depuis l'aperçu : rien n'est écrit, nouvel aperçu", async () => {
    ecrire.mockResolvedValue({ issue: "apercu_perime" });
    const u = await url(ecrireIndemniteAnnulationFormAction(fd(ok)));
    expect(u).toContain(`apercu=${M}`);
    expect(u).toMatch(/erreur=/);
  });

  it("case « par Axion » décochée : transmis tel quel (rien ne sera dû)", async () => {
    ecrire.mockResolvedValue({ issue: "non_due" });
    const u = await url(
      ecrireIndemniteAnnulationFormAction(
        fd({ ...ok, parAxion: "", vuParAxion: "non", montantVuHtCents: "0" }),
      ),
    );
    expect(ecrire.mock.calls[0]![0].parAxion).toBe(false);
    expect(u).toMatch(/erreur=/);
  });

  it("retour forgé : on revient à la racine, jamais ailleurs", async () => {
    const u = await url(ecrireIndemniteAnnulationFormAction(fd({ ...ok, retour: "//evil.tld" })));
    expect(u.startsWith("/?")).toBe(true);
  });
});

describe("aucuneIndemniteDueFormAction", () => {
  const champs = { retour: RETOUR, missionId: M, motif: "Force majeure : salle inondée" };

  it("garde de rôle : « remunerer_formateur » ; refusée, rien n'est fait", async () => {
    habilitation.mockRejectedValueOnce(new Error("interdit"));
    await expect(aucuneIndemniteDueFormAction(fd(champs))).rejects.toThrow("interdit");
    expect(habilitation).toHaveBeenCalledWith("remunerer_formateur");
    expect(aucune).not.toHaveBeenCalled();
  });

  it("motif obligatoire et interrupteur exigé", async () => {
    expect(await url(aucuneIndemniteDueFormAction(fd({ ...champs, motif: "  " })))).toMatch(
      /erreur=.*motif/i,
    );
    allume.mockResolvedValue(false);
    expect(await url(aucuneIndemniteDueFormAction(fd(champs)))).toMatch(/éteinte/);
    expect(aucune).not.toHaveBeenCalled();
  });

  it("décide, journalise le motif", async () => {
    expect(await url(aucuneIndemniteDueFormAction(fd(champs)))).toMatch(/ok=/);
    expect(aucune).toHaveBeenCalledWith({
      missionId: M,
      motif: champs.motif,
      auteurId: "admin-uuid",
    });
    expect(log.mock.calls[0]![0]).toMatchObject({
      action: "formateurs.mission.aucune_indemnite_decidee",
      targetId: M,
      changes: { issue: "faite", envoi: "envoye", motif: champs.motif },
    });
  });

  it("aucun e-mail retenu : l'administrateur est prévenu qu'il doit écrire lui-même", async () => {
    aucune.mockResolvedValue({ issue: "faite", envoi: "aucun" });
    expect(await url(aucuneIndemniteDueFormAction(fd(champs)))).toMatch(/à la main/);
    aucune.mockResolvedValue({ issue: "faite", envoi: "texte-non-valide" });
    expect(await url(aucuneIndemniteDueFormAction(fd(champs)))).toMatch(/pas parti/);
    aucune.mockResolvedValue({ issue: "deja_ecrite" });
    expect(await url(aucuneIndemniteDueFormAction(fd(champs)))).toMatch(/erreur=.*déjà écrite/);
  });
});
