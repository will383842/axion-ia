import "server-only";

import { logQualiopiActivity } from "@/server/actions/qualiopi/_guards";

type SessionJournal = Parameters<typeof logQualiopiActivity>[0]["session"];

/** Une ligne de journal par devis envoyé avec le questionnaire. Jamais le lien : il vaut signature. */
export async function journaliserDevisEnvoyes(
  ids: readonly string[],
  session: SessionJournal | null,
): Promise<void> {
  if (session === null) return;
  for (const id of ids) {
    await logQualiopiActivity({
      action: "qualiopi.devis.send",
      targetType: "Devis",
      targetId: id,
      changes: {
        statut: "envoye",
        pdfGenere: true,
        lienSignatureEmis: true,
        parQuestionnaire: true,
      },
      session,
    });
  }
}
