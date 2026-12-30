/**
 * Admin — Contacts · Fiche d'une candidature · Pose la « peau dossier » (même ambiance que la fiche client).
 *
 * Ce layout porte le contrôle de forme de l'identifiant (`LayoutIdentifiant`) et la classe `admin-ton-dossier`, définie dans
 * `src/app/admin.css` (socle D0) : bordures lisibles, textes plus grands, cibles de 44 px,
 * anneau de focus bleu pour tout le sous-arbre. Composant serveur, aucune requête.
 *
 * Retour arrière : supprimer ce fichier.
 */
import LayoutIdentifiant from "@/components/commun/LayoutIdentifiant";

export default function Layout({
  children,
  params,
}: {
  children: React.ReactNode;
  params?: Promise<Record<string, string>>;
}) {
  const cadre = <div className="admin-ton-dossier">{children}</div>;
  // Next fournit toujours `params` ; sans lui, il n'y a aucun identifiant à contrôler.
  return params ? <LayoutIdentifiant params={params}>{cadre}</LayoutIdentifiant> : cadre;
}
