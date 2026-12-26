/**
 * C44 : refus du modèle (aucune relance de mise en forme payée) et plafonds relus avant chaque reprise
 * d'un tour en pause. Aucun réseau, aucune base. Chiffres FICTIFS.
 */
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { BlogClaudeRefusError } from "../../providers/blog-claude";
import type { ReponseMessages } from "../../clients/claude-search";
import { inscrirePlafondJob } from "../../providers/plafond-job";
import {
  appelerRole,
  CompteurCout,
  lireJsonAvecUneCorrection,
  MODELES_ROLES,
  PLAFOND_ROLE_USD,
  PlafondAtteintError,
  type AppelModele,
} from "../roles/commun";
import { schemaJsonDe } from "../roles/schema-json";
import { creerAppelModeleChaine, type DependancesAppelChaine } from "./appel-modele-io";

const schema = z.object({ ok: z.boolean() });
const usage = { input_tokens: 1000, output_tokens: 500 };
const rep = (texte: string, stop_reason: string): ReponseMessages => ({
  content: [{ type: "text", text: texte }],
  stop_reason,
  usage,
});

function montage(jobId = "job-plafond") {
  const reserver = vi.fn(async () => ({
    model: "m",
    reservation: { id: "L1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
  }));
  const solder = vi.fn(async () => undefined);
  const appeler = vi.fn(async (_c: Record<string, unknown>) => rep('{"ok":true}', "end_turn"));
  const appel = creerAppelModeleChaine(jobId, "blog_article", {
    reserver: reserver as unknown as NonNullable<DependancesAppelChaine["reserver"]>,
    solder,
    appeler,
    env: { DATABASE_URL: "postgresql://u:p@db.interne:5432/axion" },
  });
  return { appel, reserver, solder, appeler };
}

const OUTILS = {
  system: "s",
  user: "u",
  maxTokens: 2000,
  outils: ["web_search", "web_fetch"] as const,
  maxRecherches: 1,
  maxLectures: 1,
  schemaJson: schemaJsonDe(schema),
};
const direct = (appel: AppelModele, extra: Record<string, unknown> = {}) =>
  appel({ ...OUTILS, role: "collecteur", modele: MODELES_ROLES.collecteur, ...extra });

describe("refus du modèle : aucune relance de mise en forme payée", () => {
  it.each([
    ["JSON coupé", '{"ok":'],
    ["JSON hors schéma", '{"ok":"je refuse"}'],
  ])("%s : un seul appel payé, erreur et arrêt gardés au diagnostic", async (_n, texte) => {
    for (const outils of [true, false]) {
      const m = montage();
      m.appeler.mockResolvedValue(rep(texte, "refusal"));
      const compteur = new CompteurCout();
      const requete = outils ? OUTILS : { system: "s", user: "u", maxTokens: 2000 };
      const r = await appelerRole(m.appel, compteur, "collecteur", requete);
      const lu = await lireJsonAvecUneCorrection(m.appel, compteur, "collecteur", r, schema, 2000);
      expect(m.appeler).toHaveBeenCalledTimes(1);
      expect(lu).toMatchObject({ ok: false, diagnostic: { arret: "refusal" } });
    }
  });
});

describe("tour en pause : plafonds relus avant chaque reprise", () => {
  const presqueVide = { resteRoleUsd: 0.01 };

  it("plafond du rôle : pas de reprise, la réponse partielle exploitable est gardée", async () => {
    const m = montage();
    m.appeler.mockResolvedValue(rep('{"ok":true}', "pause_turn"));
    const r = await direct(m.appel, presqueVide);
    expect(m.appeler).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ texte: '{"ok":true}', arret: "pause_turn" });
    expect(m.solder).toHaveBeenCalledTimes(1);
  });

  it("la réponse partielle gardée passe par le même filtre des sources", async () => {
    const m = montage();
    const faits = z.object({
      faits: z.array(z.object({ enonce: z.string(), url: z.string().nullable() })),
    });
    m.appeler.mockResolvedValue(
      rep('{"faits":[{"enonce":"x","url":"https://jamais-lue.example/p"}]}', "pause_turn"),
    );
    const r = await direct(m.appel, { ...presqueVide, schemaJson: schemaJsonDe(faits) });
    expect(r.texte).not.toContain("jamais-lue.example");
    expect(m.appeler).toHaveBeenCalledTimes(1);
  });

  it("plafond du rôle, réponse inexploitable : erreur de plafond, coût réel soldé et porté", async () => {
    const m = montage();
    m.appeler.mockResolvedValue(rep("je cherche encore", "pause_turn"));
    const erreur = await direct(m.appel, presqueVide).catch((e: unknown) => e);
    expect(erreur).toBeInstanceOf(PlafondAtteintError);
    expect(erreur).toMatchObject({ role: "collecteur", coutUsd: expect.any(Number) });
    expect((erreur as PlafondAtteintError).message).toMatch(/Plafond.*pause/);
    expect(m.appeler).toHaveBeenCalledTimes(1);
    expect(m.solder).toHaveBeenCalledWith("L1", expect.closeTo(0.007, 6), expect.anything());
  });

  it("appelerRole transmet le reste du rôle et compte le coût d'un appel arrêté au plafond", async () => {
    let recu: unknown;
    const compteur = new CompteurCout();
    compteur.ajouter("collecteur", 0.25);
    await expect(
      appelerRole(
        async (requete) => {
          recu = requete.resteRoleUsd;
          throw new PlafondAtteintError("Plafond", "collecteur", 0.03);
        },
        compteur,
        "collecteur",
        OUTILS,
      ),
    ).rejects.toThrow("Plafond");
    expect(recu).toBeCloseTo(PLAFOND_ROLE_USD.collecteur - 0.25, 9);
    expect(compteur.totalUsd).toBeCloseTo(0.28, 9);
  });

  it("garde du job (équipe) au plafond : pas de reprise", async () => {
    const m = montage("job-garde");
    let lectures = 0;
    const retirer = inscrirePlafondJob("job-garde", async () => {
      lectures += 1;
      if (lectures > 1) {
        throw Object.assign(new Error("Plafond par job atteint"), { name: "PlafondJobAtteint" });
      }
    });
    m.appeler.mockResolvedValue(rep('{"ok":true}', "pause_turn"));
    await expect(direct(m.appel)).resolves.toMatchObject({ texte: '{"ok":true}' });
    retirer();
    expect(m.appeler).toHaveBeenCalledTimes(1);
  });

  it("réservation de la reprise refusée « plafond_job » : réponse partielle gardée", async () => {
    const m = montage();
    m.appeler.mockResolvedValue(rep('{"ok":true}', "pause_turn"));
    m.reserver
      .mockResolvedValueOnce({
        model: "m",
        reservation: { id: "L1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
      })
      .mockRejectedValue(new BlogClaudeRefusError("Plafond du job atteint", "plafond_job"));
    await expect(direct(m.appel)).resolves.toMatchObject({ texte: '{"ok":true}' });
    expect(m.appeler).toHaveBeenCalledTimes(1);
  });

  it("une annulation du job pendant la pause remonte telle quelle", async () => {
    const m = montage("job-annule");
    let lectures = 0;
    const retirer = inscrirePlafondJob("job-annule", async () => {
      lectures += 1;
      if (lectures > 1) throw Object.assign(new Error("annulé"), { name: "JobAnnuleError" });
    });
    m.appeler.mockResolvedValue(rep('{"ok":true}', "pause_turn"));
    await expect(direct(m.appel)).rejects.toMatchObject({ name: "JobAnnuleError" });
    retirer();
  });

  it("sous les plafonds : la reprise a lieu comme avant", async () => {
    const m = montage();
    m.appeler.mockResolvedValueOnce(rep("…", "pause_turn"));
    await direct(m.appel);
    expect(m.appeler).toHaveBeenCalledTimes(2);
  });
});
