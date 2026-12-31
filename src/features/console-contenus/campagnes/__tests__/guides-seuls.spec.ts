// Guides ET Villes cochées, plus aucune ville sans article : la campagne est proposée avec les
// guides seulement, et le brouillon comme le lancement suivent la même règle.
import { beforeEach, describe, expect, it, vi } from "vitest";

const creer = vi.fn();
const lancer = vi.fn();
const contexte = vi.fn();

vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: "admin" } }) }));
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => "pfx-essai" }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../../contrat-serveur", () => ({ rafraichirCompteurs: vi.fn() }));
vi.mock("@/lib/redis", () => ({ redis: { set: async () => "OK" } }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({ $executeRaw: async () => 1, coverageCampaign: { findFirst: async () => null } }),
  },
}));
vi.mock("../lire-nouvelle", () => ({ lireContexteNouvelle: async () => contexte() }));
vi.mock("@/server/actions/content-gen/campaign-wizard", () => ({
  createCampaignFromWizard: (...a: unknown[]) => creer(...a),
}));
vi.mock("@/server/actions/content-gen/coverage", () => ({
  pauseCampaign: vi.fn(),
  resumeCampaign: vi.fn(),
}));
vi.mock("@/server/content-gen/campaigns/lancement", async (reel) => ({
  ...((await reel()) as object),
  basculerLancement: async (...a: unknown[]) => {
    await lancer(...a);
    return { statut: "running", recurringSchedule: null };
  },
}));
vi.mock("@/server/actions/content-gen/_auth", () => ({
  requireAdmin: async () => ({ userId: "u1", email: "a@x.test", role: "admin" }),
}));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));

import { brouillonNouvelleCampagne, lancerNouvelleCampagne } from "../actions";
import { planifierNouvelle, type ContexteNouvelle, type EntreesNouvelle } from "../nouvelle-pure";

const PHRASE =
  "Toutes les villes de cette région ont déjà un article : la campagne ne contiendra que des guides.";
const DEBUT = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);

const ctx = (articles: number): ContexteNouvelle => ({
  maintenant: new Date(),
  villes: ["rennes", "brest"].map((slug) => ({
    slug,
    region: "bretagne",
    population: 100,
    articles,
  })),
  plafondGenerationJour: 3,
  dejaUtiliseJour: 0,
  budgetJour: { valeur: 1000, brideur: "la valeur par défaut" },
  relectureObligatoire: true,
});

const entrees = (sur: Partial<EntreesNouvelle> = {}): EntreesNouvelle => ({
  theme: "secteur:btp_immobilier",
  familles: ["guides", "villes"],
  region: "bretagne",
  nombre: 8,
  rythme: 1,
  debut: DEBUT,
  ...sur,
});

describe("récapitulatif, toutes les villes déjà couvertes", () => {
  it.each([8, 1])("Guides + Villes, %i article(s) : guides seuls, phrase dite", (nombre) => {
    const p = planifierNouvelle(entrees({ nombre }), ctx(1));
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.campagnes.map((c) => [c.famille, c.nombre])).toEqual([["guides", nombre]]);
    expect(p.recap.alertes).toContain(PHRASE);
    expect(p.recap.guidesSeuls).toBe(true);
  });

  it("Villes seule : le refus reste", () => {
    const p = planifierNouvelle(entrees({ familles: ["villes"] }), ctx(1));
    expect(p).toEqual({
      ok: false,
      message:
        "Toutes les villes dans cette région ont déjà un article : un article par ville, jamais deux fois. Choisissez une autre région ou décochez Villes.",
    });
  });
});

let jeton = 0;
function formulaire(guidesSeulsAffiche: "0" | "1"): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    theme: "secteur:btp_immobilier",
    region: "bretagne",
    nombre: "8",
    rythme: "1",
    debut: DEBUT,
    maxAffiche: "999999999",
    guidesSeulsAffiche,
    jeton: `jeton-${++jeton}-abcdefghijklmnop`,
  })) {
    f.append(k, v);
  }
  f.append("famille", "guides");
  f.append("famille", "villes");
  return f;
}

const destination = (p: Promise<void>): Promise<string> =>
  p.then(
    () => "",
    (e: Error) => decodeURIComponent(e.message.replace(/\+/g, " ")),
  );

beforeEach(() => {
  creer.mockReset().mockResolvedValue({ ok: true, campaignId: "c1", status: "draft" });
  lancer.mockReset();
  contexte.mockReset().mockReturnValue(ctx(1));
});

describe.each([
  ["brouillon", brouillonNouvelleCampagne, 0],
  ["lancement", lancerNouvelleCampagne, 1],
])("%s", (_nom, action, lancements) => {
  it("une seule campagne de guides, comme au récapitulatif", async () => {
    expect(await destination(action(formulaire("1")))).toContain("fait=");
    expect(creer).toHaveBeenCalledTimes(1);
    expect(creer.mock.calls[0]![0]).toMatchObject({
      totalTargetCount: 8,
      villeScopeMode: "global_queue",
      customVilleSlugs: [],
    });
    expect(lancer).toHaveBeenCalledTimes(lancements);
  });

  it("villes épuisées depuis l'écran (Guides + Villes annoncées) : rien n'est créé", async () => {
    expect(await destination(action(formulaire("0")))).toContain("Les chiffres ont changé");
    expect(creer).not.toHaveBeenCalled();
  });

  it("villes épuisées entre les deux lectures, sous le verrou : rien n'est créé", async () => {
    contexte.mockReturnValueOnce(ctx(0));
    expect(await destination(action(formulaire("0")))).toContain("Les chiffres ont changé");
    expect(creer).not.toHaveBeenCalled();
  });
});
