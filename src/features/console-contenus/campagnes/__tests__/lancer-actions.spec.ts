import { beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.fn();
const redisSet = vi.fn();
const contexte = vi.fn();
const journal = vi.fn();
const noter = vi.fn();
const ecrire = vi.fn();
const retirer = vi.fn();
const rafraichir = vi.fn();
let campagne: Record<string, unknown> | null;
let nonEcrits = 0;
let expiration = false;

vi.mock("@/auth", () => ({ auth: async () => session() }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn() }));
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => "pfx-essai" }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../contrat-serveur", () => ({ rafraichirCompteurs: () => rafraichir() }));
vi.mock("@/lib/redis", () => ({ redis: { set: (...a: unknown[]) => redisSet(...a) } }));
vi.mock("@/lib/prisma", () => {
  // Verrou consultatif simulé : les transactions passent UNE à la fois.
  let verrou: Promise<void> = Promise.resolve();
  return {
    prisma: {
      $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
        const precedent = verrou;
        let liberer: () => void = () => undefined;
        verrou = new Promise<void>((r) => {
          liberer = r;
        });
        await precedent;
        try {
          const sortie = await fn({
            $executeRaw: async () => 1,
            coverageCampaign: { findUnique: async () => campagne },
            contentGenJob: { count: async () => nonEcrits },
          });
          if (expiration) throw new Error("Transaction already closed");
          return sortie;
        } finally {
          liberer();
        }
      },
    },
  };
});
vi.mock("../lire-nouvelle", () => ({ lireContexteNouvelle: async () => contexte() }));
vi.mock("@/server/content-gen/campaigns/lancement", async (reel) => ({
  ...(await reel<typeof import("@/server/content-gen/campaigns/lancement")>()),
  basculerLancement: async (...a: unknown[]) => {
    await ecrire("lancer", ...a);
    if (campagne) campagne = { ...campagne, status: "running" };
    return { statut: "running", recurringSchedule: null };
  },
  basculerReprise: async (...a: unknown[]) => {
    await ecrire("reprendre", ...a);
    if (campagne) campagne = { ...campagne, status: "running" };
    return { ok: true, statut: "running", pausedAt: new Date("2026-12-01T00:00:00Z") };
  },
  noterReprise: (...a: unknown[]) => noter(...a),
  retirerAncienRepetable: (...a: unknown[]) => retirer(...a),
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: (...a: unknown[]) => journal(...a),
}));

import { confirmerLancement } from "../lancer-actions";

const ID = "cabc0000000000000000000001";
const DRAFT = {
  id: ID,
  name: "Comptabilité",
  status: "draft",
  dailyArticles: 3,
  totalTargetCount: 10,
  generatedCount: 0,
  durationMode: "fixed",
  startDate: null,
  startedAt: null,
  contentTypeWeights: {},
  archivedAt: null,
};
const utilisateur = (role: string) => ({ user: { id: "u1", email: "a@exemple.test", role } });

function formulaire(extra: Record<string, string> = {}): FormData {
  const f = new FormData();
  const champs = {
    id: ID,
    statut: "draft",
    rythmeAffiche: "3",
    restantAffiche: "10",
    maxAffiche: "30",
    jeton: "jeton-0123456789abcdef",
    ...extra,
  };
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}

async function envoyer(f = formulaire()): Promise<URL> {
  try {
    await confirmerLancement(f);
  } catch (e) {
    const m = (e as Error).message;
    if (m.startsWith("NEXT_REDIRECT:")) {
      return new URL(m.slice("NEXT_REDIRECT:".length), "http://x");
    }
    throw e;
  }
  throw new Error("pas de redirection");
}
const erreur = (u: URL) => u.searchParams.get("erreur");
const fait = (u: URL) => u.searchParams.get("fait");

beforeEach(() => {
  vi.clearAllMocks();
  campagne = { ...DRAFT };
  nonEcrits = 0;
  expiration = false;
  session.mockReturnValue(utilisateur("admin"));
  redisSet.mockResolvedValue("OK");
  contexte.mockReturnValue({
    maintenant: new Date(),
    villes: [],
    plafondGenerationJour: 20,
    dejaUtiliseJour: 0,
    budgetJour: { valeur: 100, brideur: "test" },
    relectureObligatoire: true,
  });
});

describe("confirmerLancement — droits", () => {
  it.each(["secretaire", "responsable_qualite", "reader"])(
    "%s : refusé, rien n'est lu, écrit ni consommé",
    async (role) => {
      session.mockReturnValue(utilisateur(role));
      const u = await envoyer();
      expect(erreur(u)).toBe("Votre rôle ne permet pas cette action.");
      expect(ecrire).not.toHaveBeenCalled();
      expect(redisSet).not.toHaveBeenCalled();
      expect(contexte).not.toHaveBeenCalled();
      expect(journal).not.toHaveBeenCalled();
    },
  );

  it("sans session : refusé", async () => {
    session.mockReturnValue(null);
    expect(erreur(await envoyer())).toBe("Votre rôle ne permet pas cette action.");
    expect(ecrire).not.toHaveBeenCalled();
  });
});

describe("confirmerLancement — refus sans écriture", () => {
  const sansEcriture = async (attendu: RegExp, f?: FormData) => {
    const u = await envoyer(f);
    expect(erreur(u)).toMatch(attendu);
    expect(u.searchParams.get("lancer")).toBe(ID);
    expect(u.hash).toBe("#lancer");
    expect(ecrire).not.toHaveBeenCalled();
    expect(journal).not.toHaveBeenCalled();
  };

  it("jeton absent ou déjà pris", async () => {
    await sansEcriture(/déjà été envoyé/, formulaire({ jeton: "" }));
    redisSet.mockResolvedValue(null);
    await sansEcriture(/déjà été envoyé/);
  });

  it("Redis en panne", async () => {
    redisSet.mockRejectedValue(new Error("panne"));
    await sansEcriture(/Service momentané indisponible/);
  });

  it.each([
    ["rythme", { rythmeAffiche: "5" }],
    ["restant", { restantAffiche: "4" }],
    ["maximum", { maxAffiche: "12" }],
  ])("chiffres changés (%s) : le jeton n'est pas consommé", async (_n, champ) => {
    await sansEcriture(/Les chiffres ont changé/, formulaire(champ));
    expect(redisSet).not.toHaveBeenCalled();
  });

  it("travaux ajoutés depuis l'écran : le restant relu diffère", async () => {
    nonEcrits = 2;
    await sansEcriture(/Les chiffres ont changé/);
  });

  it("budget refusé : jeton intact", async () => {
    contexte.mockReturnValue({
      ...contexte(),
      budgetJour: { valeur: 1, brideur: "test" },
    });
    await sansEcriture(/Budget du jour/);
    expect(redisSet).not.toHaveBeenCalled();
  });

  it("campagne archivée ou déjà lancée", async () => {
    campagne = { ...DRAFT, archivedAt: new Date() };
    await sansEcriture(/n'est plus un brouillon/);
    campagne = { ...DRAFT, status: "running" };
    await sansEcriture(/n'est plus un brouillon/);
  });

  it("identifiant forgé : retour à la page, rien", async () => {
    const u = await envoyer(formulaire({ id: "x';--" }));
    expect(erreur(u)).toBeTruthy();
    expect(u.searchParams.get("lancer")).toBeNull();
    expect(ecrire).not.toHaveBeenCalled();
  });
});

describe("confirmerLancement — succès", () => {
  it("lance, journalise et le dit ; rythme non réduit : non réécrit", async () => {
    const u = await envoyer();
    expect(fait(u)).toBe("« Comptabilité » est lancée.");
    expect(ecrire).toHaveBeenCalledWith("lancer", ID, "draft", {});
    expect(journal).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "content-gen.campaign.launch",
        targetId: ID,
        changes: { statut: "running", rythmeDemande: 3, rythmeReel: 3 },
      }),
    );
    expect(rafraichir).toHaveBeenCalled();
  });

  it("reprise au rythme réduit : écrit, historique, journal « resume », dit à l'écran", async () => {
    campagne = { ...DRAFT, status: "paused", dailyArticles: 10, generatedCount: 5 };
    contexte.mockReturnValue({ ...contexte(), plafondGenerationJour: 4 });
    const u = await envoyer(
      formulaire({ statut: "paused", rythmeAffiche: "4", restantAffiche: "5", maxAffiche: "15" }),
    );
    expect(fait(u)).toContain("« Comptabilité » a repris.");
    expect(fait(u)).toContain("4 articles par jour au lieu de 10");
    expect(ecrire).toHaveBeenCalledWith("reprendre", ID, { rythme: 4 });
    expect(noter).toHaveBeenCalledWith(ID, expect.any(Date), "a@exemple.test");
    expect(journal).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "content-gen.campaign.resume",
        changes: { statut: "running", rythmeDemande: 10, rythmeReel: 4 },
      }),
    );
  });

  it("deux envois simultanés : un seul lancement", async () => {
    const [a, b] = await Promise.all([envoyer(), envoyer()]);
    expect(ecrire).toHaveBeenCalledTimes(1);
    expect([fait(a), fait(b)].filter(Boolean)).toHaveLength(1);
  });

  it("la transaction expire après la bascule : succès, journal écrit une fois", async () => {
    expiration = true;
    expect(fait(await envoyer())).toBe("« Comptabilité » est lancée.");
    expect(journal).toHaveBeenCalledTimes(1);
  });
});
