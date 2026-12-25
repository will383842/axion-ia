/**
 * Un job annulé s'arrête : la chaîne contourne le routeur, la garde du job est donc attendue
 * avant la réservation (test 7). Aucun réseau, aucune base ; identifiants de test.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GenerationRequest } from "../../providers/IProvider";
import { inscrirePlafondJob } from "../../providers/plafond-job";
import { JobAnnuleError } from "@/server/queue/lib/annulation-job";
import { MODELES_ROLES } from "../roles/commun";
import { creerAppelModeleChaine, type DependancesAppelChaine } from "./appel-modele-io";

const retraits: Array<() => void> = [];
afterEach(() => {
  for (const r of retraits.splice(0)) r();
});

describe("chaîne annulée", () => {
  it("7. la garde du job lève : `reserver` et l'appel ne sont pas atteints", async () => {
    const reserver = vi.fn(async (_r: GenerationRequest) => ({
      model: "m",
      reservation: { id: "L1", cumulJourUsd: 0, cumulMoisBlogUsd: 0 },
    }));
    const appeler = vi.fn(async () => ({
      content: [{ type: "text", text: "{}" }],
      stop_reason: "end_turn",
      usage: { input_tokens: 1, output_tokens: 1 },
    }));
    const appel = creerAppelModeleChaine("job-annule", "blog_article", {
      reserver: reserver as unknown as NonNullable<DependancesAppelChaine["reserver"]>,
      solder: vi.fn(async () => undefined),
      appeler: appeler as unknown as NonNullable<DependancesAppelChaine["appeler"]>,
      env: { DATABASE_URL: "postgresql://u:p@db.interne:5432/axion" },
    });
    retraits.push(
      inscrirePlafondJob("job-annule", async () => {
        throw new JobAnnuleError("job-annule");
      }),
    );
    await expect(
      appel({
        system: "s",
        user: "u",
        maxTokens: 100,
        role: "redacteur",
        modele: MODELES_ROLES["redacteur"],
      } as never),
    ).rejects.toBeInstanceOf(JobAnnuleError);
    expect(reserver).not.toHaveBeenCalled();
    expect(appeler).not.toHaveBeenCalled();
  });
});
