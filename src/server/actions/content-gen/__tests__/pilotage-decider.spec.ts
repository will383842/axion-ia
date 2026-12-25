import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
const appliquer = vi.fn();
const refuser = vi.fn();
const annuler = vi.fn();
const revalidatePath = vi.fn();
const killSwitch = vi.fn();
const ligneModification = vi.fn();
const tx = { __tx: true };

vi.mock("@/auth", () => ({ auth: () => auth() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn().mockResolvedValue({ allowed: true }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenConfig: { findUnique: (...a: unknown[]) => killSwitch(...a) },
    seoModification: { findUnique: (...a: unknown[]) => ligneModification(...a) },
    $transaction: (f: (t: unknown) => unknown) => f(tx),
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`NEXT_REDIRECT:${u}`);
  },
}));
vi.mock("@/server/seo-pilotage/actions/appliquer", async (orig) => ({
  ...(await orig<object>()),
  appliquerProposition: (...a: unknown[]) => appliquer(...a),
  refuserProposition: (...a: unknown[]) => refuser(...a),
}));
vi.mock("../pilotage-annuler", () => ({
  annulerModificationSeo: (...a: unknown[]) => annuler(...a),
}));

import { DECIDE_PAR_AUTO } from "@/server/seo-pilotage/actions/appliquer";
import {
  annulerEnMesureSeo,
  refuserPropositionSeo,
  validerPropositionSeo,
} from "../pilotage-decider";

const form = (...args: [] | [unknown]) => {
  const id = args.length === 0 ? "m1" : args[0];
  const f = new FormData();
  if (id !== undefined) f.set("modificationId", String(id));
  return f;
};
const admin = () => auth.mockResolvedValue({ user: { id: "u1", email: "a@b.c", role: "admin" } });
const aller = async (fn: () => Promise<void>): Promise<string> => {
  try {
    await fn();
  } catch (e) {
    return (e as Error).message;
  }
  return "";
};

describe("pilotage-decider : accès", () => {
  beforeEach(() => {
    for (const m of [auth, appliquer, refuser, annuler, revalidatePath, killSwitch]) m.mockReset();
    killSwitch.mockResolvedValue(null);
    appliquer.mockResolvedValue({ ok: true, cheminsARevalider: ["/fr/blog/x"] });
    refuser.mockResolvedValue({ ok: true });
    annuler.mockResolvedValue({ ok: true, cheminsARevalider: [] });
  });

  it.each([
    ["Valider", validerPropositionSeo],
    ["Refuser", refuserPropositionSeo],
    ["Annuler", annulerEnMesureSeo],
  ])("%s : sans session, refus et rien n'est appelé", async (_n, action) => {
    auth.mockResolvedValue(null);
    await expect(action(form())).rejects.toThrow("unauthorized");
    expect(appliquer).not.toHaveBeenCalled();
    expect(refuser).not.toHaveBeenCalled();
    expect(annuler).not.toHaveBeenCalled();
  });

  it.each([
    ["Valider", validerPropositionSeo],
    ["Refuser", refuserPropositionSeo],
    ["Annuler", annulerEnMesureSeo],
  ])("%s : un non-admin (reader) est refusé", async (_n, action) => {
    auth.mockResolvedValue({ user: { id: "u", email: "a@b.c", role: "reader" } });
    await expect(action(form())).rejects.toThrow("forbidden");
    expect(appliquer).not.toHaveBeenCalled();
    expect(refuser).not.toHaveBeenCalled();
    expect(annuler).not.toHaveBeenCalled();
  });
});

describe("pilotage-decider : décisions", () => {
  beforeEach(() => {
    for (const m of [auth, appliquer, refuser, annuler, revalidatePath, killSwitch]) m.mockReset();
    killSwitch.mockResolvedValue(null);
    appliquer.mockResolvedValue({ ok: true, cheminsARevalider: ["/fr/blog/x"] });
    refuser.mockResolvedValue({ ok: true });
    annuler.mockResolvedValue({ ok: true, cheminsARevalider: [] });
    admin();
    process.env.CONTENT_PILOTAGE_SEO = "true";
  });

  it("Valider appelle appliquerProposition avec l'administrateur, et revalide la page", async () => {
    const r = await aller(() => validerPropositionSeo(form("m1")));
    expect(appliquer).toHaveBeenCalledOnce();
    const [t, e] = appliquer.mock.calls[0]!;
    expect(t).toBe(tx);
    expect(e.modificationId).toBe("m1");
    expect(revalidatePath).toHaveBeenCalledWith("/fr/blog/x");
    expect(r).toContain("resultat=valide");
  });

  it("Valider : la validation compte pour P16 (decidePar humain, jamais la marque auto)", async () => {
    await aller(() => validerPropositionSeo(form("m1")));
    const e = appliquer.mock.calls[0]![1];
    expect(e.decidePar).toBe("u1");
    expect(e.decidePar).not.toBe(DECIDE_PAR_AUTO);
    expect(e.decidePar).not.toBe("");
  });

  it("Valider : un arrêt d'urgence est relu au moment de l'écriture", async () => {
    killSwitch.mockResolvedValue({ value: { active: true } });
    await aller(() => validerPropositionSeo(form()));
    expect(await appliquer.mock.calls[0]![1].killSwitchActif()).toBe(true);
    killSwitch.mockResolvedValue({ value: { active: false } });
    expect(await appliquer.mock.calls[0]![1].killSwitchActif()).toBe(false);
  });

  it("Valider : lecture de l'arrêt d'urgence impossible = arrêt (jamais ouvert par défaut)", async () => {
    await aller(() => validerPropositionSeo(form()));
    killSwitch.mockRejectedValue(new Error("db"));
    expect(await appliquer.mock.calls[0]![1].killSwitchActif()).toBe(true);
  });

  it("Valider : un refus de la fonction (verrou) est rendu avec son motif, rien n'est revalidé", async () => {
    appliquer.mockResolvedValue({ ok: false, motif: "verrou" });
    const r = await aller(() => validerPropositionSeo(form()));
    expect(r).toContain("resultat=verrou");
    expect(revalidatePath).not.toHaveBeenCalledWith("/fr/blog/x");
  });

  it("Valider : slug modifié en cours d'écriture = refus « slug_modifie »", async () => {
    const { SlugModifieError } = await import("@/server/seo-pilotage/actions/appliquer");
    appliquer.mockRejectedValue(new SlugModifieError("a1"));
    const r = await aller(() => validerPropositionSeo(form()));
    expect(r).toContain("resultat=slug_modifie");
  });

  it("Refuser appelle refuserProposition avec l'administrateur", async () => {
    const r = await aller(() => refuserPropositionSeo(form("m2")));
    expect(refuser).toHaveBeenCalledWith(tx, "m2", "u1");
    expect(appliquer).not.toHaveBeenCalled();
    expect(r).toContain("resultat=refuse");
  });

  it("Refuser : proposition déjà traitée = message, pas d'erreur", async () => {
    refuser.mockResolvedValue({ ok: false });
    expect(await aller(() => refuserPropositionSeo(form("m2")))).toContain("resultat=deja_traitee");
  });

  it("Annuler appelle annulerModificationSeo", async () => {
    const r = await aller(() => annulerEnMesureSeo(form("m3")));
    expect(annuler).toHaveBeenCalledWith("m3");
    expect(r).toContain("resultat=annule");
  });

  it("Annuler : revalide la page publique comme Valider", async () => {
    process.env.CONTENT_PILOTAGE_SEO = "true";
    annuler.mockResolvedValue({ ok: true, cheminsARevalider: ["/fr/blog/x"] });
    const r = await aller(() => annulerEnMesureSeo(form("m3")));
    expect(revalidatePath).toHaveBeenCalledWith("/fr/blog/x");
    expect(r).toContain("resultat=annule");
  });

  it("Annuler : pilotage éteint = refus « eteint », rien n'est écrit ni revalidé", async () => {
    delete process.env.CONTENT_PILOTAGE_SEO;
    const r = await aller(() => annulerEnMesureSeo(form("m3")));
    expect(annuler).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(r).toContain("resultat=eteint");
  });

  it("base en panne : les trois gestes le disent au lieu de remplacer l'écran par une erreur", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const f of [appliquer, refuser, annuler])
      f.mockRejectedValueOnce(new Error("base perdue"));
    for (const action of [validerPropositionSeo, refuserPropositionSeo, annulerEnMesureSeo]) {
      expect(await aller(() => action(form()))).toContain("resultat=decision_indisponible");
    }
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("Annuler : conflit rendu avec son motif", async () => {
    annuler.mockResolvedValue({ ok: false, motif: "conflit" });
    expect(await aller(() => annulerEnMesureSeo(form("m3")))).toContain("resultat=conflit");
  });

  it.each([undefined, "", "x".repeat(61)])(
    "identifiant invalide %j : rien n'est appelé",
    async (id) => {
      for (const a of [validerPropositionSeo, refuserPropositionSeo, annulerEnMesureSeo]) {
        expect(await aller(() => a(form(id)))).toContain("resultat=introuvable");
      }
      expect(appliquer).not.toHaveBeenCalled();
      expect(refuser).not.toHaveBeenCalled();
      expect(annuler).not.toHaveBeenCalled();
    },
  );
});

describe("pilotage-decider : double clic (essai 497)", () => {
  beforeEach(() => {
    for (const m of [auth, appliquer, refuser, annuler, revalidatePath, killSwitch]) m.mockReset();
    ligneModification.mockReset();
    killSwitch.mockResolvedValue(null);
    appliquer.mockResolvedValue({ ok: false, motif: "deja_traitee" });
    refuser.mockResolvedValue({ ok: false });
    annuler.mockResolvedValue({ ok: false, motif: "deja_traitee" });
    vi.stubEnv("CONTENT_PILOTAGE_SEO", "true");
    admin();
  });
  const cas = [
    ["Valider", validerPropositionSeo, "appliquee", "decidePar", "valide"],
    ["Refuser", refuserPropositionSeo, "refusee", "decidePar", "refuse"],
    ["Annuler", annulerEnMesureSeo, "annulee", "annulePar", "annule"],
  ] as const;

  it.each(cas)(
    "%s deux fois : le second envoi annonce le même résultat",
    async (_n, action, etat, par, attendu) => {
      ligneModification.mockResolvedValue({ etat, decidePar: null, annulePar: null, [par]: "u1" });
      expect(await aller(() => action(form()))).toContain(`resultat=${attendu}`);
    },
  );

  it.each(cas)(
    "%s déjà fait par une autre personne : « déjà traitée »",
    async (_n, action, etat, par) => {
      ligneModification.mockResolvedValue({ etat, decidePar: null, annulePar: null, [par]: "u2" });
      expect(await aller(() => action(form()))).toContain("resultat=deja_traitee");
    },
  );

  // Envois VRAIMENT simultanés : le second a lu la ligne « proposée » avant la fin du premier. Il bute
  // alors sur le texte (« conflit »), le verrou de 28 jours ou le journal, pas sur « déjà traitée ».
  it.each(["conflit", "verrou"])(
    "Valider simultané rendu « %s » : même résultat",
    async (motif) => {
      appliquer.mockResolvedValue({ ok: false, motif });
      ligneModification.mockResolvedValue({ etat: "appliquee", decidePar: "u1", annulePar: null });
      expect(await aller(() => validerPropositionSeo(form()))).toContain("resultat=valide");
      ligneModification.mockResolvedValue({ etat: "appliquee", decidePar: "u2", annulePar: null });
      expect(await aller(() => validerPropositionSeo(form()))).toContain(`resultat=${motif}`);
      ligneModification.mockResolvedValue({ etat: "proposee", decidePar: null, annulePar: null });
      expect(await aller(() => validerPropositionSeo(form()))).toContain(`resultat=${motif}`);
      expect(revalidatePath).not.toHaveBeenCalled();
    },
  );

  it("Valider simultané, journal déjà écrit par le premier envoi : même résultat", async () => {
    const { SlugModifieError } = await import("@/server/seo-pilotage/actions/appliquer");
    appliquer.mockRejectedValue(new SlugModifieError("a1"));
    ligneModification.mockResolvedValue({ etat: "appliquee", decidePar: "u1", annulePar: null });
    expect(await aller(() => validerPropositionSeo(form()))).toContain("resultat=valide");
    ligneModification.mockResolvedValue({ etat: "proposee", decidePar: null, annulePar: null });
    expect(await aller(() => validerPropositionSeo(form()))).toContain("resultat=slug_modifie");
  });

  it("Annuler simultané rendu « conflit » : même résultat, un vrai conflit reste dit", async () => {
    annuler.mockResolvedValue({ ok: false, motif: "conflit" });
    ligneModification.mockResolvedValue({ etat: "annulee", decidePar: "u2", annulePar: "u1" });
    expect(await aller(() => annulerEnMesureSeo(form()))).toContain("resultat=annule");
    ligneModification.mockResolvedValue({ etat: "annulee", decidePar: "u1", annulePar: "u2" });
    expect(await aller(() => annulerEnMesureSeo(form()))).toContain("resultat=conflit");
    ligneModification.mockResolvedValue({ etat: "appliquee", decidePar: "u1", annulePar: null });
    expect(await aller(() => annulerEnMesureSeo(form()))).toContain("resultat=conflit");
  });

  it("deux décisions différentes de la même personne : la seconde n'est pas annoncée faite", async () => {
    ligneModification.mockResolvedValue({ etat: "refusee", decidePar: "u1", annulePar: null });
    expect(await aller(() => validerPropositionSeo(form()))).toContain("resultat=deja_traitee");
    ligneModification.mockResolvedValue({ etat: "appliquee", decidePar: "u1", annulePar: null });
    expect(await aller(() => refuserPropositionSeo(form()))).toContain("resultat=deja_traitee");
  });

  it("un arrêt d'urgence ou un mode fermé reste dit, même sur une ligne traitée par moi", async () => {
    ligneModification.mockResolvedValue({ etat: "appliquee", decidePar: "u1", annulePar: null });
    appliquer.mockResolvedValue({ ok: false, motif: "arret_urgence" });
    expect(await aller(() => validerPropositionSeo(form()))).toContain("resultat=arret_urgence");
  });

  it("lecture impossible : on reste sur « déjà traitée »", async () => {
    ligneModification.mockRejectedValue(new Error("base"));
    expect(await aller(() => refuserPropositionSeo(form()))).toContain("resultat=deja_traitee");
  });
});
