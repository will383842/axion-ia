/**
 * Chaque geste d'effacement prépare la trace durable (`trace-effacement.ts`) : sans elle, le bouton
 * « Écrire un e-mail » pourrait écrire de nouveau à la personne. Garde de présence seulement ; le
 * comportement est jugé par `tests/integration/emails-manuels/trace-durable.spec.ts`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const GESTES = [
  "src/server/qualiopi/portail/rgpd-service.ts",
  "src/server/careers/effacement-par-le-candidat.ts",
  "src/features/admin-job-applications/actions.ts",
  "src/server/careers/candidature-rgpd.ts",
  "src/features/admin-submissions/actions.ts",
  "src/lib/rgpd-erase.ts",
  "src/lib/rgpd-formateur-independant.ts",
  "src/features/apporteurs-reseau/retrait.ts",
  "src/features/dossier-client/retrait-personne.ts",
  "src/features/dossier-client/suppression-manuelle.ts",
  "src/server/equipe/retrait/retrait.ts",
  "src/server/queue/workers/retention-purge-worker.ts",
  "src/server/actions/intervention-documents/recipients.actions.ts",
];

const lire = (f: string): string => readFileSync(join(process.cwd(), f), "utf8");

describe("les gestes d'effacement posent la trace", () => {
  it.each(GESTES)("%s appelle preparerTrace", (fichier) => {
    expect(lire(fichier)).toMatch(/\bpreparerTraces?\(/);
  });

  /** Le corps d'une fonction exportée de `rgpd-erase.ts`. */
  const corps = (fonction: string): string => {
    const source = lire("src/lib/rgpd-erase.ts");
    const debut = source.indexOf(`export async function ${fonction}(`);
    expect(debut).toBeGreaterThan(-1);
    return source.slice(debut, source.indexOf("\nexport ", debut + 1));
  };

  it.each([
    "eraseSubmissionsForEmail",
    "eraseCalendlyEventsForEmail",
    "eraseReseauApporteurForEmail",
    "eraseDocumentRecipientsForEmail",
    "effacerCibleParAdresses",
    "neutraliserEmailsManuelsPour",
  ])("rgpd-erase : %s commence par la trace", (fonction) => {
    expect(corps(fonction)).toContain("await tracerAvantEffacement(");
  });

  it.each(["eraseClientsForEmail", "purgerPreuvesAccordEchues"])(
    "rgpd-erase : %s prépare la trace puis l'écrit",
    (fonction) => {
      expect(corps(fonction)).toMatch(/await preparerTraces?\([\s\S]*await ecrireTrace\(tx, /);
    },
  );

  it.each([
    ["src/features/dossier-client/suppression-manuelle.ts", 1],
    ["src/server/actions/intervention-documents/recipients.actions.ts", 1],
    ["src/lib/rgpd-erase.ts", 1],
  ])("%s : un ménage refuse quand le suivi est impossible", (fichier, fois) => {
    expect(lire(fichier).split('sansSuivi: "refuser"')).toHaveLength(fois + 1);
  });
});
