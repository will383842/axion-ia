#!/usr/bin/env tsx
/**
 * Effacements faits AVANT la table `empreintes_interdites` (F14 lot B, B5). Lancé À LA MAIN par le
 * fondateur, jamais par un automate ni par un workflow.
 *
 * À blanc par défaut : ne fait que compter. `--appliquer` écrit les traces (empreintes seules) des
 * adresses encore en base d'une personne dont la demande a été supprimée « à sa demande ». Rien
 * d'autre n'est écrit : ni `email_oppositions`, ni suppression, ni mise à jour d'une fiche.
 * N'affiche que des nombres, jamais une adresse.
 *
 * Non rattrapable ici (à traiter à la main) : stagiaires anonymisés sans adresse signée,
 * candidatures supprimées, et toute adresse chiffrée (apporteurs, demandes, candidatures).
 */

import { ecrireTrace, preparerTrace } from "@/server/email-manuel/trace-effacement";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

async function main(): Promise<void> {
  const appliquer = process.argv.includes("--appliquer");

  const [stagiaires] = await prisma.$queryRaw<{ n: bigint }[]>`
    SELECT count(*) AS n FROM trainees t WHERE t.email LIKE '%@anonymise.invalid' AND NOT EXISTS (
      SELECT 1 FROM enrollments e JOIN emargement_signatures s ON s.enrollment_id = e.id
      WHERE e.trainee_id = t.id AND s.signataire_email IS NOT NULL)`;
  const motifs = await prisma.$queryRaw<{ motif: string | null; n: bigint }[]>`
    SELECT changes->>'motif' AS motif, count(*) AS n FROM activity_logs
    WHERE action = 'submission.erased' GROUP BY 1`;
  const candidatures = await prisma.$queryRaw<{ action: string; n: bigint }[]>`
    SELECT action, count(*) AS n FROM activity_logs
    WHERE action IN ('jobapplication.deleted', 'jobapplication.self_erased') GROUP BY 1`;
  const adresses = await prisma.$queryRaw<{ e: string }[]>`
    WITH a AS (SELECT email::text AS e FROM client_contact_adresses
      UNION SELECT email::text FROM trainers UNION SELECT email::text FROM trainees
      UNION SELECT invitee_email::text FROM calendly_events)
    SELECT DISTINCT lower(btrim(a.e)) AS e FROM a WHERE EXISTS (SELECT 1 FROM activity_logs l
      WHERE l.action = 'submission.erased' AND l.changes->>'motif' = 'demande_personne'
        AND l.changes->>'contactEmailHash' = encode(sha256(convert_to(lower(btrim(a.e)), 'UTF8')), 'hex'))`;

  console.log(`stagiaires anonymisés sans adresse signée : ${stagiaires?.n ?? 0n}`);
  for (const m of motifs) console.log(`demandes supprimées (${m.motif ?? "sans motif"}) : ${m.n}`);
  for (const c of candidatures) console.log(`candidatures supprimées (${c.action}) : ${c.n}`);
  console.log(`adresses encore présentes à bloquer : ${adresses.length}`);

  if (appliquer) {
    let lignes = 0;
    let incompletes = 0;
    for (const { e } of adresses) {
      const cibleId = hashEmailForLookup(e);
      if (cibleId === null) continue;
      const trace = await preparerTrace(
        { adresses: [e] },
        { regle: "toujours", origine: "reprise", cibleId },
      );
      await ecrireTrace(prisma, trace);
      lignes += trace.length;
      if (trace.some((l) => !l.complete)) incompletes += 1;
    }
    console.log(`traces préparées : ${lignes} ; personnes au suivi incomplet : ${incompletes}`);
  } else {
    console.log("à blanc : rien n'est écrit (--appliquer pour écrire les traces)");
  }
  await prisma.$disconnect();
}

main().catch(async (err: unknown) => {
  console.error("reprise impossible :", err instanceof Error ? err.name : "erreur");
  await prisma.$disconnect();
  process.exitCode = 1;
});
