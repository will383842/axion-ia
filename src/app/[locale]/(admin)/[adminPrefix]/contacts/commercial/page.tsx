// Contacts admin — liste « Candidats apporteurs » : les contacts du réseau
// d'apporteurs d'affaires (dossier, premier contact, capture de l'écran 1, saisie
// manuelle). Depuis le 2026-12-07 : son propre écran (`_liste/`), un seul rang
// d'onglets et une seule colonne d'action.
//
// 🔴 2026-09-19 — LA LISTE CONTENAIT AUSSI DES CHERCHEURS D'EMPLOI. Elle
//    filtrait sur la seule catégorie « recrutement », que le formulaire
//    /contact propose à quiconque cherche un poste. Ces messages arrivaient ici,
//    avec le bouton d'invitation à l'échange apporteur. Le périmètre
//    « apporteurs » (les deux clés du prédicat unique `estApporteur`) s'ajoute
//    désormais à la catégorie ; les autres « recrutement » vont dans Autres.

import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { ListeCandidatsApporteurs } from "./_liste/ListeCandidatsApporteurs";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager } from "@/server/auth/habilitations";
import { peutInterdireReservation, peutVoirLesAppels } from "@/features/admin-calendly/acces";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function ContactsCommercialPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  // Même droit que la rubrique « Apporteurs d'affaires » : la garde passe avant toute lecture.
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  // Envoyer le contrat depuis la liste : même règle que le bandeau de la fiche
  // (`BandeauProchaineEtape`). Les gardes serveur des actions restent la vraie barrière.
  const peutEnvoyerContrat =
    peutEngager(acces.role, "contresigner") && peutVoirLesAppels(acces.role);

  const sp = await searchParams;
  return (
    <ListeCandidatsApporteurs
      adminPrefix={adminPrefix}
      searchParams={sp}
      peutEnvoyerContrat={peutEnvoyerContrat}
      peutEffacer={acces.role === "super_admin"}
      peutInterdire={peutInterdireReservation(acces.role)}
      dessin={consoleDessinActif()}
    />
  );
}
