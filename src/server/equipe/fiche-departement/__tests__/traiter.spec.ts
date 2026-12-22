// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));

import { ErreurRecherche } from "../appel-recherche";
import type { FicheDepartement } from "../schema";
import { traiterFicheDepartement, type DependancesTraitement } from "../traiter";
import { prendreVerrouFiche } from "../verrou";

const MAINTENANT = new Date("2026-12-21T10:00:00Z");

function ficheOk(code = "38"): FicheDepartement {
  return {
    version: 1,
    code,
    secteurs: [],
    metiers: [],
    villes: [],
    chiffres: [],
    controle: { le: MAINTENANT.toISOString(), essais: 0, prochainEssaiLe: null, motifs: [] },
  };
}

function monter(surcharge: Partial<DependancesTraitement> = {}) {
  const appels = {
    rechercher: vi.fn(async () => ({
      brut: {},
      pages: [],
      usage: { jetonsEntree: 10, jetonsSortie: 5, recherches: 1, lectures: 0 },
      reprises: 0,
    })),
    enregistrer: vi.fn(async () => ({ ecrit: true as const, statut: "published" as const })),
    rafraichir: vi.fn(async () => true),
    solder: vi.fn(async () => undefined),
    solderCoupure: vi.fn(async () => undefined),
    liberer: vi.fn(async () => undefined),
    reserver: vi.fn(async () => ({ ok: true as const, id: "r1", reserveUsd: 1.5 })),
    liberer_verrou: vi.fn(async () => undefined),
  };
  const deps: DependancesTraitement = {
    actif: async () => true,
    lireEtat: async () => null,
    prendreVerrou: async () => ({ jeton: "j", liberer: appels.liberer_verrou }),
    reserver: appels.reserver,
    rechercher: appels.rechercher as unknown as DependancesTraitement["rechercher"],
    contexte: async () => ({ nomDepartement: "Isère", villesDuDepartement: [] }),
    controler: () => ({ fiche: ficheOk(), motifs: [], publiable: true }),
    enregistrer: appels.enregistrer as unknown as DependancesTraitement["enregistrer"],
    solder: appels.solder,
    solderCoupure: appels.solderCoupure,
    liberer: appels.liberer,
    rafraichir: appels.rafraichir,
    maintenant: () => MAINTENANT,
    ...surcharge,
  };
  return { appels, deps };
}

describe("traiterFicheDepartement", () => {
  it("interrupteur éteint : aucun appel, aucune réservation", async () => {
    const { appels, deps } = monter({ actif: async () => false });
    expect(await traiterFicheDepartement("38", deps)).toBe("eteint");
    expect(appels.reserver).not.toHaveBeenCalled();
    expect(appels.rechercher).not.toHaveBeenCalled();
  });

  it("code inconnu : refus avant tout", async () => {
    const { appels, deps } = monter();
    expect(await traiterFicheDepartement("99", deps)).toBe("code_invalide");
    expect(appels.rechercher).not.toHaveBeenCalled();
  });

  it.each([
    ["published", ficheOk(), "deja_publiee"],
    ["archived", null, "archivee"],
  ] as const)(
    "fiche %s : fin sans appel (2e signature = 0 appel)",
    async (statut, fiche, issue) => {
      const { appels, deps } = monter({ lireEtat: async () => ({ statut, fiche }) });
      expect(await traiterFicheDepartement("38", deps)).toBe(issue);
      expect(appels.rechercher).not.toHaveBeenCalled();
      expect(appels.reserver).not.toHaveBeenCalled();
    },
  );

  it("brouillon à 3 essais : fin ; brouillon dont le prochain essai est futur : fin", async () => {
    const f3 = { ...ficheOk(), controle: { ...ficheOk().controle, essais: 3 } };
    const a = monter({ lireEtat: async () => ({ statut: "draft", fiche: f3 }) });
    expect(await traiterFicheDepartement("38", a.deps)).toBe("essais_epuises");
    const futur = new Date(MAINTENANT.getTime() + 86_400_000).toISOString();
    const fF = {
      ...ficheOk(),
      controle: { ...ficheOk().controle, essais: 1, prochainEssaiLe: futur },
    };
    const b = monter({ lireEtat: async () => ({ statut: "draft", fiche: fF }) });
    expect(await traiterFicheDepartement("38", b.deps)).toBe("essai_pas_encore_du");
    expect(a.appels.rechercher).not.toHaveBeenCalled();
    expect(b.appels.rechercher).not.toHaveBeenCalled();
  });

  it("brouillon dont l'essai est dû : recherche relancée avec essais + 1", async () => {
    const passe = new Date(MAINTENANT.getTime() - 86_400_000).toISOString();
    const f = {
      ...ficheOk(),
      controle: { ...ficheOk().controle, essais: 1, prochainEssaiLe: passe },
    };
    const { appels, deps } = monter({ lireEtat: async () => ({ statut: "draft", fiche: f }) });
    expect(await traiterFicheDepartement("38", deps)).toBe("publiee");
    const ecrite = (appels.enregistrer.mock.calls[0] as unknown[])[0] as FicheDepartement;
    expect(ecrite.controle.essais).toBe(2);
  });

  it("verrou tenu : aucun appel", async () => {
    const { appels, deps } = monter({ prendreVerrou: async () => null });
    expect(await traiterFicheDepartement("38", deps)).toBe("verrou_tenu");
    expect(appels.rechercher).not.toHaveBeenCalled();
  });

  it("fiche publiée entre-temps (relue sous verrou) : fin, verrou relâché", async () => {
    let n = 0;
    const { appels, deps } = monter({
      lireEtat: async () => (++n === 1 ? null : { statut: "published", fiche: ficheOk() }),
    });
    expect(await traiterFicheDepartement("38", deps)).toBe("deja_publiee_apres_verrou");
    expect(appels.rechercher).not.toHaveBeenCalled();
    expect(appels.liberer_verrou).toHaveBeenCalledTimes(1);
  });

  it("deux tâches simultanées sur le même département = 1 appel", async () => {
    const tenus = new Set<string>();
    const prendreVerrou = async (c: string) => {
      if (tenus.has(c)) return null;
      tenus.add(c);
      return { jeton: "j", liberer: async () => void tenus.delete(c) };
    };
    const base = monter({ prendreVerrou });
    base.appels.rechercher.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 20));
      return {
        brut: {},
        pages: [],
        usage: { jetonsEntree: 1, jetonsSortie: 1, recherches: 0, lectures: 0 },
        reprises: 0,
      };
    });
    const [a, b] = await Promise.all([
      traiterFicheDepartement("38", base.deps),
      traiterFicheDepartement("38", base.deps),
    ]);
    expect([a, b].sort()).toEqual(["publiee", "verrou_tenu"]);
    expect(base.appels.rechercher).toHaveBeenCalledTimes(1);
  });

  it.each(["plafond_absent", "plafond_jour", "plafond_mois"] as const)(
    "%s : aucune recherche, aucun essai compté",
    async (motif) => {
      const { appels, deps } = monter({ reserver: async () => ({ ok: false, motif }) });
      expect(await traiterFicheDepartement("38", deps)).toBe(motif);
      expect(appels.rechercher).not.toHaveBeenCalled();
      expect(appels.enregistrer).not.toHaveBeenCalled();
    },
  );

  it("interrupteur éteint à la réservation : traité comme plafond_absent, rien d'envoyé ni d'écrit", async () => {
    const { appels, deps } = monter({
      reserver: async () => ({ ok: false, motif: "interrupteur_eteint" }),
    });
    expect(await traiterFicheDepartement("38", deps)).toBe("plafond_absent");
    expect(appels.rechercher).not.toHaveBeenCalled();
    expect(appels.enregistrer).not.toHaveBeenCalled();
  });

  it("plafond_appel : non facturable, réservation libérée, brouillon daté avec le motif, pas de solde", async () => {
    const { appels, deps } = monter();
    appels.rechercher.mockRejectedValueOnce(new ErreurRecherche("plafond_appel", false));
    expect(await traiterFicheDepartement("38", deps)).toBe("erreur_appel");
    expect(appels.liberer).toHaveBeenCalledWith("r1");
    expect(appels.solder).not.toHaveBeenCalled();
    expect(appels.solderCoupure).not.toHaveBeenCalled();
    const [fiche, statut] = appels.enregistrer.mock.calls[0] as unknown as [
      { controle: { motifs: string[]; essais: number; prochainEssaiLe: string } },
      string,
    ];
    expect(statut).toBe("draft");
    expect(fiche.controle.motifs).toEqual(["appel_plafond_appel"]);
    expect(fiche.controle.essais).toBe(1);
    expect(new Date(fiche.controle.prochainEssaiLe).getTime()).toBeGreaterThan(
      MAINTENANT.getTime(),
    );
    expect(appels.rafraichir).not.toHaveBeenCalled();
  });

  it("aucune clé utilisable : réservation libérée, aucun brouillon, pas un essai", async () => {
    const { appels, deps } = monter();
    appels.rechercher.mockRejectedValueOnce(new ErreurRecherche("cles_indisponibles", false));
    expect(await traiterFicheDepartement("38", deps)).toBe("cles_indisponibles");
    expect(appels.liberer).toHaveBeenCalledWith("r1");
    expect(appels.enregistrer).not.toHaveBeenCalled();
    expect(appels.rafraichir).not.toHaveBeenCalled();
  });

  it("échec technique facturable : réservation soldée, brouillon essais + 1 à 7 jours, aucune page rafraîchie", async () => {
    const { appels, deps } = monter();
    appels.rechercher.mockRejectedValueOnce(
      new ErreurRecherche("tronque", true, {
        jetonsEntree: 100,
        jetonsSortie: 50,
        recherches: 2,
        lectures: 1,
      }),
    );
    expect(await traiterFicheDepartement("38", deps)).toBe("erreur_appel");
    expect(appels.solder).toHaveBeenCalledTimes(1);
    const [fiche, statut] = appels.enregistrer.mock.calls[0] as unknown as [
      FicheDepartement,
      string,
    ];
    expect(statut).toBe("draft");
    expect(fiche.controle.essais).toBe(1);
    expect(fiche.controle.prochainEssaiLe).toBe(
      new Date(MAINTENANT.getTime() + 7 * 86_400_000).toISOString(),
    );
    expect(appels.rafraichir).not.toHaveBeenCalled();
  });

  it("coupure : la réservation reste au moins au maximum (solderCoupure)", async () => {
    const { appels, deps } = monter();
    appels.rechercher.mockRejectedValueOnce(
      new ErreurRecherche("delai", true, undefined, true, undefined, 2.2),
    );
    await traiterFicheDepartement("38", deps);
    expect(appels.solderCoupure).toHaveBeenCalledWith("r1", 1.5, 2.2);
    expect(appels.solder).not.toHaveBeenCalled();
  });

  it("contrôle insuffisant : brouillon avec motifs, essais + 1, aucune page rafraîchie", async () => {
    const { appels, deps } = monter({
      controler: () => ({ fiche: ficheOk(), motifs: ["seuil_non_atteint"], publiable: false }),
      enregistrer: vi.fn(async () => ({ ecrit: true as const, statut: "draft" as const })),
    });
    expect(await traiterFicheDepartement("38", deps)).toBe("brouillon");
    const [fiche, statut] = (deps.enregistrer as ReturnType<typeof vi.fn>).mock
      .calls[0] as unknown as [FicheDepartement, string];
    expect(statut).toBe("draft");
    expect(fiche.controle.essais).toBe(1);
    expect(fiche.controle.prochainEssaiLe).not.toBeNull();
    expect(appels.rafraichir).not.toHaveBeenCalled();
  });

  it("publication : rafraîchissement du département après l'écriture ; un rafraîchissement en panne ne change rien", async () => {
    const a = monter();
    expect(await traiterFicheDepartement("38", a.deps)).toBe("publiee");
    expect(a.appels.rafraichir).toHaveBeenCalledWith("38");
    expect(a.appels.solder).toHaveBeenCalledTimes(1);
    const b = monter({
      rafraichir: async () => {
        throw new Error("x");
      },
    });
    expect(await traiterFicheDepartement("38", b.deps)).toBe("publiee");
  });

  it("écriture refusée (fiche archivée entre-temps) : rien n'est rafraîchi", async () => {
    const { appels, deps } = monter({
      enregistrer: async () => ({ ecrit: false, raison: "archivee" }),
    });
    expect(await traiterFicheDepartement("38", deps)).toBe("ecriture_refusee");
    expect(appels.rafraichir).not.toHaveBeenCalled();
  });

  it("le verrou est relâché même si tout lève", async () => {
    const { appels, deps } = monter({
      contexte: async () => {
        throw new Error("base HS");
      },
    });
    expect(await traiterFicheDepartement("38", deps)).toBe("panne");
    expect(appels.liberer_verrou).toHaveBeenCalledTimes(1);
  });

  it("la recherche ne reçoit que le nom et le code du département, et la réservation (le plafond par appel en vient)", async () => {
    const { appels, deps } = monter();
    await traiterFicheDepartement("38", deps);
    expect(appels.rechercher).toHaveBeenCalledWith({
      code: "38",
      nomDepartement: "Isère",
      reservation: { ok: true, id: "r1", reserveUsd: 1.5 },
    });
  });
});

describe("prendreVerrouFiche", () => {
  it("SET NX EX, refus si tenu, relâche seulement son jeton", async () => {
    const pris = new Map<string, string>();
    const client = {
      set: vi.fn(async (...a: unknown[]) => {
        const [cle, val] = a as [string, string];
        if (pris.has(cle)) return null;
        pris.set(cle, val);
        return "OK";
      }),
      eval: vi.fn(async (...a: unknown[]) => {
        const [, , cle, jeton] = a as [string, number, string, string];
        if (pris.get(cle) === jeton) pris.delete(cle);
        return 1;
      }),
    };
    const v1 = await prendreVerrouFiche("2A", client, "a");
    expect(v1).not.toBeNull();
    expect(client.set.mock.calls[0]?.slice(2)).toEqual(["EX", 600, "NX"]);
    expect(await prendreVerrouFiche("2A", client, "b")).toBeNull();
    await v1!.liberer();
    expect(await prendreVerrouFiche("2A", client, "c")).not.toBeNull();
  });

  it("Redis en panne : pas de verrou (fermé)", async () => {
    const client = {
      set: async () => {
        throw new Error("down");
      },
      eval: async () => 0,
    };
    expect(await prendreVerrouFiche("38", client, "a")).toBeNull();
  });
});
