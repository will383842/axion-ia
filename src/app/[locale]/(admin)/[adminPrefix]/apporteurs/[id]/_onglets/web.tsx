// Fiche apporteur : onglet « Page web » (sorti tel quel de `page.tsx`).
import { BlocPageEquipe } from "@/components/admin/apporteurs/fiche/BlocPageEquipe";
import {
  lireFichesEquipeALier,
  lirePageEquipeDeLApporteur,
} from "@/features/apporteurs-reseau/page-equipe-console";
import { peutVoirPhotoApporteur } from "@/server/auth/habilitations";
import { type Fiche } from "./communs";
import { WebDessin } from "@/components/admin/apporteurs/v10/fiche/dessin/WebDessin";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";

// ───────────────────────── Onglet « Page web » (IMP-19) ─────────────────────────
export async function OngletWeb({
  fiche,
  adminPrefix,
  voitEmails,
  role,
}: {
  fiche: Fiche;
  adminPrefix: string;
  voitEmails: boolean;
  role: string | undefined;
}) {
  const { dossier: d } = fiche;
  // Page « Équipe » : une panne de lecture ne casse pas la fiche (le bloc dit « aucune page »).
  const pageEquipe = await lirePageEquipeDeLApporteur(d.id).catch(() => null);
  // Fiches à relier : seulement pour les administrateurs, et seulement tant que le dossier n'a pas de fiche.
  const candidats =
    voitEmails && pageEquipe?.etat === "aucune"
      ? await lireFichesEquipeALier().catch(() => [])
      : [];
  if (!pageEquipe) return null;
  const bloc = (
    <BlocPageEquipe
      page={pageEquipe}
      base={`/fr/${adminPrefix}`}
      peutOuvrir={voitEmails}
      peutPhoto={peutVoirPhotoApporteur(role)}
      apporteurId={d.id}
      candidats={candidats}
    />
  );
  // Lot 6-H6 : nouveau dessin, mêmes gestes ; éteint, le bloc seul, inchangé.
  return consoleDessinActif() ? <WebDessin page={pageEquipe} details={bloc} /> : bloc;
}
