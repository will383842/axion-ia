// Fiche apporteur : onglet « Documents » (sorti tel quel de `page.tsx`).
import { DocumentsRemis } from "@/components/admin/apporteurs/fiche/DocumentsRemis";
import { lireDocumentsRemisDeLApporteur } from "@/features/apporteurs-reseau/documents-annexes-console";
import { RelevesMensuels } from "@/components/admin/apporteurs/fiche/RelevesMensuels";
import { lireRelevesDeLApporteur } from "@/features/apporteurs-reseau/releve-mensuel/statistiques";
import { peutEngager } from "@/server/auth/habilitations";
import { ReserveAdmin, type Fiche } from "./communs";

// ───────────────────────── Onglet « Documents » (IMP-19) ─────────────────────────
// Relevés mensuels et documents remis : les deux blocs existants, réunis. Mêmes droits qu'avant.
export async function OngletDocuments({
  fiche,
  adminPrefix,
  voitPii,
  voitEmails,
  role,
  peutAgir,
}: {
  fiche: Fiche;
  adminPrefix: string;
  voitPii: boolean;
  voitEmails: boolean;
  role: string | undefined;
  peutAgir: boolean;
}) {
  const { dossier: d } = fiche;
  const [releves, documentsRemis] = await Promise.all([
    // Relevés mensuels (lecture seule) : mêmes rôles que le dossier (montants par apporteur).
    voitPii ? lireRelevesDeLApporteur(d.id) : Promise.resolve([]),
    // « Documents remis » : même public que l'historique des e-mails (administrateurs).
    voitEmails ? lireDocumentsRemisDeLApporteur(d.id) : Promise.resolve(null),
  ]);
  if (!voitPii && !voitEmails) return <ReserveAdmin quoi="Documents" />;
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      {voitPii ? (
        <RelevesMensuels
          base={`/fr/${adminPrefix}`}
          releves={releves}
          peutVoirPdf={peutEngager(role, "facturer")}
          peutRectifier={peutEngager(role, "facturer")}
        />
      ) : null}
      {documentsRemis ? (
        <DocumentsRemis
          documents={documentsRemis.documents}
          panne={documentsRemis.panne}
          peutOuvrir={peutAgir}
          baseDocuments={`/fr/${adminPrefix}/apporteurs/documents`}
        />
      ) : null}
    </div>
  );
}
