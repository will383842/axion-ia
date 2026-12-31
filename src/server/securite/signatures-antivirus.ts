/**
 * Signale des signatures d'antivirus de plus de 48 heures : au plus un message par jour. Un âge
 * illisible ne signale rien ici ; la page « Sécurité » le dit inconnu. Ne lève jamais.
 */
import { signaturesTropVieilles, versionAntivirus } from "@/server/careers/clamav";

import { actives, envoyer } from "./alertes";
import { poserUneFois, raccourcir } from "./compteurs";

const CLE = "securite:fichiers:signatures";

export async function surveillerSignatures(): Promise<void> {
  try {
    if (!actives()) return;
    const le = (await versionAntivirus())?.signaturesLe;
    if (!le || !signaturesTropVieilles(le)) return;
    if (!(await poserUneFois(CLE, 24 * 3600))) return;
    const depuis = le.toISOString().slice(0, 10);
    if (!(await envoyer("Antivirus : signatures de plus de 48 heures", null, { depuis }, "warn"))) {
      raccourcir(CLE, 300);
    }
  } catch {
    // Le message n'arrête jamais la tâche.
  }
}
