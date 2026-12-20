import { beforeEach, describe, expect, it, vi } from "vitest";

const role = vi.fn();
const creer = vi.fn();
const lancer = vi.fn();
const revalidatePath = vi.fn();
const rafraichirCompteurs = vi.fn();
const pause = vi.fn();
const redisSet = vi.fn();
const dejaCree = vi.fn();
const contexte = vi.fn();
const prefixe = vi.fn((): string | null => "pfx-essai");

vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: role() } }) }));
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => prefixe() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("../../contrat-serveur", () => ({ rafraichirCompteurs: () => rafraichirCompteurs() }));
vi.mock("@/lib/redis", () => ({ redis: { set: (...a: unknown[]) => redisSet(...a) } }));
vi.mock("@/lib/prisma", () => ({
  prisma: { coverageCampaign: { findFirst: (...a: unknown[]) => dejaCree(...a) } },
}));
vi.mock("../lire-nouvelle", () => ({
  lireContexteNouvelle: async () => contexte(),
}));
const contexteParDefaut = () => ({
  maintenant: new Date(),
  villes: [
    { slug: "rennes", region: "bretagne", population: 220, articles: 0 },
    { slug: "brest", region: "bretagne", population: 140, articles: 0 },
    { slug: "quimper", region: "bretagne", population: 63, articles: 0 },
  ],
  plafondGenerationJour: 3,
  dejaUtiliseJour: 0,
  budgetJour: { valeur: 15, brideur: "la valeur par défaut" },
  relectureObligatoire: true,
});
vi.mock("@/server/actions/content-gen/campaign-wizard", () => ({
  createCampaignFromWizard: (...a: unknown[]) => creer(...a),
}));
vi.mock("@/server/actions/content-gen/coverage", () => ({
  launchCampaign: (...a: unknown[]) => lancer(...a),
  pauseCampaign: (...a: unknown[]) => pause(...a),
  resumeCampaign: vi.fn(),
}));

import {
  affinerNouvelleCampagne,
  brouillonNouvelleCampagne,
  lancerNouvelleCampagne,
} from "../actions";

const DEBUT = (() => {
  const d = new Date(Date.now() + 3 * 86_400_000);
  return d.toISOString().slice(0, 10);
})();

let compteurJeton = 0;

function formulaire(champs: Record<string, string | string[]> = {}): FormData {
  const f = new FormData();
  const base: Record<string, string | string[]> = {
    theme: "secteur:btp_immobilier",
    famille: "guides",
    nombre: "20",
    rythme: "1",
    debut: DEBUT,
    jeton: `jeton-${++compteurJeton}-abcdefghijklmnop`,
    ...champs,
  };
  for (const [k, v] of Object.entries(base)) {
    for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  }
  return f;
}

async function destination(p: Promise<void>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as Error).message.replace("NEXT_REDIRECT:", "");
  }
  return "";
}

beforeEach(() => {
  role.mockReset().mockReturnValue("admin");
  creer.mockReset();
  lancer.mockReset().mockResolvedValue(undefined);
  pause.mockReset().mockResolvedValue({ ok: true });
  redisSet.mockReset().mockResolvedValue("OK");
  dejaCree.mockReset().mockResolvedValue(null);
  contexte.mockReset().mockImplementation(contexteParDefaut);
  revalidatePath.mockReset();
  rafraichirCompteurs.mockReset();
  prefixe.mockReset().mockReturnValue("pfx-essai");
  let n = 0;
  creer.mockImplementation(async () => ({ ok: true, campaignId: `c${++n}`, status: "draft" }));
});

describe("nouvelle campagne : droits et valeurs forgées", () => {
  it("rôle lecteur refusé : rien n'est créé ni lancé", async () => {
    role.mockReturnValue("lecteur");
    const vers = await destination(lancerNouvelleCampagne(formulaire()));
    expect(vers).toContain("?erreur=");
    expect(creer).not.toHaveBeenCalled();
    expect(lancer).not.toHaveBeenCalled();
  });

  it("préfixe d'administration faux : aucune action", async () => {
    prefixe.mockReturnValue(null);
    await lancerNouvelleCampagne(formulaire());
    expect(creer).not.toHaveBeenCalled();
    expect(lancer).not.toHaveBeenCalled();
  });

  it.each([
    ["thème forgé", { theme: "secteur:inconnu" }],
    ["nombre hors bornes", { nombre: "9999" }],
    ["rythme hors bornes", { rythme: "50" }],
    ["début passé", { debut: "2020-01-01" }],
    ["Actualités forgée", { famille: ["actus"] }],
  ])(
    "%s : refusé par la validation, retour au formulaire, rien n'est lancé",
    async (_n, champs) => {
      const vers = await destination(lancerNouvelleCampagne(formulaire(champs)));
      expect(vers).toContain("nouvelle=1");
      expect(vers).toContain("erreur=");
      expect(vers.endsWith("#nouvelle")).toBe(true);
      expect(creer).not.toHaveBeenCalled();
      expect(lancer).not.toHaveBeenCalled();
    },
  );
});

describe("nouvelle campagne : création", () => {
  it("lancer, Guides seul : un brouillon créé, puis lancé ; rafraîchissement", async () => {
    const vers = await destination(lancerNouvelleCampagne(formulaire()));
    expect(creer).toHaveBeenCalledTimes(1);
    expect(creer.mock.calls[0]![0]).toMatchObject({
      action: "draft",
      totalTargetCount: 20,
      villeScopeMode: "global_queue",
    });
    expect(lancer).toHaveBeenCalledWith("c1", "draft");
    expect(revalidatePath).toHaveBeenCalledWith("/fr/pfx-essai/contenus/campagnes");
    expect(rafraichirCompteurs).toHaveBeenCalledTimes(1);
    expect(vers).toContain("/fr/pfx-essai/contenus/campagnes?fait=");
  });

  it("brouillon : créé, jamais lancé", async () => {
    const vers = await destination(brouillonNouvelleCampagne(formulaire()));
    expect(creer).toHaveBeenCalledTimes(1);
    expect(lancer).not.toHaveBeenCalled();
    expect(vers).toContain("fait=");
  });

  it("affiner : brouillon créé, puis ouverture de la fiche dans l'assistant", async () => {
    const vers = await destination(affinerNouvelleCampagne(formulaire()));
    expect(lancer).not.toHaveBeenCalled();
    expect(vers).toBe("/fr/pfx-essai/content-gen/coverage/c1");
  });

  it("Guides + Villes : deux brouillons d'abord, puis les deux lancements", async () => {
    await destination(
      lancerNouvelleCampagne(
        formulaire({ famille: ["guides", "villes"], region: "bretagne", nombre: "8" }),
      ),
    );
    expect(creer).toHaveBeenCalledTimes(2);
    expect(
      creer.mock.calls.map((c) => (c[0] as { villeScopeMode: string }).villeScopeMode),
    ).toEqual(["global_queue", "custom_subset"]);
    expect(lancer.mock.calls).toEqual([
      ["c1", "draft"],
      ["c2", "draft"],
    ]);
    // Les créations précèdent les lancements.
    expect(Math.max(...creer.mock.invocationCallOrder)).toBeLessThan(
      Math.min(...lancer.mock.invocationCallOrder),
    );
  });
});

describe("nouvelle campagne : la 2e création échoue", () => {
  it("la 1re reste en brouillon, launchCampaign n'est JAMAIS appelé, le message le dit", async () => {
    creer
      .mockReset()
      .mockResolvedValueOnce({ ok: true, campaignId: "c1", status: "draft" })
      .mockResolvedValueOnce({ ok: false, message: "Refus métier." });
    const vers = await destination(
      lancerNouvelleCampagne(
        formulaire({ famille: ["guides", "villes"], region: "bretagne", nombre: "8" }),
      ),
    );
    expect(creer).toHaveBeenCalledTimes(2);
    expect(lancer).not.toHaveBeenCalled();
    const message = decodeURIComponent(vers).replace(/\+/g, " ");
    expect(message).toContain("Une seule des deux campagnes a été créée, rien n'est lancé");
    expect(message).toContain("brouillon");
  });

  it("la 2e création lève une erreur : même résultat, rien n'est lancé", async () => {
    creer
      .mockReset()
      .mockResolvedValueOnce({ ok: true, campaignId: "c1", status: "draft" })
      .mockRejectedValueOnce(new Error("boom"));
    const vers = await destination(
      lancerNouvelleCampagne(
        formulaire({ famille: ["guides", "villes"], region: "bretagne", nombre: "8" }),
      ),
    );
    expect(lancer).not.toHaveBeenCalled();
    expect(vers).toContain("erreur=");
  });

  it("la 1re création échoue : rien n'est créé après, rien n'est lancé", async () => {
    creer.mockReset().mockResolvedValue({ ok: false, message: "Refus métier." });
    await destination(
      lancerNouvelleCampagne(
        formulaire({ famille: ["guides", "villes"], region: "bretagne", nombre: "8" }),
      ),
    );
    expect(creer).toHaveBeenCalledTimes(1);
    expect(lancer).not.toHaveBeenCalled();
  });
});

describe("nouvelle campagne : le serveur recalcule tout", () => {
  it("les valeurs « calculées » envoyées en plus sont ignorées", async () => {
    await destination(
      brouillonNouvelleCampagne(
        formulaire({
          totalTargetCount: "5000",
          coutEstime: "0",
          dailyArticles: "500",
          contentTypeWeights: '{"blog_from_rss":100}',
          customVilleSlugs: "grenoble",
        }),
      ),
    );
    const envoye = creer.mock.calls[0]![0] as Record<string, unknown>;
    expect(envoye["totalTargetCount"]).toBe(20);
    expect(envoye["dailyArticles"]).toBe(1);
    expect(envoye["customVilleSlugs"]).toEqual([]);
    expect(Object.keys(envoye["contentTypeWeights"] as object)).not.toContain("blog_from_rss");
  });

  it("Villes seul au-delà des villes disponibles : refus, rien n'est créé", async () => {
    const vers = await destination(
      lancerNouvelleCampagne(formulaire({ famille: "villes", region: "bretagne", nombre: "10" })),
    );
    expect(creer).not.toHaveBeenCalled();
    expect(vers).toContain("erreur=");
  });
});

describe("nouvelle campagne : idempotence (double envoi)", () => {
  it("le même jeton envoyé deux fois : la seconde fois ne crée rien", async () => {
    redisSet.mockReset().mockResolvedValueOnce("OK").mockResolvedValueOnce(null);
    const champs = { jeton: "jeton-unique-abcdefghijklmnop" };
    await destination(lancerNouvelleCampagne(formulaire(champs)));
    expect(creer).toHaveBeenCalledTimes(1);
    const vers = await destination(lancerNouvelleCampagne(formulaire(champs)));
    expect(creer).toHaveBeenCalledTimes(1);
    expect(lancer).toHaveBeenCalledTimes(1);
    expect(decodeURIComponent(vers).replace(/\+/g, " ")).toContain("déjà été envoyé");
    expect(redisSet).toHaveBeenCalledWith(
      "f159:jeton:jeton-unique-abcdefghijklmnop",
      "1",
      "EX",
      600,
      "NX",
    );
  });
  it("« Affiner » répété avec le même jeton : un seul brouillon", async () => {
    redisSet.mockReset().mockResolvedValueOnce("OK").mockResolvedValueOnce(null);
    const champs = { jeton: "jeton-affiner-abcdefghijklmnop" };
    await destination(affinerNouvelleCampagne(formulaire(champs)));
    await destination(affinerNouvelleCampagne(formulaire(champs)));
    expect(creer).toHaveBeenCalledTimes(1);
  });
  it("jeton absent : refusé", async () => {
    const f = formulaire();
    f.delete("jeton");
    await destination(lancerNouvelleCampagne(f));
    expect(creer).not.toHaveBeenCalled();
  });
  it("campagne de même nom et même début créée il y a moins de 10 min : refusé", async () => {
    dejaCree.mockResolvedValue({ id: "existante" });
    const vers = await destination(lancerNouvelleCampagne(formulaire()));
    expect(creer).not.toHaveBeenCalled();
    expect(decodeURIComponent(vers).replace(/\+/g, " ")).toContain("vient d'être créée");
    const where = (dejaCree.mock.calls[0]![0] as { where: Record<string, unknown> }).where;
    expect(where["status"]).toEqual({ in: ["draft", "scheduled", "running"] });
    expect(where["createdAt"]).toHaveProperty("gte");
  });
});

describe("nouvelle campagne : budget du jour", () => {
  it("lancer refusé si le rythme réel × 3 $ dépasse le budget : rien créé", async () => {
    contexte.mockImplementation(() => ({
      ...contexteParDefaut(),
      budgetJour: { valeur: 2, brideur: "test" },
    }));
    const vers = await destination(lancerNouvelleCampagne(formulaire()));
    expect(creer).not.toHaveBeenCalled();
    expect(lancer).not.toHaveBeenCalled();
    expect(decodeURIComponent(vers).replace(/\+/g, " ")).toContain("Budget du jour");
  });
  it("brouillon : accepté même au-dessus du budget", async () => {
    contexte.mockImplementation(() => ({
      ...contexteParDefaut(),
      budgetJour: { valeur: 2, brideur: "test" },
    }));
    await destination(brouillonNouvelleCampagne(formulaire()));
    expect(creer).toHaveBeenCalledTimes(1);
  });
  it("budget relu juste avant launchCampaign : une autre campagne a pris la place, rien n'est lancé", async () => {
    contexte
      .mockReset()
      .mockImplementationOnce(contexteParDefaut)
      .mockImplementation(() => ({ ...contexteParDefaut(), dejaUtiliseJour: 5 }));
    const vers = await destination(lancerNouvelleCampagne(formulaire()));
    expect(creer).toHaveBeenCalledTimes(1);
    expect(lancer).not.toHaveBeenCalled();
    expect(decodeURIComponent(vers).replace(/\+/g, " ")).toContain("Budget du jour");
  });
});

describe("nouvelle campagne : lancement partiel", () => {
  it("la 2e ne se lance pas : la 1re est remise en pause et le message le dit", async () => {
    lancer.mockReset().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("boom"));
    const vers = await destination(
      lancerNouvelleCampagne(
        formulaire({ famille: ["guides", "villes"], region: "bretagne", nombre: "8" }),
      ),
    );
    expect(pause).toHaveBeenCalledTimes(1);
    expect(pause).toHaveBeenCalledWith("c1");
    expect(decodeURIComponent(vers).replace(/\+/g, " ")).toContain("remise en pause");
  });
  it("la pause échoue aussi : le message demande de la mettre en pause à la main", async () => {
    lancer.mockReset().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("boom"));
    pause.mockReset().mockResolvedValue({ ok: false });
    const vers = await destination(
      lancerNouvelleCampagne(
        formulaire({ famille: ["guides", "villes"], region: "bretagne", nombre: "8" }),
      ),
    );
    expect(decodeURIComponent(vers).replace(/\+/g, " ")).toContain("PAS pu être remise en pause");
  });
});

describe("nouvelle campagne : rythme de contrôle et URL de retour", () => {
  it("le rythme affiché diffère du recalcul : retour au récapitulatif, rien n'est lancé", async () => {
    const vers = await destination(lancerNouvelleCampagne(formulaire({ rythmeAffiche: "3" })));
    expect(creer).not.toHaveBeenCalled();
    expect(lancer).not.toHaveBeenCalled();
    expect(vers).toContain("recap=1");
    expect(decodeURIComponent(vers).replace(/\+/g, " ")).toContain(
      "Les chiffres ont changé, vérifiez",
    );
  });
  it("le rythme affiché est celui du recalcul : on continue", async () => {
    await destination(lancerNouvelleCampagne(formulaire({ rythmeAffiche: "1" })));
    expect(creer).toHaveBeenCalledTimes(1);
  });
  it("erreur : valeurs recopiées bornées, 2 familles au plus, liste blanche", async () => {
    const vers = await destination(
      lancerNouvelleCampagne(
        formulaire({
          theme: "secteur:" + "x".repeat(400),
          famille: ["guides", "villes", "a", "b", "c"],
          region: "x".repeat(400),
          nombre: "9999",
        }),
      ),
    );
    expect(vers.length).toBeLessThan(600);
    expect(vers).not.toContain("xxxx");
    expect(vers.match(/famille=/g)?.length).toBe(2);
  });
});
