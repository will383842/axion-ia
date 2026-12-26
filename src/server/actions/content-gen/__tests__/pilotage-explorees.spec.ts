import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn<() => Promise<unknown>>(),
  ordre: [] as string[],
  geste: vi.fn(async (..._a: unknown[]): Promise<unknown> => "fait"),
  reecrire: vi.fn(async (..._a: unknown[]): Promise<unknown> => ({ issue: "refuse" })),
  fusionner: vi.fn(async (..._a: unknown[]): Promise<unknown> => ({ issue: "refuse" })),
  enfiler: vi.fn(async (..._a: unknown[]) => undefined),
  purger: vi.fn(async (..._a: unknown[]) => undefined),
  retirer: vi.fn(async (..._a: unknown[]) => undefined),
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
}));

vi.mock("@/auth", () => ({ auth: () => m.auth() }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true, count: 1 })),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/server/seo-pilotage/explorees/essai", () => ({
  demarrerEssai: m.geste,
  marquerEnrichi: m.geste,
  ecarterArticle: m.geste,
  arreterEssai: m.geste,
  articleAReecrire: m.reecrire,
  fusionnerDansEssai: m.fusionner,
}));
vi.mock("@/server/queue/queues", () => ({ majArticlesQueue: { add: m.enfiler } }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({ revalidateAndPurge: m.purger }));
vi.mock("../article-purge", () => ({ purgerArticleRetire: m.retirer }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));

import * as actions from "../pilotage-explorees";

const session = (role: string) =>
  m.auth.mockResolvedValue({ user: { id: "u1", email: "a@b.c", role } });
const form = (o: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ articleId: "a1", themeId: "t1", ...o })) f.set(k, v);
  return f;
};
const toutes = Object.entries(actions) as Array<[string, (f: FormData) => Promise<void>]>;
const rienFait = () => {
  for (const f of [m.geste, m.reecrire, m.fusionner, m.enfiler, m.purger, m.retirer])
    expect(f).not.toHaveBeenCalled();
};

describe("actions de l'essai O8", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv("MAJ_ARTICLES_ACTIVE", "true");
    session("admin");
  });

  it("six actions", () => expect(toutes).toHaveLength(6));

  it.each(toutes)(
    "%s : éditeur, lecteur ou sans session refusés avant tout",
    async (_n, action) => {
      for (const role of ["editor", "reader"]) {
        session(role);
        await expect(action(form())).rejects.toThrow("forbidden");
      }
      m.auth.mockResolvedValue(null);
      await expect(action(form())).rejects.toThrow("unauthorized");
      rienFait();
    },
  );

  it("identifiant absent ou trop long : rien", async () => {
    await expect(actions.fusionnerExploree(new FormData())).rejects.toThrow(/o8_refuse/);
    await expect(actions.demarrerEssaiExplorees(form({ themeId: "x".repeat(61) }))).rejects.toThrow(
      /o8_refuse/,
    );
    rienFait();
  });

  it("démarrer : seul le thème vient du formulaire", async () => {
    m.geste.mockResolvedValueOnce("demarre");
    await expect(actions.demarrerEssaiExplorees(form())).rejects.toThrow(
      /onglet=equipe&resultat=o8_demarre/,
    );
    expect(m.geste.mock.calls[0]!.slice(1)).toEqual(["t1", "u1"]);
  });

  it("panne : dite, jamais une page plantée", async () => {
    m.geste.mockRejectedValueOnce(new Error("base"));
    await expect(actions.ecarterExploree(form())).rejects.toThrow(/o8_indisponible/);
  });

  it("fusionner : la cible du formulaire est ignorée ; purge source, plan et arrivée", async () => {
    m.fusionner.mockResolvedValueOnce({
      issue: "fusionne",
      source: "/fr/blog/a",
      cible: "/fr/blog/figee",
    });
    await expect(actions.fusionnerExploree(form({ cible: "/fr/blog/pirate" }))).rejects.toThrow(
      /o8_fusionne/,
    );
    expect(m.fusionner.mock.calls[0]!.slice(1)).toEqual(["a1", "u1"]);
    expect(JSON.stringify(m.fusionner.mock.calls)).not.toContain("pirate");
    expect(m.retirer.mock.calls[0]![0]).toEqual({ slug: "a", isNews: false });
    expect(m.purger.mock.calls[0]![0]).toEqual(["/fr/blog/figee", "/sitemap-blog.xml"]);
  });
  it("fusion faite, purge en échec : la fusion est annoncée quand même", async () => {
    m.fusionner.mockResolvedValueOnce({ issue: "fusionne", source: "/fr/blog/a", cible: "/x" });
    m.purger.mockRejectedValueOnce(new Error("cloudflare"));
    await expect(actions.fusionnerExploree(form())).rejects.toThrow(/o8_fusionne/);
  });
  it("fusion refusée : motif rendu, aucune purge", async () => {
    m.fusionner.mockResolvedValueOnce({ issue: "refus_fusion", motif: "plafond" });
    await expect(actions.fusionnerExploree(form())).rejects.toThrow(/o8_fusion_plafond/);
    expect(m.retirer).not.toHaveBeenCalled();
  });

  it("IA : jamais enfilée par une autre action", async () => {
    m.fusionner.mockResolvedValue({ issue: "fusionne", source: "/fr/blog/a", cible: "/x" });
    for (const [nom, action] of toutes) {
      if (nom === "reecrireExploree") continue;
      await expect(action(form())).rejects.toThrow(/REDIRECT/);
    }
    expect(m.enfiler).not.toHaveBeenCalled();
  });
  it("IA : enfilée une fois, forme de tâche inchangée, identifiant fixe", async () => {
    m.reecrire.mockResolvedValueOnce({ issue: "ok", slug: "mon-article", jobId: "maj-o8-1-a1" });
    await expect(actions.reecrireExploree(form())).rejects.toThrow(/o8_ia_demandee/);
    expect(m.enfiler).toHaveBeenCalledTimes(1);
    expect(m.enfiler).toHaveBeenCalledWith(
      "maj-articles-validation",
      { tick: expect.any(String), slugs: ["mon-article"] },
      { jobId: "maj-o8-1-a1" },
    );
  });
  it("IA éteinte ou article refusé : rien enfilé", async () => {
    await expect(actions.reecrireExploree(form())).rejects.toThrow(/o8_refuse/);
    vi.stubEnv("MAJ_ARTICLES_ACTIVE", "false");
    m.reecrire.mockResolvedValue({ issue: "ok", slug: "s", jobId: "j" });
    await expect(actions.reecrireExploree(form())).rejects.toThrow(/o8_ia_eteinte/);
    expect(m.enfiler).not.toHaveBeenCalled();
  });

  it("chaque issue a son message à l'écran", () => {
    const ecran = readFileSync(
      "src/app/[locale]/(admin)/[adminPrefix]/content-gen/pilotage/_v2/PilotageV2.tsx",
      "utf8",
    );
    const issues =
      "demarre deja_en_cours trop_peu releve_indisponible enrichi texte_inchange ecarte fusionne ia_demandee ia_eteinte arrete eteint redirections_eteintes aucun_essai gestes_fermes refuse deja_decide illisible indisponible";
    // Motifs de `fusionnerArticle` ; les autres motifs de K10 ne concernent que « Valider ».
    const motifs =
      "source_absente deja_renomme non_permise cible_invalide deja_faite deja_annulee chaine plafond eteint";
    for (const i of issues.split(" ")) expect(ecran).toContain(`  o8_${i}:`);
    for (const x of motifs.split(" ")) expect(ecran).toContain(`  o8_fusion_${x}:`);
    expect(ecran).toContain("  fusion_annulee_article_archive:");
  });
});
