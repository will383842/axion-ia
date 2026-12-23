import { describe, expect, it, vi } from "vitest";
import { alertesCloudflareDerive } from "../../alertes/detecteurs";
import { comparerReglages, releverReglages } from "../releve";
import { CLE_CONFIG_DERIVE, tacheCloudflareDerive } from "../tache";

// Valeurs FACTICES : aucune n'est un réglage réel.
const reponses =
  (ssl: string) =>
  async (url: string | URL | Request): Promise<Response> => {
    const u = String(url);
    const json = (result: unknown) => new Response(JSON.stringify({ success: true, result }));
    if (u.endsWith("/settings/ssl")) return json({ value: ssl });
    if (u.endsWith("/settings/min_tls_version")) return json({ value: "v-test" });
    if (u.endsWith("/settings/always_online")) return json({ value: "off" });
    if (u.endsWith("/bot_management")) return json({ fight_mode: false, ai_bots_protection: "x" });
    return new Response("{}", { status: 404 });
  };

const ENV = {
  CLOUDFLARE_DERIVE_ENABLED: "true",
  CLOUDFLARE_LECTURE_TOKEN: "jeton-factice",
  CLOUDFLARE_ZONE_ID: "zone-factice",
};

function fauxPrisma(ligne: unknown = null) {
  const upsert = vi.fn(async (_a: unknown) => ({}));
  const findUnique = vi.fn(async () => (ligne ? { value: ligne } : null));
  return { prisma: { contentGenConfig: { upsert, findUnique } } as never, upsert };
}
const ecrit = (u: ReturnType<typeof vi.fn>) =>
  (u.mock.calls[0]?.[0] as { create: { key: string; value: Record<string, unknown> } }).create;
const maintenant = () => new Date("2026-03-02T08:00:00Z");

describe("R14 : dérive des réglages Cloudflare", () => {
  it("éteint : aucune lecture", async () => {
    const f = vi.fn();
    const { prisma, upsert } = fauxPrisma();
    const r = await tacheCloudflareDerive({ prisma, env: {}, fetchFn: f as never });
    expect(r).toEqual({ issue: "saute", motif: "eteint" });
    expect(f).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });

  it("jeton absent : « indisponible », sans repli sur le jeton de purge", async () => {
    const f = vi.fn();
    const r = await releverReglages({
      env: { CLOUDFLARE_API_TOKEN: "purge", CLOUDFLARE_ZONE_ID: "z" },
      fetchFn: f as never,
    });
    expect(r.statut).toBe("indisponible");
    expect(f).not.toHaveBeenCalled();
  });

  it("refus ou panne : réglage « illisible », jamais comparé ni exception", async () => {
    const r = await releverReglages({
      env: ENV,
      fetchFn: (async () => new Response("secret", { status: 403 })) as never,
    });
    expect(r.statut).toBe("indisponible");
    expect(JSON.stringify(r)).not.toContain("secret");
  });

  it("écart simulé : seuls les NOMS des réglages changés sont rendus", async () => {
    const lu = await releverReglages({ env: ENV, fetchFn: reponses("b") as never });
    if (lu.statut !== "ok") throw new Error("relevé attendu");
    expect(lu.reglages["regles_de_cache"]).toBe("aucune");
    const c = comparerReglages({ ...lu.reglages, ssl: "a" }, lu.reglages);
    expect(c.ecarts).toEqual(["ssl"]);
  });

  it("sans référence : « indisponible », le relevé est gardé pour la constituer", async () => {
    const { prisma, upsert } = fauxPrisma();
    const r = await tacheCloudflareDerive({
      prisma,
      env: ENV,
      fetchFn: reponses("b") as never,
      maintenant,
    });
    expect(r).toEqual({ issue: "fait", etat: "indisponible" });
    expect(ecrit(upsert).key).toBe(CLE_CONFIG_DERIVE);
    expect(ecrit(upsert).value["reglages"]).toMatchObject({ ssl: "b" });
  });

  it("référence différente : « ecart » puis une alerte qui ne cite aucune valeur", async () => {
    const { prisma, upsert } = fauxPrisma();
    const r = await tacheCloudflareDerive({
      prisma,
      env: { ...ENV, CLOUDFLARE_DERIVE_REFERENCE: JSON.stringify({ ssl: "attendu-zzz" }) },
      fetchFn: reponses("trouve-yyy") as never,
      maintenant,
    });
    expect(r).toEqual({ issue: "fait", etat: "ecart" });
    const [a] = alertesCloudflareDerive(ecrit(upsert).value as never, maintenant());
    expect(a?.quoi).toContain("ssl");
    expect(a?.quoi).not.toMatch(/zzz|yyy/);
  });

  it("relevé conforme de moins de 7 jours : pas relu", async () => {
    const f = vi.fn();
    const { prisma } = fauxPrisma({ leJour: "2026-02-27", etat: "ok" });
    const r = await tacheCloudflareDerive({
      prisma,
      env: ENV,
      fetchFn: f as never,
      maintenant,
    });
    expect(r).toEqual({ issue: "saute", motif: "recent" });
    expect(f).not.toHaveBeenCalled();
  });

  it("alerte muette si conforme ou périmé", () => {
    const base = { leJour: "2026-03-01", etat: "ecart", ecarts: ["ssl"] };
    expect(alertesCloudflareDerive({ ...base, etat: "ok" }, maintenant())).toEqual([]);
    expect(alertesCloudflareDerive({ ...base, leJour: "2026-01-01" }, maintenant())).toEqual([]);
    expect(alertesCloudflareDerive(null, maintenant())).toEqual([]);
  });
});
