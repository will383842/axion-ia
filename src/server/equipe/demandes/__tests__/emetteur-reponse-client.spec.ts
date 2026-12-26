// A8 : l'identifiant d'une réponse reçue est un `cuid` (`SubmissionInboundReply.id`), pas un UUID.
import { beforeEach, describe, expect, it, vi } from "vitest";

const envoi = vi.hoisted(() => vi.fn(async (_e: unknown) => "envoye"));
const DEMANDE = "11111111-2222-4333-8444-555555555555";
const SOUMISSION = "22222222-2222-4333-8444-555555555555";

const reglage = vi.hoisted(() => ({
  /** Ligne `SiteSetting` de l'interrupteur ; `null` = clé absente. */
  valeur: null as null | unknown,
  panne: false,
  lireDemande: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    siteSetting: {
      findMany: vi.fn(async (a: { where: { key: { in: string[] } } }) => {
        if (reglage.panne) throw new Error("base muette");
        return reglage.valeur !== null && a.where.key.in.includes("equipe.e_mail_reponse_client")
          ? [{ key: "equipe.e_mail_reponse_client", value: reglage.valeur }]
          : [];
      }),
    },
    teamMemberDemande: {
      findUnique: reglage.lireDemande.mockImplementation(async () => ({
        id: DEMANDE,
        submissionId: SOUMISSION,
        apporteurId: "a",
        regime: "appel_v4",
        appelPrisAt: new Date(),
        appelJusquAt: new Date("2026-12-17T17:00:00Z"),
        repriseAt: null,
        affectation: null,
      })),
    },
    submission: { findUnique: vi.fn(async () => ({ companyName: "Atelier Démo" })) },
    apporteurReseau: {
      findUnique: vi.fn(async () => ({ email: "a@exemple.invalid", prenom: null })),
    },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyer: envoi }));

import { viderCacheInterrupteursEquipe } from "@/server/equipe/interrupteurs";
import { emettreReponseClient } from "../emetteurs-appel";

const ALLUME = { actif: true, depuis: "2026-12-26T00:00:00.000Z" };
const REPONSE = "cmy3n39ll0001irdtg994d2rj";

beforeEach(() => {
  envoi.mockClear();
  reglage.lireDemande.mockClear();
  reglage.valeur = ALLUME;
  reglage.panne = false;
  viderCacheInterrupteursEquipe();
});

describe("emettreReponseClient : identifiant de la réponse", () => {
  it.each(["cmy3n39ll0001irdtg994d2rj", "33333333-2222-4333-8444-555555555555"])(
    "%s : l'e-mail est mis en file, une clé par réponse",
    async (idReponse) => {
      expect(await emettreReponseClient(SOUMISSION, idReponse)).toBe("mis-en-file");
      expect((envoi.mock.calls[0]![0] as { jobId: string }).jobId).toBe(
        `demande-appel-reponse-${idReponse}`,
      );
    },
  );

  it.each(["", "x", "a:b:c:d:e:f:g:h:i:j:k:l:m", "cmy3n39ll0001irdtg994d2rj autre"])(
    "identifiant mal formé « %s » : rien ne part",
    async (idReponse) => {
      expect(await emettreReponseClient(SOUMISSION, idReponse)).toBe("ignore");
      expect(envoi).not.toHaveBeenCalled();
    },
  );
});

describe("emettreReponseClient : interrupteur equipe.e_mail_reponse_client", () => {
  it.each([
    ["éteint", { actif: false, depuis: null }, false],
    ["clé absente", null, false],
    ["valeur mal formée", { actif: "true" }, false],
    ["erreur de lecture", ALLUME, true],
  ])("%s : « ignore », aucun e-mail, la demande n'est pas lue", async (_cas, valeur, panne) => {
    reglage.valeur = valeur;
    reglage.panne = panne;
    expect(await emettreReponseClient(SOUMISSION, REPONSE)).toBe("ignore");
    expect(envoi).not.toHaveBeenCalled();
    expect(reglage.lireDemande).not.toHaveBeenCalled();
  });

  it("build (stub.invalid) : éteint", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    try {
      expect(await emettreReponseClient(SOUMISSION, REPONSE)).toBe("ignore");
      expect(envoi).not.toHaveBeenCalled();
      expect(reglage.lireDemande).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("allumé, appelé deux fois pour la même réponse : un seul e-mail en file", async () => {
    // La file écarte un second job de même `jobId` : on la reproduit ici.
    const enFile = new Set<string>();
    envoi.mockImplementation(async (e: unknown) => {
      enFile.add((e as { jobId: string }).jobId);
      return "envoye";
    });
    expect(await emettreReponseClient(SOUMISSION, REPONSE)).toBe("mis-en-file");
    expect(await emettreReponseClient(SOUMISSION, REPONSE)).toBe("mis-en-file");
    expect([...enFile]).toEqual([`demande-appel-reponse-${REPONSE}`]);
  });
});
