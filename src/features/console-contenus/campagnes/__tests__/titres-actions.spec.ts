import { beforeEach, describe, expect, it, vi } from "vitest";

const session = vi.fn();
const redisSet = vi.fn();
const creer = vi.fn();
const journal = vi.fn();
const doublon = vi.fn();
const upsert = vi.fn();
const majCampagne = vi.fn();
let campagne: Record<string, unknown> | null;
let cle: { value: unknown } | null;

vi.mock("@/auth", () => ({ auth: async () => session() }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn() }));
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => "pfx-essai" }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../contrat-serveur", () => ({ rafraichirCompteurs: vi.fn() }));
const memoire = new Map<string, string>();
vi.mock("@/lib/redis", () => ({
  redis: {
    set: async (cle: string, valeur: string, ...a: unknown[]) => {
      const r = await redisSet(cle, valeur, ...a);
      memoire.set(cle, valeur);
      return r;
    },
    get: async (cle: string) => memoire.get(cle) ?? null,
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        $executeRaw: async () => 1,
        coverageCampaign: {
          findUnique: async () => campagne,
          findFirst: (...a: unknown[]) => doublon(...a),
          updateMany: (...a: unknown[]) => majCampagne(...a),
        },
        contentGenConfig: {
          findUnique: async () => cle,
          upsert: (...a: unknown[]) => upsert(...a),
        },
      }),
  },
}));
vi.mock("@/server/actions/content-gen/campaign-wizard", () => ({
  createCampaignFromWizard: (...a: unknown[]) => creer(...a),
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({
  logActivity: (...a: unknown[]) => journal(...a),
}));

import { lireSaisie } from "../garde-saisie";
import { creerBrouillonTitres, enregistrerTitres } from "../titres-actions";

const ID = "cabc0000000000000000000001";
const titre = (n: number) => `Journée IA : un sujet de travail très concret numéro ${n}`;
const utilisateur = (role: string) => ({ user: { id: "u1", email: "a@exemple.test", role } });
const DEBUT = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);

function creation(extra: Record<string, string> = {}): FormData {
  const f = new FormData();
  const champs = {
    theme: "offre:journee-ia",
    famille: "guides",
    nombre: "10",
    rythme: "1",
    debut: DEBUT,
    jeton: "jeton-0123456789abcdef",
    titres: `${titre(1)}\n${titre(2)}\n`,
    ...extra,
  };
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}
function modification(titres: string): FormData {
  const f = new FormData();
  f.set("id", ID);
  f.set("titres", titres);
  return f;
}

async function envoyer(action: (f: FormData) => Promise<void>, f: FormData): Promise<URL> {
  try {
    await action(f);
  } catch (e) {
    const m = (e as Error).message;
    if (m.startsWith("NEXT_REDIRECT:")) return new URL(m.slice(14), "http://x");
    throw e;
  }
  throw new Error("pas de redirection");
}
const erreur = (u: URL) => u.searchParams.get("erreur");
const REFUS_ROLE = "Votre rôle ne permet pas cette action.";

beforeEach(() => {
  vi.clearAllMocks();
  memoire.clear();
  session.mockReturnValue(utilisateur("admin"));
  redisSet.mockResolvedValue("OK");
  doublon.mockResolvedValue(null);
  creer.mockResolvedValue({ ok: true, campaignId: ID, status: "draft" });
  majCampagne.mockResolvedValue({ count: 1 });
  campagne = {
    status: "draft",
    archivedAt: null,
    contentTypeWeights: { blog_from_title: 100 },
  };
  cle = { value: { version: 1, offre: "Journée IA", titres: [titre(1)] } };
});

describe.each(["secretaire", "responsable_qualite", "reader"])("rôle %s", (role) => {
  it("ne crée ni ne modifie rien", async () => {
    session.mockReturnValue(utilisateur(role));
    expect(erreur(await envoyer(creerBrouillonTitres, creation()))).toBe(REFUS_ROLE);
    expect(erreur(await envoyer(enregistrerTitres, modification(titre(1))))).toBe(REFUS_ROLE);
    expect(creer).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
    expect(majCampagne).not.toHaveBeenCalled();
  });
});

describe("creerBrouillonTitres", () => {
  it("crée un BROUILLON avec ses titres et ouvre « Lancer »", async () => {
    const u = await envoyer(creerBrouillonTitres, creation());
    expect(creer).toHaveBeenCalledTimes(1);
    expect(creer.mock.calls[0]![0]).toMatchObject({
      action: "draft",
      totalTargetCount: 2,
      listeTitres: { offre: "Journée IA", titres: [titre(1), titre(2)] },
    });
    expect(u.searchParams.get("lancer")).toBe(ID);
    expect(u.hash).toBe("#lancer");
  });

  it("saisie imparfaite : ENREGISTRÉE quand même", async () => {
    await envoyer(creerBrouillonTitres, creation({ titres: "court" }));
    expect(creer.mock.calls[0]![0]).toMatchObject({
      listeTitres: { titres: ["court"] },
    });
  });

  it("zone vide, liste trop longue : rien n'est créé", async () => {
    expect(erreur(await envoyer(creerBrouillonTitres, creation({ titres: " \n " })))).toBe(
      "Ajoutez au moins un titre.",
    );
    const trop = Array.from({ length: 201 }, () => "a").join("\n");
    expect(erreur(await envoyer(creerBrouillonTitres, creation({ titres: trop })))).toBe(
      "Liste trop longue : 200 lignes au plus. Rien n'a été enregistré.",
    );
    expect(creer).not.toHaveBeenCalled();
  });

  it("jeton rejoué : rien n'est créé", async () => {
    redisSet.mockResolvedValue(null);
    expect(erreur(await envoyer(creerBrouillonTitres, creation()))).toMatch(/déjà été envoyé/);
    expect(creer).not.toHaveBeenCalled();
  });
});

describe("enregistrerTitres", () => {
  it("brouillon : liste et total écrits dans la même transaction, gardés sur « draft »", async () => {
    const u = await envoyer(enregistrerTitres, modification(`${titre(3)}\n${titre(4)}`));
    expect(u.searchParams.get("fait")).toBe("Titres enregistrés : 2 articles.");
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(majCampagne).toHaveBeenCalledWith({
      where: { id: ID, status: "draft", archivedAt: null },
      data: { totalTargetCount: 2, estimatedCostUsd: 3 },
    });
    expect(journal).toHaveBeenCalledTimes(1);
  });

  it("hors brouillon : refus, rien n'est écrit", async () => {
    campagne = { ...campagne, status: "paused" };
    expect(erreur(await envoyer(enregistrerTitres, modification(titre(1))))).toBe(
      "Les titres ne se modifient plus après le lancement.",
    );
    expect(upsert).not.toHaveBeenCalled();
    expect(majCampagne).not.toHaveBeenCalled();
  });

  it("campagne sans liste de titres : pas transformée", async () => {
    cle = null;
    expect(erreur(await envoyer(enregistrerTitres, modification(titre(1))))).toMatch(
      /pas de liste de titres/,
    );
    expect(upsert).not.toHaveBeenCalled();
  });

  it("brouillon changé entre la lecture et l'écriture : refus, pas de journal", async () => {
    majCampagne.mockResolvedValue({ count: 0 });
    expect(erreur(await envoyer(enregistrerTitres, modification(titre(1))))).toMatch(/a changé/);
    expect(journal).not.toHaveBeenCalled();
  });
});

describe("appel sans session", () => {
  it("s'arrête sans redirection (elle révélerait le préfixe de la console)", async () => {
    session.mockReturnValue(null);
    await expect(creerBrouillonTitres(creation())).resolves.toBeUndefined();
    await expect(enregistrerTitres(modification(titre(1)))).resolves.toBeUndefined();
    expect(creer).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe("saisie conservée après un refus", () => {
  it("création refusée : les titres tapés sont gardés, l'adresse le signale", async () => {
    doublon.mockResolvedValue({ id: ID });
    const tapes = `${titre(7)}\n${titre(8)}`;
    const u = await envoyer(creerBrouillonTitres, creation({ titres: tapes }));
    expect(creer).not.toHaveBeenCalled();
    expect(u.searchParams.get("saisie")).toBe("1");
    expect(erreur(u)).not.toContain("sujets proposés");
    expect(await lireSaisie("u1", "nouvelle")).toBe(tapes);
  });

  it("enregistrement refusé : les titres tapés sont gardés pour cette campagne", async () => {
    campagne = { ...campagne, status: "running" };
    const u = await envoyer(enregistrerTitres, modification(titre(9)));
    expect(u.searchParams.get("saisie")).toBe("1");
    expect(await lireSaisie("u1", ID)).toBe(titre(9));
  });

  it("Redis en panne : l'écran dit que la zone a été réinitialisée", async () => {
    redisSet.mockRejectedValue(new Error("panne"));
    const u = await envoyer(creerBrouillonTitres, creation({ titres: " " }));
    expect(u.searchParams.get("saisie")).toBeNull();
    expect(erreur(u)).toContain("sujets proposés");
  });
});

describe("deux personnes sur le même brouillon", () => {
  it("liste changée entre-temps : rien n'est écrasé", async () => {
    const f = modification(titre(5));
    f.set("titresEmpreinte", "0000000000000000");
    expect(erreur(await envoyer(enregistrerTitres, f))).toContain("modifiée entre-temps");
    expect(upsert).not.toHaveBeenCalled();
  });
});
