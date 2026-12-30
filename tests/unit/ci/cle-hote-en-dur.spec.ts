import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Surveillance : clé d'hôte du serveur connue d'avance. Un workflow ne doit pas
// apprendre l'identité du serveur au moment de se connecter.

const DOSSIER = join(process.cwd(), ".github", "workflows");
const APPRIS_A_LA_CONNEXION = /ssh-keyscan|StrictHostKeyChecking[= ]["']?(no|accept-new)/;

// Workflows pas encore traités (relevé du 2026-12-30).
// Cette liste ne peut que DIMINUER : on n'y ajoute jamais de ligne.
const PAS_ENCORE_TRAITES = [
  "actualites-quatre-textes.yml",
  "admin-emergency-migrate.yml",
  "admin-enable-v2.yml",
  "articles-manuels-seed.yml",
  "audit-final-actions.yml",
  "careers-formateur-seed.yml",
  "careers-grenoble-seed.yml",
  "careers-offres-seed.yml",
  "content-gen-seed.yml",
  "coolify-bypass-restart.yml",
  "coolify-cles-anthropic.yml",
  "coolify-force-recreate.yml",
  "coolify-system-restart.yml",
  "crible-stock-articles.yml",
  "deploy-coolify.yml",
  "depot-annexe-apporteurs.yml",
  "enable-openai-embeddings.yml",
  "galerie-reecriture.yml",
  "galerie-textes-images.yml",
  "image-bank-import-auto.yml",
  "image-bank-seed.yml",
  "import-pack-journee-ia.yml",
  "offres-retrait-ancien-slogan.yml",
  "redis-aligner-les-applications.yml",
  "retrait-mentions-financement.yml",
  "retrait-prix-residuels.yml",
  "rotation-redis.yml",
  "seed-kb-manual.yml",
  "vps-installer-sauvegarde-fichiers.yml",
];

const fichiers = readdirSync(DOSSIER).filter((nom) => /\.ya?ml$/.test(nom));
const fautifs = fichiers.filter((nom) =>
  APPRIS_A_LA_CONNEXION.test(readFileSync(join(DOSSIER, nom), "utf8")),
);

describe("workflows : clé d'hôte du serveur connue d'avance", () => {
  it("lit bien les workflows", () => {
    expect(fichiers.length).toBeGreaterThan(0);
  });

  it("aucun workflow hors liste n'apprend la clé à la connexion", () => {
    expect(fautifs.filter((nom) => !PAS_ENCORE_TRAITES.includes(nom))).toEqual([]);
  });

  it("chaque exception reste nécessaire (sinon la retirer de la liste)", () => {
    expect(PAS_ENCORE_TRAITES.filter((nom) => !fautifs.includes(nom))).toEqual([]);
  });
});
