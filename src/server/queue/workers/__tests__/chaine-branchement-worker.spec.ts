/**
 * Lot L4 : le worker de génération n'atteint la chaîne que derrière ses interrupteurs, et la garde
 * « faits + porte » n'est pas touchée (conception § 6, tests 2, 4, 5, 22). Tests de contrat sur la
 * source, comme `equipe-editoriale-interrupteur.spec.ts`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/content-gen/queue/reservation-jour-io", () => ({
  portReservationJourReel: () => ({
    reserver: async () => 0,
    liberer: async () => undefined,
    depenseDuJour: async () => 0,
  }),
}));
vi.mock("@/server/content-gen/config-store", () => ({ readContentGenConfigDirect: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/content-gen/chaine/branchement/ports-io", () => ({
  creerPortsChaine: vi.fn(),
  estUrlStub: () => false,
}));

import { chaineTraiteCeJob } from "@/server/content-gen/chaine/branchement/execution-io";
import { chaineDoitTraiter } from "@/server/content-gen/chaine/branchement/selection";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";

const SOURCE = readFileSync(join(__dirname, "..", "content-gen-worker.ts"), "utf8");
const lire = vi.mocked(readContentGenConfigDirect);

describe("worker content-gen : branchement de la chaîne éditoriale (voie API)", () => {
  it("éteinte, aucune lecture de la console : `chaineTraiteCeJob(false)` rend faux sans rien lire", async () => {
    lire.mockClear();
    expect(await chaineTraiteCeJob(false, { CONTENT_CHAINE_EDITORIALE: "true" })).toBe(false);
    expect(lire).not.toHaveBeenCalled();
  });

  it("interrupteur général éteint : faux, sans lecture de la console", async () => {
    lire.mockClear();
    expect(await chaineTraiteCeJob(true, {})).toBe(false);
    expect(lire).not.toHaveBeenCalled();
  });

  it("réglage console absent ou éteint : faux (échec fermé vers le chemin d'avant)", async () => {
    lire.mockResolvedValueOnce(null);
    expect(await chaineTraiteCeJob(true, { CONTENT_CHAINE_EDITORIALE: "true" })).toBe(false);
    lire.mockResolvedValueOnce({ actif: false, sujetsParJour: 2 });
    expect(await chaineTraiteCeJob(true, { CONTENT_CHAINE_EDITORIALE: "true" })).toBe(false);
    lire.mockRejectedValueOnce(new Error("base"));
    expect(await chaineTraiteCeJob(true, { CONTENT_CHAINE_EDITORIALE: "true" })).toBe(false);
  });

  it("réglage console allumé ET interrupteur : vrai", async () => {
    lire.mockResolvedValueOnce({ actif: true, sujetsParJour: 2 });
    expect(await chaineTraiteCeJob(true, { CONTENT_CHAINE_EDITORIALE: "true" })).toBe(true);
  });

  it("la décision d'environnement exige l'origine « plan 365 » et tous les rôles", () => {
    const env = {
      CONTENT_CHAINE_EDITORIALE: "true",
      CONTENT_CHAINE_ROLE_STRATEG: "true",
      CONTENT_CHAINE_ROLE_COLLECTEUR: "true",
      CONTENT_CHAINE_ROLE_REDACTEUR: "true",
      CONTENT_CHAINE_ROLE_EXPERT: "true",
      CONTENT_CHAINE_ROLE_VERIFICATEUR: "true",
      CONTENT_CHAINE_ROLE_EDITEUR: "true",
    };
    expect(chaineDoitTraiter({ plan365: { id: "E01" } }, env)).toBe(true);
    expect(chaineDoitTraiter({}, env)).toBe(false);
    expect(
      chaineDoitTraiter(
        { plan365: { id: "E01" } },
        { ...env, CONTENT_CHAINE_ROLE_EDITEUR: "false" },
      ),
    ).toBe(false);
    expect(chaineDoitTraiter({ plan365: { id: "E01" } }, {})).toBe(false);
  });

  it("la chaîne est décidée avant l'équipe, exclusive avec elle, jamais sur une reprise de la boucle qualité", () => {
    expect(SOURCE).toMatch(
      /const parChaine =\s*sujetChaine !== null &&\s*improvementFeedback === undefined &&\s*\(await chaineTraiteCeJob\(chaineDoitTraiter\(inputPayload, process\.env\)\)\);/,
    );
    expect(SOURCE).toMatch(/const equipeOrchestree =\s*!parChaine &&/);
    expect(SOURCE.indexOf("const parChaine")).toBeLessThan(
      SOURCE.indexOf("const equipeOrchestree"),
    );
  });

  it("test 22 : la chaîne remplace le générateur, jamais le fact-check ni la porte en aval", () => {
    const debut = SOURCE.indexOf("if (parChaine && sujetChaine) {");
    expect(debut).toBeGreaterThan(0);
    // Le fact-check Claude, la porte du point final et le choix du statut restent ceux d'avant.
    expect(SOURCE).toContain("if (factCheckClaudeActif(contentType) && !suiviEquipe) {");
    expect(SOURCE).toContain("verifierConditionsAvantPorte({");
    expect(SOURCE).toContain(
      'else if (fullAutoPublishRequested || plan365AutoRequested) nextStatus = "approved";',
    );
  });

  it("test 5 : le worker ne pose jamais lui-même le marqueur du fact-check pour la chaîne", () => {
    const bloc = SOURCE.slice(
      SOURCE.indexOf("if (parChaine && sujetChaine) {"),
      SOURCE.indexOf("} else if (suiviEquipe) {"),
    );
    expect(bloc).not.toContain("factCheckClaudePasse");
    expect(bloc).not.toContain("factCheckClaudeAboutiSansReserve");
  });

  it("un report voulu n'est pas traité comme un échec : DelayedError remonte avant le passage en `failed`", () => {
    const i = SOURCE.indexOf('err.name === "DelayedError"');
    const j = SOURCE.indexOf('status: "failed",\n        errorMessage: errMsg');
    expect(i).toBeGreaterThan(0);
    expect(i).toBeLessThan(j);
  });

  it("relecture 1c : la boucle qualité ne reprend jamais un article de la chaîne", () => {
    expect(SOURCE).toMatch(/const eligibleQualityLoop =\s*!parChaine &&/);
  });

  it("relecture 1c : un job déjà traité repart en relecture humaine, jamais restauré en failed", () => {
    expect(SOURCE).toContain(
      "await reprendreEnAvalChaine(contentGenJobId, r.etat, dbJob.status, jeton);",
    );
    expect(SOURCE).not.toMatch(/data: \{ status: dbJob\.status \}/);
  });

  it("L6a : la tâche chaine-relecture est traitée avant tout pipeline de génération, après le kill switch", () => {
    const kill = SOURCE.indexOf("readKillSwitchFailSafe();");
    const tache = SOURCE.indexOf("if (job.name === NOM_TACHE_RELECTURE) {");
    const recherche = SOURCE.indexOf("const dbJob = await prisma.contentGenJob.findUnique");
    expect(kill).toBeGreaterThan(0);
    expect(tache).toBeGreaterThan(kill);
    expect(tache).toBeLessThan(recherche);
    expect(SOURCE).toMatch(
      /derniereTentative: job\.attemptsMade \+ 1 >= \(job\.opts\.attempts \?\? 1\)/,
    );
  });

  it("relecture 1c : un dépôt manuel n'est JAMAIS généré (refus avant tout pipeline)", () => {
    const refus = SOURCE.indexOf("if (dbJob.createdBy === CREATEUR_DEPOT) {");
    const premierPipeline = SOURCE.indexOf('await logStep(contentGenJobId, "kb_retrieve"');
    expect(refus).toBeGreaterThan(0);
    expect(refus).toBeLessThan(premierPipeline);
    expect(SOURCE).toMatch(/dépôt manuel, jamais généré par le worker/);
  });

  it("relecture 1c : l'échec définitif de chaine-relecture replie le dépôt en relecture humaine", () => {
    expect(SOURCE).toMatch(
      /job\?\.name === NOM_TACHE_RELECTURE &&\s*job\.attemptsMade >= \(job\.opts\.attempts \?\? 1\)/,
    );
    expect(SOURCE).toContain('replierEnRelectureHumaine(job.data.contentGenJobId, "chaine_echec")');
  });

  it("le worker n'importe jamais les rôles de la chaîne (garde contrat-roles)", () => {
    expect(SOURCE).not.toMatch(/chaine\/roles/);
  });
});
