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
import { headers } from "next/headers";

import { SousNavApporteurs } from "@/components/admin/apporteurs/SousNavApporteurs";
import { BarreSection } from "@/components/admin/apporteurs/v10/BarreSection";
import { FilApporteurs } from "@/components/admin/apporteurs/v10/FilApporteurs";
import {
  cheminRelatif,
  resoudre,
  sectionsConsoleV10,
} from "@/components/admin/apporteurs/v10/sections";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";

export default async function ApporteursLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ adminPrefix: string }>;
}): Promise<React.ReactElement> {
  const { adminPrefix } = await params;
  // Console V10 (interrupteur éteint par défaut) : barre de section et fil d'Ariane serveur.
  if (consoleV10Active()) {
    const base = `/fr/${adminPrefix}`;
    const chemin = (await headers()).get("x-pathname") ?? "";
    const resolution = resoudre(
      sectionsConsoleV10({
        challengesActifs: challengesConsoleActifs(),
        annee: new Date().getFullYear(),
      }),
      cheminRelatif(chemin, adminPrefix),
    );
    return (
      <div className="admin-ton-dossier admin-ton-apporteurs admin-ton-apporteurs-v10">
        <FilApporteurs base={base} resolution={resolution} />
        <BarreSection base={base} resolution={resolution} />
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
