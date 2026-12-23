/**
 * @vitest-environment node
 *
 * Le clic « C'est bon pour moi » (B2c1) : `en_apercu → a_valider` + trace sans texte + alerte, une seule fois.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findFirst: vi.fn(),
  updateMany: vi.fn(),
  evenement: vi.fn(),
  alerte: vi.fn(),
  textes: vi.fn(),
  amelioration: vi.fn(),
  examen: vi.fn(),
  similarite: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findFirst: m.findFirst, updateMany: m.updateMany },
    teamMemberEvent: { create: m.evenement },
  },
}));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterPageEquipeAttendRelecture: m.alerte,
}));
// `equipe.preparation_auto` ALLUMÉ : le clic doit passer quand même (régression d'origine : il ne faisait rien).
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { preparationAuto: "equipe.preparation_auto" },
  interrupteurEquipeActif: async () => true,
}));
vi.mock("@/server/equipe/textes/lecture", () => ({ lireTextesEnVigueur: m.textes }));
vi.mock("@/server/equipe/examen/demander", () => ({ demanderExamen: m.examen }));
vi.mock("@/server/equipe/textes/demander", () => ({
  lireEtatAmelioration: m.amelioration,
  demanderSimilarite: m.similarite,
}));

import {
  empreinteTextes,
  pageDejaEnvoyee,
  validerApercu,
} from "@/features/apporteurs-reseau/page-equipe-apercu";

const dossier = { id: "d1", prenom: "Camille", nom: "Durand" } as never;
const vigueur = (t: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(t).map(([k, texte]) => [k, { texte, version: "amelioree", creeLe: new Date() }]),
  );

beforeEach(() => {
  vi.resetAllMocks();
  m.findFirst.mockResolvedValue({ id: "f1" });
  m.updateMany.mockResolvedValue({ count: 1 });
  m.evenement.mockResolvedValue({});
  m.alerte.mockResolvedValue("ok");
  m.textes.mockResolvedValue(vigueur({ presentation: "Bonjour" }));
  m.amelioration.mockResolvedValue({ etat: "terminee", motif: null, demandeLe: null });
  m.examen.mockResolvedValue({ ok: false, motif: "eteint" });
});

describe("validerApercu", () => {
  it("(a) en_apercu → a_valider, événement sans texte, alerte", async () => {
    expect(await validerApercu(dossier)).toEqual({ appliquee: true });
    expect(m.updateMany).toHaveBeenCalledWith({
      where: { apporteurReseauId: "d1", status: "en_apercu", erasureRequestedAt: null },
      data: { status: "a_valider" },
    });
    const ev = m.evenement.mock.calls[0]![0].data;
    expect(ev).toMatchObject({
      memberId: "f1",
      action: "apercu_accepte",
      actor: "espace_apporteur",
    });
    expect(ev.details).toMatchObject({
      etatAmelioration: "terminee",
      accord: "team-publication-apporteur-v2",
    });
    expect(JSON.stringify(ev)).not.toContain("Bonjour");
    expect(m.alerte).toHaveBeenCalledTimes(1);
    expect(m.alerte).toHaveBeenCalledWith({ memberId: "f1", prenom: "Camille", nom: "Durand" });
    // [DUP-1b] la ressemblance avec les autres pages est demandée au clic
    expect(m.similarite).toHaveBeenCalledWith("f1", "apercu_valide");
  });

  it("(a bis) preparation_auto allumé et fiche en_apercu : le clic passe en a_valider", async () => {
    expect(await validerApercu(dossier)).toEqual({ appliquee: true });
    expect(m.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: "a_valider" } }),
    );
  });

  it("(b) déjà a_valider : aucune seconde alerte, aucune écriture", async () => {
    m.findFirst.mockResolvedValue(null);
    expect(await validerApercu(dossier)).toEqual({ appliquee: false });
    expect(m.updateMany).not.toHaveBeenCalled();
    expect(m.alerte).not.toHaveBeenCalled();
    expect(m.evenement).not.toHaveBeenCalled();
    expect(m.similarite).not.toHaveBeenCalled();
  });

  it("(b bis) course : la mise à jour ne touche aucune ligne : pas d'alerte", async () => {
    m.updateMany.mockResolvedValue({ count: 0 });
    expect(await validerApercu(dossier)).toEqual({ appliquee: false });
    expect(m.alerte).not.toHaveBeenCalled();
  });

  it("(c) autre dossier : la fiche cherchée est celle du dossier, rien d'autre", async () => {
    m.findFirst.mockResolvedValue(null);
    await validerApercu({ id: "autre", prenom: "X", nom: "Y" } as never);
    expect(m.findFirst.mock.calls[0]![0].where).toMatchObject({ apporteurReseauId: "autre" });
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it("(d) l'empreinte change si un texte change, pas selon l'ordre des clés", () => {
    expect(empreinteTextes({ a: "1", b: "2" })).toBe(empreinteTextes({ b: "2", a: "1" }));
    expect(empreinteTextes({ a: "1", b: "2" })).not.toBe(empreinteTextes({ a: "1", b: "3" }));
    expect(empreinteTextes({ a: "1" })).toMatch(/^[a-f0-9]{64}$/);
  });

  it("l'alerte en échec ne défait pas le passage « à valider »", async () => {
    m.alerte.mockRejectedValue(new Error("x"));
    expect(await validerApercu(dossier)).toEqual({ appliquee: true });
  });

  it("RED-4g · l'examen est demandé APRÈS le passage « à valider » (déclencheur a_valider, par le système)", async () => {
    const ordre: string[] = [];
    m.updateMany.mockImplementation(async () => {
      ordre.push("transaction");
      return { count: 1 };
    });
    m.examen.mockImplementation(async () => {
      ordre.push("examen");
      return { ok: true, id: "ex-1" };
    });
    expect(await validerApercu(dossier)).toEqual({ appliquee: true });
    expect(ordre).toEqual(["transaction", "examen"]);
    expect(m.examen).toHaveBeenCalledWith({
      memberId: "f1",
      declencheur: "a_valider",
      demandePar: "systeme",
    });
  });

  it("RED-4g · rien n'est demandé quand le passage ne s'applique pas ; un échec de l'examen ne défait rien", async () => {
    m.findFirst.mockResolvedValue(null);
    await validerApercu(dossier);
    expect(m.examen).not.toHaveBeenCalled();
    m.findFirst.mockResolvedValue({ id: "f1" });
    m.examen.mockRejectedValue(new Error("file"));
    expect(await validerApercu(dossier)).toEqual({ appliquee: true });
  });
});

describe("pageDejaEnvoyee (double clic sur « envoyer »)", () => {
  it("vrai quand la fiche du dossier est déjà a_valider ou en ligne", async () => {
    m.findFirst.mockResolvedValue({ id: "f1" });
    expect(await pageDejaEnvoyee(dossier)).toBe(true);
    expect(m.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          apporteurReseauId: "d1",
          status: { in: ["a_valider", "publie"] },
        }),
      }),
    );
  });

  it("faux quand la fiche est encore en aperçu : on ne dit jamais « envoyée » sans la base", async () => {
    m.findFirst.mockResolvedValue(null);
    expect(await pageDejaEnvoyee(dossier)).toBe(false);
  });
});
