/**
 * Admin — Candidats apporteurs · barre de section de la console V10 (lot DS-19).
 *
 * Interrupteur `APPORTEUR_CONSOLE_V10_ENABLED` éteint (défaut) : ce layout ne rend que les pages,
 * rien d'autre. Allumé : fil d'Ariane et barre de la section « Candidats » au-dessus des pages,
 * sous la peau V10. Retour arrière : éteindre l'interrupteur.
 */
import { headers } from "next/headers";

import { BarreSection } from "@/components/admin/apporteurs/v10/BarreSection";
import { FilApporteurs } from "@/components/admin/apporteurs/v10/FilApporteurs";
import {
  cheminRelatif,
  resoudre,
  sectionsConsoleV10,
} from "@/components/admin/apporteurs/v10/sections";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";

export default async function CandidatsLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ adminPrefix: string }>;
}): Promise<React.ReactElement> {
  if (!consoleV10Active()) return <>{children}</>;
  const { adminPrefix } = await params;
  const chemin = (await headers()).get("x-pathname") ?? "";
  const resolution = resoudre(
    sectionsConsoleV10({
      challengesActifs: challengesConsoleActifs(),
      annee: new Date().getFullYear(),
    }),
    cheminRelatif(chemin, adminPrefix),
  );
  const base = `/fr/${adminPrefix}`;
  return (
    <div className="admin-ton-dossier admin-ton-apporteurs admin-ton-apporteurs-v10">
      <FilApporteurs base={base} resolution={resolution} />
      <BarreSection base={base} resolution={resolution} />
      {children}
    </div>
  );
}
