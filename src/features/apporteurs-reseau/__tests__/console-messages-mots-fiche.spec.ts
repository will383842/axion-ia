/** CONSOLE COUV 3 : parrain tracé, « Répondu », « Accord reçu par e-mail », avenant de page. Données FICTIVES. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "admin",
  avant: null as Record<string, unknown> | null,
  journal: vi.fn(async (..._a: unknown[]) => ({})),
  maj: vi.fn(async (..._a: unknown[]) => ({})),
  repondu: vi.fn(async (..._a: unknown[]) => ({ count: 1 })),
  messages: vi.fn(async (..._a: unknown[]): Promise<unknown[]> => []),
  accord: vi.fn(async (..._a: unknown[]) => ({ ok: true })),
  avenant: null as { statut: string } | null,
}));

const ID = "8a1c2f3e-1111-4222-8333-444455556666";
const PARRAIN = "9b2d3f4e-1111-4222-8333-444455556666";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECT ${u}`);
  },
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: ID, role: h.role } }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: vi.fn(async (a: { select: Record<string, unknown> }) =>
        "signeParApporteurAt" in a.select
          ? h.avant
          : {
              parrainId: null,
              statut: "signe",
              siren: null,
              email: "",
              telephone: null,
              iban: null,
            },
      ),
      update: (...a: unknown[]) => h.maj(...a),
    },
    activityLog: { create: (...a: unknown[]) => h.journal(...a) },
    apporteurMessageRecu: {
      updateMany: (...a: unknown[]) => h.repondu(...a),
      findMany: (...a: unknown[]) => h.messages(...a),
    },
  },
}));
vi.mock("../parrainage", () => ({ refusRattachement: () => null }));
vi.mock("../acceptation-reglement", () => ({
  enregistrerAccordRecu: (...a: unknown[]) => h.accord(...a),
}));
vi.mock("../avenant-page/depot", () => ({ lireAvenantPageActif: async () => h.avenant }));

import { accordRecuAction } from "../actions-accord-recu";
import { rattacherParrainAction } from "../actions-apporteurs";
import { marquerMessageReponduAction } from "../actions-messages";
import { avenantPageEnAttente } from "../avenant-page/en-attente";
import { SUJETS_AIDE } from "../demande-aide-textes";
import { lireContestationsSansReponse, lireMessagesSansReponse } from "../messages-recus";
import { MOTS_RESEAU, libelleNiveaux } from "../mots-reseau";

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};

beforeEach(() => {
  vi.clearAllMocks();
  h.role = "admin";
  h.avenant = null;
  h.avant = { parrainId: null, statut: "signe", signeParApporteurAt: new Date("2026-10-01") };
});

describe("parrain", () => {
  it("contrat signé : refusé sans la case, rien n'est écrit", async () => {
    const r = await rattacherParrainAction({ apporteurId: ID, parrainId: PARRAIN });
    expect(r.ok).toBe(false);
    expect(h.maj).not.toHaveBeenCalled();
  });

  it("avec la case : écrit et tracé (ancien, nouveau, auteur)", async () => {
    const r = await rattacherParrainAction({
      apporteurId: ID,
      parrainId: PARRAIN,
      presenteAvantSignature: true,
    });
    expect(r.ok).toBe(true);
    expect(h.journal.mock.calls[0]?.[0]).toMatchObject({
      data: {
        adminUserId: ID,
        action: "apporteur_reseau.parrain_change",
        changes: { ancien: null, nouveau: PARRAIN },
      },
    });
  });
});

describe("messages", () => {
  it("« Répondu » n'écrit que pour qui peut agir", async () => {
    h.role = "secretaire";
    await marquerMessageReponduAction(form({ id: ID, apporteurId: ID }));
    expect(h.repondu).not.toHaveBeenCalled();
    h.role = "admin";
    await marquerMessageReponduAction(form({ id: ID, apporteurId: ID }));
    expect(h.repondu.mock.calls[0]?.[0]).toMatchObject({ where: { id: ID, traiteAt: null } });
  });

  it("les files d'« À traiter » ne lisent que ce qui est sans réponse", async () => {
    await lireMessagesSansReponse(new Date("2026-12-28T12:00:00Z"));
    await lireContestationsSansReponse();
    expect(h.messages.mock.calls[0]?.[0]).toMatchObject({
      where: {
        traiteAt: null,
        auto: false,
        receivedAt: { gte: new Date("2026-12-21T12:00:00Z") },
      },
    });
    expect(h.messages.mock.calls[1]?.[0]).toMatchObject({
      where: { traiteAt: null, subject: expect.stringContaining("Contester") },
    });
  });

  it("la page Aide porte le sujet de contestation", () => {
    expect(SUJETS_AIDE.map((s) => s.cle)).toContain("contestation");
  });
});

describe("accord reçu par e-mail", () => {
  it("super administrateur seulement, et tracé", async () => {
    await accordRecuAction(form({ challengeId: ID, apporteurId: PARRAIN }));
    expect(h.accord).not.toHaveBeenCalled();
    h.role = "super_admin";
    await expect(accordRecuAction(form({ challengeId: ID, apporteurId: PARRAIN }))).rejects.toThrow(
      "retour=accord_recu",
    );
    expect(h.journal.mock.calls[0]?.[0]).toMatchObject({
      data: { action: "apporteur_reseau.accord_recu", targetId: PARRAIN },
    });
  });
});

describe("avenant de page et mots", () => {
  it("seul un avenant proposé appelle un lien", async () => {
    h.avenant = { statut: "accepte" };
    expect(await avenantPageEnAttente(ID)).toBe(false);
    h.avenant = { statut: "propose" };
    expect(await avenantPageEnAttente(ID)).toBe(true);
  });

  it("les mots d'état sont ceux de l'espace", () => {
    expect(MOTS_RESEAU.confirmee).toBe("Confirmée");
    expect(MOTS_RESEAU.nonDisponible).toBe("Non disponible");
    expect(libelleNiveaux(["100 €", "500 €"])).toBe("2 niveaux, de 100 € à 500 € HT en tout");
  });
});
