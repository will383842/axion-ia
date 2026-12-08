import { describe, expect, it, vi } from "vitest";

import {
  CLE_FICHE_MENSUELLE,
  brutDepuisFormulaire,
  deposerFiche,
  lireFiche,
} from "../lecture-manuelle-stockage";
import { CLES_LIGNES, QUESTIONS_COPILOT } from "../lecture-manuelle";
import { lireEquipe } from "../equipe";

function formulaireComplet(): FormData {
  const f = new FormData();
  f.set("lueLe", "2026-12-01");
  for (const c of CLES_LIGNES) f.set(`statut_${c}`, "rien_a_signaler");
  QUESTIONS_COPILOT.forEach((_, i) => f.set(`copilot_${i}`, "RAS"));
  return f;
}
const redisFactice = (valeur: string | null = null) => ({
  get: vi.fn(async () => valeur),
  set: vi.fn(async () => "OK"),
});

describe("formulaire de dépôt", () => {
  it("un formulaire complet est accepté et stocké SANS expiration", async () => {
    const redis = redisFactice();
    const r = await deposerFiche(redis, brutDepuisFormulaire(formulaireComplet()));
    expect(r.ok).toBe(true);
    expect(redis.set).toHaveBeenCalledTimes(1);
    const args = redis.set.mock.calls[0] as unknown as unknown[];
    expect(args[0]).toBe(CLE_FICHE_MENSUELLE);
    expect(args).toHaveLength(2); // pas de EX/PX : clé durable
  });

  it("une ligne « à signaler » sans note est refusée et rien n'est écrit", async () => {
    const f = formulaireComplet();
    f.set("statut_securite", "a_signaler");
    const redis = redisFactice();
    const r = await deposerFiche(redis, brutDepuisFormulaire(f));
    expect(r.ok).toBe(false);
    expect(redis.set).not.toHaveBeenCalled();
  });

  it("une réponse Copilot manquante est refusée", async () => {
    const f = formulaireComplet();
    f.delete("copilot_3");
    const redis = redisFactice();
    expect((await deposerFiche(redis, brutDepuisFormulaire(f))).ok).toBe(false);
    expect(redis.set).not.toHaveBeenCalled();
  });
});

describe("lireFiche", () => {
  it("clé absente, JSON cassé ou fiche invalide : null (donc « non lu »)", async () => {
    expect(await lireFiche(redisFactice(null))).toBeNull();
    expect(await lireFiche(redisFactice("{pas du json"))).toBeNull();
    expect(await lireFiche(redisFactice('{"lueLe":"x"}'))).toBeNull();
  });
  it("une fiche stockée à 10 lignes (avant K3) reste lue : les 4 lignes absentes sont « non lues », le reste intact", async () => {
    const lignes: Record<string, unknown> = {};
    for (const c of CLES_LIGNES) lignes[c] = { statut: "rien_a_signaler" };
    for (const c of ["pages_motifs", "signaux_web", "https", "ameliorations"]) delete lignes[c];
    const json = JSON.stringify({
      lueLe: "2026-12-01",
      lignes,
      copilot: QUESTIONS_COPILOT.map((question) => ({ question, reponse: "ok" })),
    });
    const f = await lireFiche(redisFactice(json));
    expect(f).not.toBeNull();
    expect(f!.lignes["pages_motifs"]).toEqual({ statut: "non_lue" });
    expect(f!.lignes["securite"]).toEqual({ statut: "rien_a_signaler" });
  });
  it("le DÉPÔT exige toujours les 14 lignes (la tolérance ne vaut que pour la relecture)", async () => {
    const f = formulaireComplet();
    f.delete("statut_pages_motifs");
    const redis = redisFactice();
    expect((await deposerFiche(redis, brutDepuisFormulaire(f))).ok).toBe(false);
    expect(redis.set).not.toHaveBeenCalled();
  });
  it("relit une fiche déposée", async () => {
    const redis = redisFactice();
    await deposerFiche(redis, brutDepuisFormulaire(formulaireComplet()));
    const json = (redis.set.mock.calls[0] as unknown as string[])[1]!;
    expect((await lireFiche(redisFactice(json)))?.lueLe).toBe("2026-12-01");
  });
});

describe("onglet Équipe", () => {
  it("sans fiche : l'état de lecture est « non_lu », jamais « rien à signaler »", async () => {
    const e = await lireEquipe({ contentGenConfig: { findMany: vi.fn(async () => []) } } as never, {
      redis: redisFactice(null),
      aujourdhui: "2026-12-04",
    });
    expect(e!.lectureMensuelle?.global).toBe("non_lu");
  });
  it("Redis illisible : lectureMensuelle null (indisponible), pas « non_lu » inventé", async () => {
    const e = await lireEquipe({ contentGenConfig: { findMany: vi.fn(async () => []) } } as never, {
      redis: { get: vi.fn().mockRejectedValue(new Error("x")) },
      aujourdhui: "2026-12-04",
    });
    expect(e!.lectureMensuelle).toBeNull();
  });
});
