// @vitest-environment node

/**
 * Lot L8-5 — l'instant proposé garde ses secondes si la saisie n'a pas changé
 * (le champ caché est revérifié côté serveur) ; « traitée à la main » exige un
 * montant et une référence.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  ecrire: vi.fn(),
  propose: vi.fn(),
  aLaMain: vi.fn(),
  droit: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(decodeURIComponent(u));
  },
}));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireHabilitation: h.droit,
  logQualiopiActivity: vi.fn(),
}));
vi.mock("@/server/qualiopi/formateurs-independants/interrupteur-allume", () => ({
  interrupteurAllume: async () => true,
}));
vi.mock("@/server/qualiopi/formateurs-independants/paiement/aucune-indemnite", () => ({
  declarerAucuneIndemnite: vi.fn(),
}));
vi.mock("@/server/qualiopi/formateurs-independants/paiement/emails-indemnite", () => ({
  remettreEmailIndemnite: vi.fn(),
}));
vi.mock("@/server/qualiopi/formateurs-independants/paiement/indemnite-a-la-main", () => ({
  declarerIndemniteALaMain: h.aLaMain,
}));
vi.mock("@/server/qualiopi/formateurs-independants/paiement/indemnite-annulation-base", () => ({
  ecrireIndemniteDecidee: h.ecrire,
  instantProposeDeLaMission: h.propose,
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/qualiopi/formateurs-independants/paiement/virement-fait-envoi", () => ({
  montantEnTexte: (c: number) => String(c / 100),
}));

import {
  ecrireIndemniteAnnulationFormAction,
  indemniteALaMainFormAction,
} from "../indemnite-annulation";
import { logQualiopiActivity } from "../_guards";

const M = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const EXACT = new Date("2026-11-14T08:00:42.500Z");

function formulaire(o: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries({
    retour: "/fr/admin/qualiopi/formateurs/missions",
    missionId: M,
    ...o,
  })) {
    fd.set(k, v);
  }
  return fd;
}
const ecriture = (annuleeA: string, instantPropose = EXACT.toISOString()) =>
  formulaire({
    annuleeA,
    vuAnnuleeA: annuleeA,
    parAxion: "oui",
    vuParAxion: "oui",
    montantVuHtCents: "100",
    confirmer: "oui",
    instantPropose,
  });

beforeEach(() => {
  vi.clearAllMocks();
  h.droit.mockResolvedValue({ userId: "u" });
  h.propose.mockResolvedValue(EXACT);
  h.ecrire.mockResolvedValue({ issue: "ecrite", montantHtCents: 100, totalTtcCents: 120 });
  h.aLaMain.mockResolvedValue("faite");
});

describe("l'instant exact", () => {
  const jouer = (fd: FormData) => ecrireIndemniteAnnulationFormAction(fd).catch((e: Error) => e);

  it("saisie inchangée : les secondes proposées sont gardées", async () => {
    await jouer(ecriture("2026-11-14T09:00"));
    expect(h.ecrire.mock.calls[0]![0].annuleeA).toEqual(EXACT);
  });

  it("saisie changée : la saisie fait foi", async () => {
    await jouer(ecriture("2026-11-14T10:00"));
    expect(h.ecrire.mock.calls[0]![0].annuleeA).toEqual(new Date("2026-11-14T09:00:00Z"));
  });

  it("champ caché que le serveur ne reconnaît pas : rien n'est écrit", async () => {
    await jouer(ecriture("2026-11-14T09:00", "2026-11-14T08:00:59.999Z"));
    expect(h.ecrire).not.toHaveBeenCalled();
  });
});

describe("traitée à la main", () => {
  const jouer = (o: Record<string, string>) =>
    indemniteALaMainFormAction(formulaire(o)).catch((e: Error) => e.message);

  it("même droit, montant en centimes, l'écran dit qu'aucune ligne n'est créée", async () => {
    const m = await jouer({ montant: "1 234,50", reference: "Virement 42" });
    expect(h.droit).toHaveBeenCalledWith("remunerer_formateur");
    expect(h.aLaMain).toHaveBeenCalledWith({
      missionId: M,
      montantCents: 123_450,
      reference: "Virement 42",
      auteurId: "u",
    });
    expect(m).toContain("Aucune ligne à payer n'a été créée");
    expect(m).toContain("1234.5 € TTC");
    expect(vi.mocked(logQualiopiActivity).mock.calls[0]![0]).toMatchObject({
      changes: { montantTtcCents: 123_450 },
    });
  });

  it("montant ou référence absents : refus", async () => {
    await jouer({ reference: "Virement 42" });
    await jouer({ montant: "10", reference: "" });
    expect(h.aLaMain).not.toHaveBeenCalled();
  });
});
