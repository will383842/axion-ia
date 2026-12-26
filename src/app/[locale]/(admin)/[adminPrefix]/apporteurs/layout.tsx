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
import { auth } from "@/auth";
import { SousNavApporteurs } from "@/components/admin/apporteurs/SousNavApporteurs";
import { NavigationSectionV10 } from "@/components/admin/apporteurs/NavigationSectionV10";
import { sectionsConsoleV10 } from "@/components/admin/apporteurs/v10/sections";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { pilotageConsoleActif } from "@/features/apporteurs-reseau/console/pilotage/interrupteur";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { peutEngager } from "@/server/auth/habilitations";

export default async function ApporteursLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ adminPrefix: string }>;
}): Promise<React.ReactElement> {
  const { adminPrefix } = await params;
  // Console V10 (interrupteur éteint par défaut) : sections calculées ici (droits compris), page active lue côté client.
  if (consoleV10Active()) {
    const role = ((await auth())?.user as { role?: string | null } | undefined)?.role ?? null;
    const sections = sectionsConsoleV10({
      challengesActifs: challengesConsoleActifs(),
      pilotageActif: pilotageConsoleActif(),
      annee: new Date().getFullYear(),
      peutFacturer: peutEngager(role, "facturer"),
    });
    return (
      <div className="admin-ton-dossier admin-ton-apporteurs admin-ton-apporteurs-v10">
        <NavigationSectionV10 adminPrefix={adminPrefix} sections={sections} />
        {children}
      </div>
    );
  }
  return (
    <div className="admin-ton-dossier admin-ton-apporteurs">
      <SousNavApporteurs base={`/fr/${adminPrefix}/apporteurs`} />
      {children}
    </div>
  );
}
