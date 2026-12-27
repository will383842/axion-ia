// @vitest-environment node
// Bouton général des avis (lot L1) : clé absente / erreur base / stub = éteint ;
// action : ordre des effets, rôle super_admin, confirmation par saisie ; lien Google.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  reglage: null as unknown,
  erreurBase: false,
  avis: 10,
  role: "super_admin" as string,
  upserts: [] as unknown[],
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    siteSetting: {
      findUnique: async () => {
        if (h.erreurBase) throw new Error("base HS");
        return h.reglage === null ? null : { value: h.reglage };
      },
      upsert: async (a: unknown) => {
        h.upserts.push(a);
      },
    },
    customerReview: {
      aggregate: async () => ({ _count: { _all: h.avis }, _avg: { rating: 5 } }),
    },
    activityLog: { create: async () => ({}) },
  },
}));
vi.mock("@/lib/redis", () => ({ redis: { set: async () => "OK" } }));
// Jamais d'appel réseau en test : IndexNow est remplacé, et chaque test peut l'espionner.
const ping = vi.hoisted(() => vi.fn());
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: ping }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u1", email: "a@b.c", role: h.role } }),
}));

import { avisPublies, statsAvisPublies, __viderCacheAvisPublies } from "@/server/reviews/presence";
import {
  lireAffichageAvis,
  validerLienGoogle,
  viderCacheInterrupteur,
} from "@/server/reviews/interrupteur";
import type { VerrouPurgeLarge } from "@/server/videos/apres-publication";
import { appliquerAffichage } from "@/server/reviews/affichage-effets";
import {
  basculerAffichageAvisAction,
  enregistrerLienGoogleAction,
} from "@/server/reviews/actions-interrupteur";

beforeEach(() => {
  h.reglage = { actif: true };
  h.erreurBase = false;
  h.avis = 10;
  h.role = "super_admin";
  h.upserts = [];
  process.env["DATABASE_URL"] = "postgresql://test:test@localhost:5432/test";
  __viderCacheAvisPublies();
  viderCacheInterrupteur();
});

describe("lecture du bouton", () => {
  it("allumé + 10 avis → avisPublies() vrai", async () => {
    expect(await avisPublies()).toBe(true);
  });
  it("éteint (actif:false) → faux même avec 10 avis, compte 0", async () => {
    h.reglage = { actif: false };
    expect(await avisPublies()).toBe(false);
    expect(await statsAvisPublies()).toEqual({ count: 0, avg: 0 });
  });
  it("clé absente → éteint", async () => {
    h.reglage = null;
    expect(await lireAffichageAvis()).toBe(false);
    expect(await avisPublies()).toBe(false);
  });
  it("erreur base → éteint", async () => {
    h.erreurBase = true;
    expect(await lireAffichageAvis()).toBe(false);
    expect(await avisPublies()).toBe(false);
  });
  it("stub.invalid → éteint", async () => {
    process.env["DATABASE_URL"] = "postgresql://stub:stub@stub.invalid:5432/stub";
    expect(await lireAffichageAvis()).toBe(false);
  });
  it("seuil : 2 avis → faux, 3 avis → vrai", async () => {
    h.avis = 2;
    expect(await avisPublies()).toBe(false);
    __viderCacheAvisPublies();
    h.avis = 3;
    expect(await avisPublies()).toBe(true);
  });
});

const verrouFactice = (o: Partial<VerrouPurgeLarge>): VerrouPurgeLarge => ({
  prendre: async () => true,
  debut: async () => null,
  ttlMs: async () => 0,
  liberer: async () => undefined,
  ...o,
});

describe("appliquerAffichage : ordre des effets", () => {
  it("écrire → vider caches → tag → pages (layout) → purge totale", async () => {
    const ordre: string[] = [];
    const r = await appliquerAffichage(
      true,
      { userId: "u1", email: "a@b.c" },
      {
        ecrire: async () => void ordre.push("ecrire"),
        journaliser: async (a) => void ordre.push(`journal:${a}`),
        viderCaches: () => void ordre.push("caches"),
        revalidateTag: (t) => void ordre.push(`tag:${t}`),
        revalidatePath: (c, t) => void ordre.push(`path:${c}${t ? `:${t}` : ""}`),
        signaler: (u) => void ordre.push(`indexnow:${u.length}`),
        verrou: verrouFactice({ prendre: async () => (ordre.push("verrou"), true) }),
        purger: async () => (ordre.push("purge"), { purgee: true }),
      },
    );
    expect(ordre).toEqual([
      "ecrire",
      "journal:avis.affichage.allume",
      "caches",
      "tag:avis",
      "path:/:layout",
      "path:/llms.txt",
      "path:/sitemap-index.xml",
      "path:/sitemap-avis.xml",
      "path:/sitemap/pages.xml",
      "path:/fr/avis/feed.xml",
      "indexnow:2",
      "verrou",
      "purge",
    ]);
    expect(r).toEqual({ purgee: true, erreurs: [] });
  });

  it("IndexNow : signalé à l'allumage seulement, jamais à l'extinction ; un échec ne bloque pas", async () => {
    const base = {
      ecrire: async () => undefined,
      journaliser: async () => undefined,
      viderCaches: () => undefined,
      revalidateTag: () => undefined,
      revalidatePath: () => undefined,
      verrou: verrouFactice({ prendre: async () => true }),
      purger: async () => ({ purgee: true }),
    };
    const signaler = vi.fn();
    await appliquerAffichage(false, { userId: "u1", email: "a@b.c" }, { ...base, signaler });
    expect(signaler).not.toHaveBeenCalled();
    await appliquerAffichage(true, { userId: "u1", email: "a@b.c" }, { ...base, signaler });
    expect(signaler).toHaveBeenCalledTimes(1);
    expect(signaler.mock.calls[0]![0].map((u: string) => new URL(u).pathname)).toEqual([
      "/fr/avis",
      "/sitemap-avis.xml",
    ]);
    const r = await appliquerAffichage(
      true,
      { userId: "u1", email: "a@b.c" },
      {
        ...base,
        signaler: () => {
          throw new Error("réseau");
        },
      },
    );
    expect(r.erreurs).toEqual(["indexNow"]);
    expect(r.purgee).toBe(true);
    // la voie par défaut passe par le module mocké : aucun appel réseau réel
    await appliquerAffichage(true, { userId: "u1", email: "a@b.c" }, base);
    expect(ping).toHaveBeenCalledTimes(1);
  });

  it("purge impossible → signalée, sans exception", async () => {
    const r = await appliquerAffichage(
      false,
      { userId: "u1", email: "a@b.c" },
      {
        ecrire: async () => undefined,
        journaliser: async () => undefined,
        viderCaches: () => undefined,
        revalidateTag: () => undefined,
        revalidatePath: () => undefined,
        verrou: verrouFactice({}),
        purger: async () => ({ purgee: false }),
      },
    );
    expect(r.erreurs).toContain("purgerEdge");
  });

  it("verrou déjà pris → attend la fin de la fenêtre puis purge", async () => {
    const attendre = vi.fn(async () => undefined);
    const purger = vi.fn(async () => ({ purgee: true }));
    await appliquerAffichage(
      true,
      { userId: "u1", email: "a@b.c" },
      {
        ecrire: async () => undefined,
        journaliser: async () => undefined,
        viderCaches: () => undefined,
        revalidateTag: () => undefined,
        revalidatePath: () => undefined,
        verrou: verrouFactice({
          prendre: vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true),
          debut: async () => 0,
        }),
        purger,
        attendre,
      },
    );
    expect(attendre).toHaveBeenCalled();
    expect(purger).toHaveBeenCalledTimes(1);
  });

  it("verrou des vidéos : purge démarrée après la bascule → couverte, sans purger", async () => {
    const purger = vi.fn(async () => ({ purgee: true }));
    const r = await appliquerAffichage(
      true,
      { userId: "u1", email: "a@b.c" },
      {
        ecrire: async () => undefined,
        journaliser: async () => undefined,
        viderCaches: () => undefined,
        revalidateTag: () => undefined,
        revalidatePath: () => undefined,
        verrou: verrouFactice({ prendre: async () => false, debut: async () => Date.now() + 5 }),
        purger,
      },
    );
    expect(purger).not.toHaveBeenCalled();
    expect(r.erreurs).toEqual([]);
  });

  it("purge en échec → le verrou est libéré", async () => {
    const liberer = vi.fn(async () => undefined);
    await appliquerAffichage(
      true,
      { userId: "u1", email: "a@b.c" },
      {
        ecrire: async () => undefined,
        journaliser: async () => undefined,
        viderCaches: () => undefined,
        revalidateTag: () => undefined,
        revalidatePath: () => undefined,
        verrou: verrouFactice({ liberer }),
        purger: async () => ({ purgee: false }),
      },
    );
    expect(liberer).toHaveBeenCalledTimes(1);
  });

  it("la clé de verrou est celle des vidéos", async () => {
    const src = await import("node:fs").then((f) =>
      f.readFileSync("src/server/reviews/affichage-effets.ts", "utf8"),
    );
    expect(src).not.toContain("avis:purge-large");
  });

  it("écriture en échec → exception, aucune invalidation", async () => {
    const tag = vi.fn();
    await expect(
      appliquerAffichage(
        true,
        { userId: "u1", email: "a@b.c" },
        {
          ecrire: async () => {
            throw new Error("x");
          },
          revalidateTag: tag,
        },
      ),
    ).rejects.toThrow();
    expect(tag).not.toHaveBeenCalled();
  });
});

describe("actions de la console", () => {
  const fd = (o: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) f.set(k, v);
    return f;
  };

  it("refus si le rôle n'est pas super_admin", async () => {
    h.role = "admin";
    const r = await basculerAffichageAvisAction(
      undefined,
      fd({ actif: "true", confirmation: "ALLUMER" }),
    );
    expect(r.ok).toBe(false);
    expect(h.upserts).toHaveLength(0);
    const g = await enregistrerLienGoogleAction(undefined, fd({ url: "https://g.page/x" }));
    expect(g.ok).toBe(false);
  });

  it("refuse sans le mot de confirmation, rien d'écrit", async () => {
    const r = await basculerAffichageAvisAction(
      undefined,
      fd({ actif: "true", confirmation: "oui" }),
    );
    expect(r.ok).toBe(false);
    expect(h.upserts).toHaveLength(0);
  });

  it("super_admin + « allumer » → écrit actif:true dans la catégorie general", async () => {
    const r = await basculerAffichageAvisAction(
      undefined,
      fd({ actif: "true", confirmation: " allumer " }),
    );
    expect(r.ok).toBe(true);
    const a = h.upserts[0] as {
      where: { key: string };
      create: { category: string; value: { actif: boolean } };
    };
    expect(a.where.key).toBe("avis.affichage");
    expect(a.create.category).toBe("general");
    expect(a.create.value.actif).toBe(true);
  });

  it("« éteindre » accepté avec ou sans accent", async () => {
    const r = await basculerAffichageAvisAction(
      undefined,
      fd({ actif: "false", confirmation: "ÉTEINDRE" }),
    );
    expect(r.ok).toBe(true);
  });
});

describe("lien d'avis de la fiche Google", () => {
  it.each([
    ["", ""],
    ["  ", ""],
    ["https://g.page/r/abc/review", "https://g.page/r/abc/review"],
    ["https://www.google.com/maps/place/x", "https://www.google.com/maps/place/x"],
    [
      "https://search.google.com/local/writereview?placeid=1",
      "https://search.google.com/local/writereview?placeid=1",
    ],
    ["https://maps.app.goo.gl/abc", "https://maps.app.goo.gl/abc"],
  ])("accepte %j", (entree, sortie) => {
    expect(validerLienGoogle(entree)).toBe(sortie);
  });
  it.each([
    "http://g.page/x",
    "javascript:alert(1)",
    "g.page/x",
    "https://localhost",
    "https://u:p@g.page/x",
    "https://exemple.fr/x",
    "https://evilgoogle.com/x",
    "https://google.com.evil.fr/x",
  ])("refuse %j", (entree) => {
    expect(validerLienGoogle(entree)).toBeNull();
  });
  it("l'action enregistre une URL valide, refuse une invalide", async () => {
    const f = new FormData();
    f.set("url", "https://g.page/r/abc/review");
    expect((await enregistrerLienGoogleAction(undefined, f)).ok).toBe(true);
    expect(h.upserts).toHaveLength(1);
    const g = new FormData();
    g.set("url", "http://non-https.fr");
    expect((await enregistrerLienGoogleAction(undefined, g)).ok).toBe(false);
    expect(h.upserts).toHaveLength(1);
  });
});
