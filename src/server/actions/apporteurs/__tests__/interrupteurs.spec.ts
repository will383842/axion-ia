// IMP-42 : la bascule d'un interrupteur `equipe.*` depuis la console. Les refus sont verrouillés autant que le succès.
import { beforeEach, describe, expect, it, vi } from "vitest";

const requireAdminRead = vi.fn();
const ecrire = vi.fn();
const lire = vi.fn();
const journaliser = vi.fn();
const revalidateTag = vi.fn();
const revalidatePath = vi.fn();

vi.mock("next/cache", () => ({
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
}));
const membres = vi.hoisted(() => ({ liste: [] as unknown[], panne: false }));
const purge = vi.hoisted(() => ({ fn: vi.fn(), panne: false }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    __client: true,
    teamMember: {
      findMany: async () => {
        if (membres.panne) throw new Error("base");
        return membres.liste;
      },
    },
  },
}));
vi.mock("@/server/cache/revalidate-and-purge", () => ({
  revalidateAndPurge: async (chemins: string[], rev: (p: string) => void, ctx: string) => {
    if (purge.panne) throw new Error("cloudflare");
    purge.fn(chemins, ctx);
    for (const c of chemins) rev(c);
    return {
      cheminsRevalides: chemins,
      urlsPurgees: chemins,
      edgeConfigure: true,
      urlsEcartees: 0,
    };
  },
}));
vi.mock("@/server/actions/knowledge/_guards", () => ({
  requireAdminRead: () => requireAdminRead(),
}));
vi.mock("@/server/journal/journaliser", () => ({
  journaliser: (...a: unknown[]) => journaliser(...a),
}));
vi.mock("@/server/equipe/interrupteurs", async (importOriginal) => {
  const reel = await importOriginal<typeof import("@/server/equipe/interrupteurs")>();
  return {
    ...reel,
    ecrireInterrupteurEquipe: (...a: unknown[]) => ecrire(...a),
    lireInterrupteursEquipe: (...a: unknown[]) => lire(...a),
  };
});

import { MOTIF_REFUS } from "@/server/auth/habilitations";
import { basculerInterrupteurEquipeAction as bascule } from "../interrupteurs";

const SUPER = { userId: "11111111-1111-4111-8111-111111111111", role: "super_admin" };

beforeEach(() => {
  vi.clearAllMocks();
  requireAdminRead.mockResolvedValue(SUPER);
  lire.mockImplementation(async (cles: string[]) =>
    Object.fromEntries(cles.map((c) => [c, { actif: false }])),
  );
  journaliser.mockResolvedValue(true);
});

describe("basculerInterrupteurEquipeAction", () => {
  it("refuse tout rôle non habilité, sans rien écrire", async () => {
    requireAdminRead.mockResolvedValue({ ...SUPER, role: "admin" });
    const r = await bascule({ cle: "equipe.acces_demandes_contact", actif: true, confirmer: true });
    expect(r).toEqual({ ok: false, error: MOTIF_REFUS.piloter_interrupteurs_apporteurs });
    expect(requireAdminRead).toHaveBeenCalled();
    expect(ecrire).not.toHaveBeenCalled();
    expect(journaliser).not.toHaveBeenCalled();
  });

  it("refuse une clé hors de la liste fermée", async () => {
    const r = await bascule({ cle: "equipe.inventee", actif: true, confirmer: true });
    expect(r).toEqual({ ok: false, error: "Interrupteur inconnu." });
    expect(ecrire).not.toHaveBeenCalled();
  });

  it("refuse sans le second temps de confirmation", async () => {
    const r = await bascule({ cle: "equipe.acces_demandes_contact", actif: true });
    expect(r.ok).toBe(false);
    expect(ecrire).not.toHaveBeenCalled();
  });

  it("un interrupteur sensible exige l'accusé de lecture de l'avertissement", async () => {
    const r = await bascule({ cle: "equipe.relances_entreprise", actif: true, confirmer: true });
    expect(r.ok).toBe(false);
    expect(ecrire).not.toHaveBeenCalled();
    const ok = await bascule({
      cle: "equipe.relances_entreprise",
      actif: true,
      confirmer: true,
      accuseRisque: true,
    });
    expect(ok.ok).toBe(true);
  });

  it("allume par l'écriture existante et trace qui, ancien et nouvel état", async () => {
    const r = await bascule({ cle: "equipe.acces_demandes_contact", actif: true, confirmer: true });
    expect(r).toMatchObject({ ok: true, actif: true });
    // Une seule trace : celle de l'action (exigée, avant/après) ; l'écriture ne double pas la ligne.
    expect(ecrire).toHaveBeenCalledWith(
      "equipe.acces_demandes_contact",
      true,
      SUPER.userId,
      expect.any(Date),
      { tracer: false },
    );
    expect(journaliser).toHaveBeenCalledTimes(1);
    const [, entree, options] = journaliser.mock.calls[0]!;
    expect(entree).toMatchObject({
      action: "apporteurs.interrupteur_bascule",
      changes: { cle: "equipe.acces_demandes_contact", avant: false, apres: true },
      session: { userId: SUPER.userId },
    });
    expect(options).toEqual({ exiger: true });
  });

  it("refuse d'allumer un enfant dont le parent est éteint, sans écrire ni journaliser", async () => {
    const r = await bascule({ cle: "equipe.provisoire_sur_carte", actif: true, confirmer: true });
    expect(r.ok).toBe(false);
    expect(r).toMatchObject({ error: expect.stringContaining("equipe.page_provisoire") });
    expect(ecrire).not.toHaveBeenCalled();
    expect(journaliser).not.toHaveBeenCalled();
  });

  it("allume l'enfant quand le parent est allumé ; éteindre l'enfant n'est jamais refusé", async () => {
    lire.mockImplementation(async (cles: string[]) =>
      Object.fromEntries(
        cles.map((c) => [
          c,
          { actif: c === "equipe.page_provisoire" || c === "equipe.provisoire_sur_carte" },
        ]),
      ),
    );
    // Parent allumé, enfant allumé ⇒ éteindre passe.
    const off = await bascule({
      cle: "equipe.provisoire_sur_carte",
      actif: false,
      confirmer: true,
    });
    expect(off).toMatchObject({ ok: true, actif: false });
    // Parent allumé, enfant éteint ⇒ allumer passe.
    lire.mockImplementation(async (cles: string[]) =>
      Object.fromEntries(cles.map((c) => [c, { actif: c === "equipe.page_provisoire" }])),
    );
    const on = await bascule({ cle: "equipe.provisoire_sur_carte", actif: true, confirmer: true });
    expect(on).toMatchObject({ ok: true, actif: true });
  });

  it("ne change rien et ne journalise pas si l'état est déjà celui demandé", async () => {
    const r = await bascule({
      cle: "equipe.acces_demandes_contact",
      actif: false,
      confirmer: true,
    });
    expect(r).toMatchObject({ ok: true, message: "Aucun changement." });
    expect(ecrire).not.toHaveBeenCalled();
    expect(journaliser).not.toHaveBeenCalled();
  });

  it("dit l'échec si la trace ne peut pas être écrite", async () => {
    journaliser.mockRejectedValue(new Error("db"));
    const r = await bascule({ cle: "equipe.acces_demandes_contact", actif: true, confirmer: true });
    expect(r.ok).toBe(false);
    expect(ecrire).not.toHaveBeenCalled();
  });
});

describe("basculerInterrupteurEquipeAction : carte des pages provisoires (recette LOT-6)", () => {
  const toutAllume = () =>
    lire.mockImplementation(async (cles: string[]) =>
      Object.fromEntries(cles.map((c) => [c, { actif: true }])),
    );
  beforeEach(() => {
    membres.liste = [
      { slug: "marie-d", departmentCode: "69", citySlug: "lyon", afficherVille: true },
    ];
    membres.panne = false;
    purge.panne = false;
  });

  it.each(["equipe.page_provisoire", "equipe.provisoire_sur_carte"])(
    "éteindre %s expire la carte, revalide et purge l'accueil, le hub, la page et sa zone",
    async (cle) => {
      toutAllume();
      const r = await bascule({ cle, actif: false, confirmer: true, accuseRisque: true });
      expect(r.ok).toBe(true);
      expect(revalidateTag).toHaveBeenCalledWith("carte-collaborateurs", { expire: 0 });
      const chemins = revalidatePath.mock.calls.map((c) => c[0]);
      expect(chemins).toContain("/fr");
      expect(chemins).toContain("/fr/equipe");
      expect(chemins).toContain("/fr/equipe/marie-d");
      expect(chemins.some((c: string) => c.includes("69"))).toBe(true);
      // Cloudflare : même liste, purgée URL par URL.
      expect(purge.fn).toHaveBeenCalledTimes(1);
      expect(purge.fn.mock.calls[0]![0]).toEqual(
        expect.arrayContaining(["/fr", "/fr/equipe", "/fr/equipe/marie-d"]),
      );
    },
  );

  it("une panne de Cloudflare ne défait pas la bascule : ok, et la panne est journalisée", async () => {
    toutAllume();
    purge.panne = true;
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await bascule({
      cle: "equipe.page_provisoire",
      actif: false,
      confirmer: true,
      accuseRisque: true,
    });
    expect(r.ok).toBe(true);
    expect(ecrire).toHaveBeenCalled();
    // Un `try` par lot : la panne d'un lot est comptée dans le journal « partiel » (compteurs seulement).
    expect(err).toHaveBeenCalledWith(
      expect.stringContaining('"event":"equipe_provisoire_bascule_cache_partiel"'),
    );
    expect(err).toHaveBeenCalledWith(expect.stringContaining('"lotsEnEchec":1'));
    err.mockRestore();
  });

  it("liste des pages illisible : bascule ok, /fr et /fr/equipe tout de même revalidés, journal", async () => {
    toutAllume();
    membres.panne = true;
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await bascule({
      cle: "equipe.provisoire_sur_carte",
      actif: false,
      confirmer: true,
      accuseRisque: true,
    });
    expect(r.ok).toBe(true);
    const chemins = revalidatePath.mock.calls.map((c) => c[0]);
    expect(chemins).toEqual(expect.arrayContaining(["/fr", "/fr/equipe"]));
    expect(err).toHaveBeenCalledWith(expect.stringContaining("cache_partiel"));
    err.mockRestore();
  });

  it("un autre interrupteur n'expire pas la carte", async () => {
    await bascule({ cle: "equipe.acces_demandes_contact", actif: true, confirmer: true });
    expect(revalidateTag).not.toHaveBeenCalled();
    expect(purge.fn).not.toHaveBeenCalled();
  });
});
