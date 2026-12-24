/**
 * Admin — Qualiopi · E-mails à valider · Pose la « peau dossier » (même ambiance que la fiche client).
 *
 * La classe `admin-ton-dossier`, définie dans `src/app/admin.css` (socle D0), redéfinit les
 * variables de la console (bordures lisibles, textes plus grands, cibles de 44 px, anneau de focus
 * bleu) pour TOUT le sous-arbre, y compris la carte de message de la page.
 *
 * Il donne aussi aux composants de la page le droit du rôle sur les PDF réservés (factures,
 * conventions). Affichage seulement : la garde de la page et celles des actions restent ailleurs.
 *
 * Composant serveur.
 */
import { auth } from "@/auth";
import { DroitsPiecesEmails } from "@/components/admin/qualiopi/droits-pieces-emails";
import { peutOuvrirPiecePdf } from "@/server/qualiopi/documents/acces-piece";

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}): Promise<React.ReactElement> {
  const session = await auth();
  const role = (session?.user as { role?: string | null } | undefined)?.role;
  return (
    <div className="admin-ton-dossier">
      <DroitsPiecesEmails peutOuvrirPdf={peutOuvrirPiecePdf(role)}>{children}</DroitsPiecesEmails>
    </div>
  );
}
