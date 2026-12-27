/**
 * Espace ressources — page principale (2026-06-13).
 * Documents accessibles à la personne connectée (commercial ou formateur),
 * filtrés par son périmètre, avec téléchargement à la demande.
 */

import { auth } from "@/auth";
import { pageNouvelle } from "@/lib/refonte/choix";
import { requireRecipient } from "@/server/ressources/guard";
import { listDocumentsForRecipientEmail } from "@/server/ressources/queries";
import { DocumentDownloadList } from "@/components/espace-ressources/DocumentDownloadList";

/** Même condition que `/mes-ressources` ; une panne de lecture masque l'entrée, elle ne casse pas la page. */
async function sessionConsole(): Promise<boolean> {
  try {
    return Boolean((await auth())?.user);
  } catch {
    return false;
  }
}

export default async function RessourcesPage(): Promise<React.ReactElement> {
  const session = await requireRecipient();
  const documents = await listDocumentsForRecipientEmail(session.email);

  // Refonte 2027 : habillage de la maquette « mes documents » (éteint = page actuelle, inchangée).
  if (await pageNouvelle("espace-ressources", "fr")) {
    const { MesDocuments2027 } = await import("./_v2027/MesDocuments");
    return (
      <MesDocuments2027
        documents={documents}
        personne={session.nom ?? session.email}
        avecMesRessources={await sessionConsole()}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-mocha font-serif text-2xl font-semibold">Mes documents</h1>
        <p className="text-fg-muted text-sm">
          Supports, programmes et livrables des prestations de votre périmètre. Cliquez pour
          télécharger la dernière version.
        </p>
      </div>
      <DocumentDownloadList documents={documents} />
    </div>
  );
}
