import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { lireSuiviCorrections } from "../lecture";
import { validerMotifGsc } from "../valider";

const NOW = new Date("2026-12-29T10:00:00Z");
const ligne = (etat: string, motif: string | null, extra: Record<string, unknown> = {}) => ({
  cible: "/fr/a",
  etat,
  details: {
    action: "redirection_301",
    adresses: ["/fr/a", "/fr/b"],
    suivi: {
      depuis: "2026-12-01",
      motif,
      j28: { le: "2026-12-29", motifsRestants: 0, adressesCorrigees: 2 },
    },
    ...extra,
  },
});
const prismaDe = (lignes: unknown[] | Error, stamp: unknown = null) =>
  ({
    seoOpportunite: {
      findMany:
        lignes instanceof Error
          ? vi.fn().mockRejectedValue(lignes)
          : vi.fn().mockResolvedValue(lignes),
      updateMany: vi.fn().mockResolvedValue({ count: 2 }),
    },
    contentGenConfig: {
      findUnique: vi.fn().mockResolvedValue(stamp ? { value: stamp } : null),
      upsert: vi.fn().mockResolvedValue({}),
    },
  }) as never;

describe("V4-2 lecture du suivi", () => {
  it("source illisible ⇒ « indisponible », jamais zéro", async () => {
    expect(await lireSuiviCorrections(prismaDe(new Error("x")), NOW)).toEqual({
      etat: "indisponible",
    });
  });
  it("aucune correction suivie ⇒ état vide honnête (tâche jamais passée : majLe null)", async () => {
    const r = await lireSuiviCorrections(prismaDe([]), NOW);
    expect(r).toMatchObject({ etat: "ok", majLe: null, perime: false });
    if (r.etat === "ok")
      expect(r.compteurs).toEqual({ suivies: 0, corrigees: 0, aRevoir: 0, validees: 0 });
  });
  it("groupe PAR MOTIF, compte les états et ignore les lignes d'une autre action", async () => {
    const r = await lireSuiviCorrections(
      prismaDe(
        [
          ligne("corrigee", "redirection"),
          ligne("corrigee", "redirection"),
          ligne("a_revoir", "soft_404"),
          ligne("validee_gsc", "redirection"),
          {
            ...ligne("corrigee", "redirection"),
            details: { action: "autre", suivi: { depuis: "2026-12-01" } },
          },
        ],
        { majLe: "2026-12-22T08:37:00.000Z", chantiers: {} },
      ),
      NOW,
    );
    if (r.etat !== "ok") throw new Error("ok attendu");
    expect(r.compteurs).toEqual({ suivies: 4, corrigees: 2, aRevoir: 1, validees: 1 });
    expect(r.aValider).toEqual([
      { motif: "redirection", libelle: "Page avec redirection", adresses: 4, depuis: "2026-12-01" },
    ]);
    expect(r.aRevoir[0]).toMatchObject({ motif: "soft_404", libelle: "Soft 404" });
    expect(r.perime).toBe(false);
  });
  it("périmé au-delà de 14 jours", async () => {
    const r = await lireSuiviCorrections(prismaDe([], { majLe: "2026-12-01T08:00:00.000Z" }), NOW);
    expect(r).toMatchObject({ etat: "ok", perime: true });
  });
  it("aucune requête de recherche dans la sortie (motifs, nombres, chemins seulement)", async () => {
    const r = await lireSuiviCorrections(
      prismaDe([ligne("a_revoir", "redirection", { requete: "formation ia lyon" })]),
      NOW,
    );
    expect(JSON.stringify(r)).not.toContain("formation ia lyon");
  });
});

describe("V4-2 geste « C'est fait »", () => {
  it("passe à validee_gsc les corrections « corrigee » du motif, avec garde d'état", async () => {
    const p = prismaDe([
      { id: "1", ...ligne("corrigee", "redirection") },
      { id: "2", ...ligne("corrigee", "soft_404") },
    ]);
    const n = await validerMotifGsc(p, "redirection");
    expect(n).toBe(2);
    const arg = (p as never as { seoOpportunite: { updateMany: ReturnType<typeof vi.fn> } })
      .seoOpportunite.updateMany.mock.calls[0]![0];
    expect(arg).toEqual({
      where: { id: { in: ["1"] }, etat: "corrigee" },
      data: { etat: "validee_gsc" },
    });
  });
  it("l'action serveur refuse tout rôle autre qu'administrateur AVANT toute lecture", () => {
    const src = readFileSync(
      "src/server/actions/content-gen/pilotage-suivi-corrections.ts",
      "utf8",
    );
    expect(src).toMatch(/await exigerAdministrateur\(\);[\s\S]*validerMotifGsc/);
    expect(src).not.toMatch(/requireAdmin\(/);
  });
});

describe("V4-2 les lecteurs existants ignorent les nouveaux états", () => {
  it.each([
    "src/server/seo-pilotage/rapport-donnees.ts",
    "src/server/seo-pilotage/actions/proposer-tache.ts",
    "src/server/seo-pilotage/maj-propositions/lecture.ts",
    "src/server/seo-pilotage/lecture-unique/opportunites-valeur.ts",
    "src/server/seo-pilotage/ecran/lecture.ts",
  ])("%s ne lit que les lignes « ouverte »", (f) => {
    const src = readFileSync(f, "utf8");
    expect(src).toMatch(/seoOpportunite\.findMany\(\{\s*where: \{ etat: "ouverte"/);
  });
});

describe("V4-2 tâche branchée", () => {
  it("file, cadence, battement et worker connaissent « suivi-corrections » (à la fin)", () => {
    const q = readFileSync("src/server/queue/queues.ts", "utf8");
    expect(q).toContain('tache: "suivi-corrections"');
    const p = readFileSync("src/server/seo-pilotage/planification.ts", "utf8");
    expect(p).toContain('PATTERN_SEO_SUIVI_CORRECTIONS = "37 8 * * 2"');
    const w = readFileSync("src/server/queue/workers/seo-pilotage-worker.ts", "utf8");
    expect(w).toMatch(/"battement",[\s\S]*"suivi-corrections",[\s\S]*\] as const/);
  });
});
