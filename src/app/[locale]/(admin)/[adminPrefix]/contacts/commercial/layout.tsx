/**
 * Admin — Candidats apporteurs · barre de section de la console V10 (lot DS-19).
 *
 * Interrupteur `APPORTEUR_CONSOLE_V10_ENABLED` éteint (défaut) : ce layout ne rend que les pages,
 * rien d'autre. Allumé : fil d'Ariane et barre de la section « Candidats » au-dessus des pages,
 * sous la peau V10. Retour arrière : éteindre l'interrupteur.
 */
import { auth } from "@/auth";
import { NavigationSectionV10 } from "@/components/admin/apporteurs/NavigationSectionV10";
import { sectionsConsoleV10 } from "@/components/admin/apporteurs/v10/sections";
import { PAGES_DU_DESSIN } from "@/components/admin/apporteurs/v10/pages-livrees";
import { PeauConsole } from "@/components/admin/ui/console/PeauConsole";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { challengesNatureActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-nature";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { peutVoirLesAppels } from "@/features/admin-calendly/acces";
import { peutEngager, peutOuvrirRubriqueApporteurs } from "@/server/auth/habilitations";

export default async function CandidatsLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ adminPrefix: string }>;
}): Promise<React.ReactElement> {
  if (!consoleV10Active()) return <>{children}</>;
  const { adminPrefix } = await params;
  const role = ((await auth())?.user as { role?: string | null } | undefined)?.role ?? null;
  // Lot 6-D : la barre et le fil mènent à la rubrique ; un rôle à qui elle est fermée n'en a pas.
  if (!peutOuvrirRubriqueApporteurs(role)) return <>{children}</>;
  const sections = sectionsConsoleV10({
    challengesActifs: challengesConsoleActifs(),
    paliersActifs: challengesPaliersActifs(),
    natureActive: challengesNatureActifs(),
    peutValiderPrime: peutEngager(role, "valider_prime"),
    rubriqueOuverte: peutOuvrirRubriqueApporteurs(role),
    annee: new Date().getFullYear(),
    peutFacturer: peutEngager(role, "facturer"),
    peutContresigner: peutEngager(role, "contresigner"),
    peutVoirAppels: peutVoirLesAppels(role),
    peutVoirCartesQr: role === "super_admin" || role === "admin",
    ...(consoleDessinActif() ? { dessin: PAGES_DU_DESSIN } : {}),
  });
  const corps = (
    <>
      <div className="print:hidden">
        <NavigationSectionV10 adminPrefix={adminPrefix} sections={sections} />
      </div>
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
