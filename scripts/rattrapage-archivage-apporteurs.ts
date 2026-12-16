#!/usr/bin/env tsx
/**
 * Rattrapage de l'archivage automatique des apporteurs (2026-10-07).
 *
 * POURQUOI
 * --------
 * Depuis le 2026-10-07, une personne dont le contrat est contresigné, ou dont
 * l'issue de l'échange est « Non retenu », sort d'elle-même de la liste
 * « En cours » des apporteurs. Le passage automatique (worker, toutes les
 * 5 minutes) ne regarde que les 7 derniers jours ; ce script range les fiches
 * d'AVANT.
 *
 * CE QU'IL FAIT — ET NE FAIT PAS
 * ------------------------------
 * Il pose le statut « archivé » qui existe déjà, sur les lignes apporteur de ces
 * personnes. Il n'efface rien, ne purge rien, n'envoie aucun e-mail. Les fiches
 * restent visibles dans l'onglet « Archivés » (ou « Tous ») et « Désarchiver »
 * les rouvre.
 *
 * IDEMPOTENT : une ligne déjà archivée est sautée ; une ligne archivée
 * automatiquement puis désarchivée par Will porte une marque et n'est JAMAIS
 * ré-archivée. Le relancer ne fait rien de plus.
 *
 * USAGE (dans le conteneur worker, qui porte les sources)
 * -------------------------------------------------------
 *   pnpm rattrapage:archivage-apporteurs              # essai à blanc, n'écrit RIEN
 *   pnpm rattrapage:archivage-apporteurs --appliquer
 *
 * OPTION --sans-nouvelles (2026-12-08)
 * ------------------------------------
 * Au lieu des contrats et des « Non retenu », traite les « Sans nouvelles » de
 * 30 jours (`archivage-sans-nouvelles.ts`) : à blanc par défaut, il COMPTE ce
 * qui serait rangé puis ce qui serait rouvert ; rien n'est écrit sans --appliquer.
 *   pnpm rattrapage:archivage-apporteurs --sans-nouvelles
 *   pnpm rattrapage:archivage-apporteurs --sans-nouvelles --appliquer
 */

import { prisma } from "@/lib/prisma";
import { archiverApporteursTermines } from "@/features/commercial-application/archivage-auto-apporteurs";

async function sansNouvelles(appliquer: boolean): Promise<void> {
  const { archiverSansNouvelles, rouvrirSansNouvelles } =
    await import("@/features/commercial-application/archivage-sans-nouvelles");
  const r = await archiverSansNouvelles({ appliquer });
  const retour = await rouvrirSansNouvelles({ appliquer });
  console.log("");
  console.log(`personnes examinées            : ${r.personnesExaminees}`);
  console.log(
    `${appliquer ? "personnes archivées           " : "personnes à archiver          "}: ${r.personnesArchivees}`,
  );
  console.log(
    `${appliquer ? "fiches archivées              " : "fiches à archiver             "}: ${r.archivees}`,
  );
  console.log(`écartées à la revérification   : ${r.abandonnees}`);
  console.log(
    `${appliquer ? "fiches rouvertes (signe de vie)" : "fiches à rouvrir (signe de vie)"}: ${retour.rouvertes}`,
  );
  if (!appliquer) {
    console.log("");
    console.log("Essai à blanc. Relancer avec --appliquer pour écrire.");
  }
}

async function main(): Promise<void> {
  const appliquer = process.argv.includes("--appliquer");
  if (process.argv.includes("--sans-nouvelles")) {
    await sansNouvelles(appliquer);
    return;
  }
  const r = await archiverApporteursTermines({ appliquer, depuis: null });

  console.log("");
  console.log(`contrats contresignés          : ${r.personnesContresignees}`);
  console.log(`personnes « Non retenu »       : ${r.personnesNonRetenues}`);
  console.log(
    `${appliquer ? "fiches archivées              " : "fiches à archiver             "}: ${r.archivees}`,
  );
  console.log(`laissées ouvertes (désarchivées par Will) : ${r.laisseesOuvertes}`);
  console.log(
    `${appliquer ? "rouvertes (Non retenu → Retenu)" : "à rouvrir (Non retenu → Retenu)"}: ${r.desarchivees}`,
  );
  if (!appliquer) {
    console.log("");
    console.log("Essai à blanc. Relancer avec --appliquer pour écrire.");
  }
}

main()
  .catch((err) => {
    console.error("[rattrapage-archivage-apporteurs] échec :", err);
    process.exitCode = 1;
  })
  .finally(() => {
    void prisma.$disconnect();
  });
