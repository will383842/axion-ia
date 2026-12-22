// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));

import { ErreurRecherche } from "../appel-recherche";
import type { FicheDepartement } from "../schema";
import type { EtatFiche } from "../stockage";
import {
  raisonDeNePasChercher,
  traiterFicheDepartement,
  type DependancesTraitement,
} from "../traiter";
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
    const [fiche, statut] = appels.enregistrer.mock.calls.at(-1) as unknown as [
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
    // L'essai compté d'avance est rendu : dernière écriture = brouillon à zéro essai, sans délai.
    const [fiche] = appels.enregistrer.mock.calls.at(-1) as unknown as [FicheDepartement];
    expect(fiche.controle.essais).toBe(0);
    expect(fiche.controle.prochainEssaiLe).toBeNull();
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

  it("contexte qui lève : lu AVANT la réservation, rien de réservé, aucun appel, aucune écriture", async () => {
    const ordre: string[] = [];
    const { appels, deps } = monter({
      contexte: async () => {
        ordre.push("contexte");
        throw new Error("base HS");
      },
    });
    appels.reserver.mockImplementation(async () => {
      ordre.push("reserver");
      return { ok: true as const, id: "r1", reserveUsd: 1.5 };
    });
    expect(await traiterFicheDepartement("38", deps)).toBe("panne");
    expect(ordre).toEqual(["contexte"]);
    expect(appels.rechercher).not.toHaveBeenCalled();
    expect(appels.enregistrer).not.toHaveBeenCalled();
  });

  it("contexte lu avant la réservation quand tout va bien", async () => {
    const ordre: string[] = [];
    const { appels, deps } = monter({
      contexte: async () => {
        ordre.push("contexte");
        return { nomDepartement: "Isère", villesDuDepartement: [] };
      },
    });
    appels.reserver.mockImplementation(async () => {
      ordre.push("reserver");
      return { ok: true as const, id: "r1", reserveUsd: 1.5 };
    });
    await traiterFicheDepartement("38", deps);
    expect(ordre).toEqual(["contexte", "reserver"]);
  });

  it("contrôle qui lève après un appel payé : solde unique, brouillon essais + 1, délai de 7 jours", async () => {
    const { appels, deps } = monter({
      controler: () => {
        throw new Error("contrôle HS");
      },
    });
    expect(await traiterFicheDepartement("38", deps)).toBe("erreur_appel");
    expect(appels.solder).toHaveBeenCalledTimes(1);
    expect(appels.solderCoupure).not.toHaveBeenCalled();
    expect(appels.liberer).not.toHaveBeenCalled();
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

  it("solde qui lève après l'appel : solde de coupure, essai compté, délai posé", async () => {
    const { appels, deps } = monter();
    appels.solder.mockRejectedValueOnce(new Error("base HS"));
    expect(await traiterFicheDepartement("38", deps)).toBe("erreur_appel");
    expect(appels.solderCoupure).toHaveBeenCalledTimes(1);
    const [fiche] = appels.enregistrer.mock.calls[0] as unknown as [FicheDepartement];
    expect(fiche.controle.essais).toBe(1);
    expect(fiche.controle.prochainEssaiLe).not.toBeNull();
  });

  it("enregistrement qui lève après un appel payé : essai compté et délai posé, sans double solde", async () => {
    const { appels, deps } = monter();
    appels.enregistrer.mockResolvedValueOnce({ ecrit: true, statut: "draft" } as never);
    appels.enregistrer.mockRejectedValueOnce(new Error("base HS"));
    expect(await traiterFicheDepartement("38", deps)).toBe("erreur_appel");
    expect(appels.solder).toHaveBeenCalledTimes(1);
    expect(appels.solderCoupure).not.toHaveBeenCalled();
    expect(appels.enregistrer).toHaveBeenCalledTimes(3);
    const [fiche, statut] = appels.enregistrer.mock.calls[2] as unknown as [
      FicheDepartement,
      string,
    ];
    expect(statut).toBe("draft");
    expect(fiche.controle.essais).toBe(1);
    expect(fiche.controle.prochainEssaiLe).toBe(
      new Date(MAINTENANT.getTime() + 7 * 86_400_000).toISOString(),
    );
  });

  it("enregistrement refusé après un appel payé : essai compté et délai posé", async () => {
    const { appels, deps } = monter();
    appels.enregistrer.mockResolvedValueOnce({ ecrit: true, statut: "draft" } as never);
    appels.enregistrer.mockResolvedValueOnce({ ecrit: false, raison: "forme_invalide" } as never);
    expect(await traiterFicheDepartement("38", deps)).toBe("ecriture_refusee");
    expect(appels.enregistrer).toHaveBeenCalledTimes(3);
    const [fiche, statut] = appels.enregistrer.mock.calls[2] as unknown as [
      FicheDepartement,
      string,
    ];
    expect(statut).toBe("draft");
    expect(fiche.controle.essais).toBe(1);
    expect(fiche.controle.prochainEssaiLe).not.toBeNull();
    expect(appels.solder).toHaveBeenCalledTimes(1);
  });

  it("panne après l'appel ET écriture impossible : « panne », solde unique", async () => {
    const { appels, deps } = monter({
      controler: () => {
        throw new Error("contrôle HS");
      },
    });
    appels.enregistrer.mockResolvedValueOnce({ ecrit: true, statut: "draft" } as never);
    appels.enregistrer.mockRejectedValue(new Error("base HS"));
    expect(await traiterFicheDepartement("38", deps)).toBe("panne");
    expect(appels.solder).toHaveBeenCalledTimes(1);
    expect(appels.solderCoupure).not.toHaveBeenCalled();
  });

  it("trois pannes de suite (contrôle durablement en erreur) : plus aucun appel payant au quatrième passage", async () => {
    let etat: EtatFiche | null = null;
    let maintenant = MAINTENANT.getTime();
    const { appels, deps } = monter({
      lireEtat: async () => etat,
      maintenant: () => new Date(maintenant),
      controler: () => {
        throw new Error("contrôle HS");
      },
    });
    appels.enregistrer.mockImplementation((async (fiche: FicheDepartement, statut: string) => {
      etat = { statut: statut as "draft", fiche };
      return { ecrit: true as const, statut: statut as "draft" };
    }) as never);
    for (let i = 0; i < 5; i++) {
      await traiterFicheDepartement("38", deps);
      maintenant += 8 * 86_400_000;
    }
    expect(appels.rechercher).toHaveBeenCalledTimes(3);
    expect(appels.solder).toHaveBeenCalledTimes(3);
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

  it("plantage pendant l'appel : l'essai est déjà compté (brouillon « en cours » écrit avant l'appel)", async () => {
    const { appels, deps } = monter();
    let ecritAvantAppel: FicheDepartement | null = null;
    appels.rechercher.mockImplementationOnce((async () => {
      ecritAvantAppel = (appels.enregistrer.mock.calls[0] as unknown[])[0] as FicheDepartement;
      throw new Error("processus tué");
    }) as never);
    // Le processus ne revient jamais : on ne regarde que l'état laissé avant l'appel.
    await traiterFicheDepartement("38", deps);
    const f = ecritAvantAppel as unknown as FicheDepartement;
    expect(f.controle.essais).toBe(1);
    expect(f.controle.prochainEssaiLe).toBe(
      new Date(MAINTENANT.getTime() + 7 * 86_400_000).toISOString(),
    );
    expect(f.controle.motifs).toEqual(["en_cours"]);
    // Départ à 2 essais faits : le plantage laisse 3, donc plus aucun appel au passage suivant.
    expect(
      raisonDeNePasChercher(
        { statut: "draft", fiche: { ...f, controle: { ...f.controle, essais: 3 } } },
        MAINTENANT,
      ),
    ).toBe("essais_epuises");
  });

  it("le résultat reprend le compteur déjà incrémenté (jamais + 2)", async () => {
    const { appels, deps } = monter();
    await traiterFicheDepartement("38", deps);
    const essais = appels.enregistrer.mock.calls.map(
      (c) => (c as unknown as [FicheDepartement])[0].controle.essais,
    );
    expect(essais).toEqual([1, 1]);
  });

  it("écriture « en cours » qui échoue : aucun appel, réservation libérée", async () => {
    const { appels, deps } = monter();
    appels.enregistrer.mockRejectedValue(new Error("base HS"));
    expect(await traiterFicheDepartement("38", deps)).toBe("ecriture_refusee");
    expect(appels.rechercher).not.toHaveBeenCalled();
    expect(appels.liberer).toHaveBeenCalledWith("r1");
    expect(appels.solder).not.toHaveBeenCalled();
    expect(appels.liberer_verrou).toHaveBeenCalledTimes(1);
  });

  it("écriture « en cours » refusée : aucun appel, réservation libérée", async () => {
    const { appels, deps } = monter();
    appels.enregistrer.mockResolvedValue({ ecrit: false, raison: "archivee" } as never);
    expect(await traiterFicheDepartement("38", deps)).toBe("ecriture_refusee");
    expect(appels.rechercher).not.toHaveBeenCalled();
    expect(appels.liberer).toHaveBeenCalledWith("r1");
  });

  it("brouillon illisible (fiche null) : arrêt, aucun appel", async () => {
    const { appels, deps } = monter({ lireEtat: async () => ({ statut: "draft", fiche: null }) });
    expect(await traiterFicheDepartement("38", deps)).toBe("essais_epuises");
    expect(appels.reserver).not.toHaveBeenCalled();
    expect(appels.rechercher).not.toHaveBeenCalled();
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
