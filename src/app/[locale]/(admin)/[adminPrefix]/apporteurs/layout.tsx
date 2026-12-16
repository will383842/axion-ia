/**
 * Admin — Apporteurs d'affaires · Socle commun (refonte console, lot 0).
 *
 * Trois choses, posées une seule fois pour TOUTES les pages du dossier :
 *   1. la « peau dossier » (`admin-ton-dossier`, celle de qualiopi/clients : bordures
 *      lisibles, contrôles de 44 px) ;
 *   2. la surcouche `admin-ton-apporteurs`, qui remet en terracotta ce que la peau
 *      dossier peint en bleu (anneau de focus, cartes de chiffres, ton `info`) ;
 *   3. la sous-navigation commune, qui rend atteignables les pages que le menu
 *      latéral ne porte pas.
 *
 * Aucune page n'est modifiée. Retour arrière : supprimer ce fichier.
 *
 * Un layout ne se re-rend pas à la navigation entre ses pages : il ne peut donc pas
 * connaître la page active. C'est la petite île client `SousNavApporteurs`
 * (`useSelectedLayoutSegments`) qui la lit.
 */
import { SousNavApporteurs } from "@/components/admin/apporteurs/SousNavApporteurs";

export default async function ApporteursLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ adminPrefix: string }>;
}): Promise<React.ReactElement> {
  const { adminPrefix } = await params;
  return (
    <div className="admin-ton-dossier admin-ton-apporteurs">
      <SousNavApporteurs base={`/fr/${adminPrefix}/apporteurs`} />
      {children}
    </div>
  );
}
