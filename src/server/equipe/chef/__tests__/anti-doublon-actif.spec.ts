// Lot 9 : anti-doublon ACTIF dans le chef. Trop proche d'une page publiée : on réécrit la nouvelle page, jamais « prête » tant
// que la ressemblance reste au-dessus du seuil ; jamais plus que les cycles du lot 6 ; la page publiée ne bouge jamais.
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { CYCLES_CHEF_MAX } from "@/server/equipe/examen/bornes";

import { executerChef, type DepsChef, type RessemblanceMesuree } from "../executer";

const V3 = "team-publication-apporteur-v3";
const PROCHE: RessemblanceMesuree = {
  proche: true,
  sections: ["presentation"],
  expressions: { presentation: ["j accompagne les dirigeants de pme"] },
};
const LOIN: RessemblanceMesuree = { proche: false, sections: [], expressions: {} };

function monter(
  mesures: RessemblanceMesuree[],
  o: { actif?: boolean; retenues?: number; mesureEnErreur?: boolean } = {},
) {
  let prise = 0;
  const db = {
    teamPageAmelioration: {
      findUnique: vi.fn().mockResolvedValue({
        id: "c1",
        memberId: "m1",
        nature: "chef",
        etat: "en_attente",
        constats: { depuis: "en_apercu" },
      }),
      updateMany: vi.fn().mockImplementation(async (a: { data: { etat?: string } }) => {
        if (a.data.etat === "en_cours") {
          prise += 1;
          return { count: prise === 1 ? 1 : 0 };
        }
        return { count: 1 };
      }),
      update: vi.fn().mockResolvedValue({}),
      create: vi.fn().mockResolvedValue({ id: "x1" }),
      count: vi.fn().mockResolvedValue(0),
    },
    teamPageExamen: {
      create: vi.fn().mockResolvedValue({ id: "e1" }),
      findUnique: vi.fn().mockResolvedValue({ etat: "termine", verdict: "prete", raisons: [] }),
    },
    teamMember: {
      findUnique: vi.fn().mockResolvedValue({
        status: "en_preparation",
        apporteurReseauId: "d1",
        publicationConsentVersion: V3,
        publicationConsentAt: new Date(),
        erasureRequestedAt: null,
      }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    teamMemberEvent: { create: vi.fn().mockResolvedValue({}) },
  };
  const file = [...mesures];
  const d = {
    db,
    interrupteurActif: async () => true,
    examenActif: async () => true,
    antiDoublonActif: async () => true,
    ameliorer: vi.fn().mockResolvedValue("terminee"),
    similarite: vi.fn().mockResolvedValue("terminee"),
    examiner: vi.fn().mockResolvedValue("terminee"),
    alerterPrete: vi.fn().mockResolvedValue("envoye"),
    alerterBloquee: vi.fn().mockResolvedValue("envoye"),
    garderCout: vi.fn().mockResolvedValue(null),
    refaire: vi.fn().mockResolvedValue({ retenues: 1, plafond: null }),
    ressemblanceActive: async () => o.actif ?? true,
    mesurerRessemblance: vi.fn(async () => {
      if (o.mesureEnErreur) throw new Error("base indisponible");
      return file.length > 1 ? file.shift()! : file[0]!;
    }),
    refaireRessemblance: vi.fn().mockResolvedValue({ retenues: o.retenues ?? 1, plafond: null }),
  };
  return { db, d, deps: d as unknown as DepsChef };
}
const statuts = (db: ReturnType<typeof monter>["db"]) =>
  db.teamMember.updateMany.mock.calls.map(
    (c) => (c[0] as { data: { status: string } }).data.status,
  );

describe("anti-doublon actif (lot 9)", () => {
  it("sous le seuil : rien ne change, la page est prête", async () => {
    const { db, d, deps } = monter([LOIN]);
    expect(await executerChef("c1", deps)).toBe("prete");
    expect(d.refaireRessemblance).not.toHaveBeenCalled();
    expect(statuts(db)).toEqual(["a_valider"]);
  });

  it("au-dessus du seuil : reprise ciblée, nouvel examen, puis prête une fois la ressemblance retombée", async () => {
    const { d, deps } = monter([PROCHE, LOIN]);
    expect(await executerChef("c1", deps)).toBe("prete");
    expect(d.refaireRessemblance).toHaveBeenCalledTimes(1);
    expect(d.examiner).toHaveBeenCalledTimes(2);
    expect(d.alerterPrete).toHaveBeenCalledTimes(1);
  });

  it("toujours trop proche après les cycles du lot 6 : JAMAIS prête, bloquée (cause « texte »), Will alerté", async () => {
    const { db, d, deps } = monter([PROCHE]);
    expect(await executerChef("c1", deps)).toBe("non_prete");
    expect(d.refaireRessemblance).toHaveBeenCalledTimes(CYCLES_CHEF_MAX);
    expect(d.alerterPrete).not.toHaveBeenCalled();
    expect(d.alerterBloquee).toHaveBeenCalledWith("m1", "bloquee_texte");
    expect(statuts(db)).not.toContain("publie");
  });

  it("le voisin est désigné par identifiant : le chef ne reçoit ni ne transmet aucun prénom", async () => {
    const { d, deps } = monter([PROCHE, LOIN]);
    await executerChef("c1", deps);
    expect(d.mesurerRessemblance).toHaveBeenCalledWith("m1");
    const arg = d.refaireRessemblance.mock.calls[0]![0];
    expect(Object.keys(arg).sort()).toEqual([
      "ameliorationId",
      "examenId",
      "expressions",
      "memberId",
    ]);
    // Seule la fiche en préparation est réécrite.
    expect(arg.memberId).toBe("m1");
  });

  it("interrupteur éteint : aucune mesure, aucune reprise (comportement du lot 6 inchangé)", async () => {
    const { d, deps } = monter([PROCHE], { actif: false });
    expect(await executerChef("c1", deps)).toBe("prete");
    expect(d.mesurerRessemblance).not.toHaveBeenCalled();
    expect(d.refaireRessemblance).not.toHaveBeenCalled();
  });

  it("la reprise ne change rien : bloquée tout de suite (pas de boucle)", async () => {
    const { d, deps } = monter([PROCHE], { retenues: 0 });
    expect(await executerChef("c1", deps)).toBe("non_prete");
    expect(d.refaireRessemblance).toHaveBeenCalledTimes(1);
    expect(d.alerterBloquee).toHaveBeenCalledWith("m1", "bloquee_texte");
  });

  it("mesure impossible : jamais « prête » sans savoir", async () => {
    const { d, deps } = monter([LOIN], { mesureEnErreur: true });
    expect(await executerChef("c1", deps)).toBe("non_prete");
    expect(d.alerterPrete).not.toHaveBeenCalled();
  });

  it("aucun nom dans les traces", async () => {
    const { db, deps } = monter([PROCHE, LOIN]);
    await executerChef("c1", deps);
    expect(JSON.stringify(db.teamMemberEvent.create.mock.calls)).not.toMatch(/Prénom|@/);
  });
});
