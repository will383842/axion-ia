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
import type { Metadata } from "next";

import { auth } from "@/auth";
import { SousNavApporteurs } from "@/components/admin/apporteurs/SousNavApporteurs";
import { NavigationSectionV10 } from "@/components/admin/apporteurs/NavigationSectionV10";
import { sectionsConsoleV10 } from "@/components/admin/apporteurs/v10/sections";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { PAGES_DU_DESSIN } from "@/components/admin/apporteurs/v10/pages-livrees";
import { PeauConsole } from "@/components/admin/ui/console/PeauConsole";
import { pilotageConsoleActif } from "@/features/apporteurs-reseau/console/pilotage/interrupteur";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { retoursActifs } from "@/features/apporteurs-reseau/interrupteur-retours";
import { challengesNatureActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-nature";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { peutVoirLesAppels } from "@/features/admin-calendly/acces";
import { peutVoirLesEchanges } from "@/features/dossier-client/roles-echanges";
import {
  peutEngager,
  peutOuvrirRubriqueApporteurs,
  peutVoirEspaceApporteur,
} from "@/server/auth/habilitations";

/** Titre d'onglet des pages qui n'en posent pas un plus précis (fiche, challenges). */
export const metadata: Metadata = { title: "Apporteurs d'affaires | Axion-IA.com Admin" };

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
      paliersActifs: challengesPaliersActifs(),
      natureActive: challengesNatureActifs(),
      peutValiderPrime: peutEngager(role, "valider_prime"),
      pilotageActif: pilotageConsoleActif(),
      annee: new Date().getFullYear(),
      peutFacturer: peutEngager(role, "facturer"),
      peutContresigner: peutEngager(role, "contresigner"),
      rubriqueOuverte: peutOuvrirRubriqueApporteurs(role),
      ...(consoleDessinActif()
        ? { dessin: PAGES_DU_DESSIN, peutVoirPagesWeb: peutVoirLesEchanges(role) }
        : {}),
    }).map((section) =>
      section.cle !== "apporteurs"
        ? section
        : // Les deux écrans de la console V10 : montrés seulement à qui la page les servira.
          {
            ...section,
            autres: [
              ...section.autres,
              ...(peutVoirEspaceApporteur(role)
                ? [
                    {
                      cle: "chez-les-apporteurs",
                      libelle: "Chez les apporteurs",
                      chemin: "/apporteurs/chez-les-apporteurs",
                    },
                  ]
                : []),
              ...(retoursActifs() && peutOuvrirRubriqueApporteurs(role)
                ? [{ cle: "retours", libelle: "Retours", chemin: "/apporteurs/retours" }]
                : []),
              ...(peutVoirLesAppels(role) && peutOuvrirRubriqueApporteurs(role)
                ? [{ cle: "interdits", libelle: "Interdits", chemin: "/apporteurs/interdits" }]
                : []),
            ],
          },
    );
    const corps = (
      <>
        <NavigationSectionV10 adminPrefix={adminPrefix} sections={sections} />
        {children}
      </>
    );
    const peau = "admin-ton-dossier admin-ton-apporteurs admin-ton-apporteurs-v10";
    return consoleDessinActif() ? (
      <PeauConsole className={peau}>{corps}</PeauConsole>
    ) : (
      <div className={peau}>{corps}</div>
    );
  }
  return (
    <div className="admin-ton-dossier admin-ton-apporteurs">
      <SousNavApporteurs base={`/fr/${adminPrefix}/apporteurs`} />
      {children}
    </div>
  );
}
