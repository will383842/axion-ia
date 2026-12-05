// Historique des connexions : chaque page de l'espace d'un apporteur ouverte avec un lien est
// notée (plan 2026-12-04, lot 9). Ce layout ne rend QUE `children` : aucun HTML, 0 Ko de JS.
//
// ⛔ Garde-fous (verrouillés par `layout-journal.spec.tsx`) :
//  · l'écriture part dans `after()` : la page n'attend jamais le journal ;
//  · rien n'est écrit pour l'identifiant d'exemple, ni pour un identifiant inconnu ;
//  · une erreur du journal ne casse JAMAIS l'accès (try/catch, `noterConnexion` ne lève pas) ;
//  · seul le lien de l'apporteur passe ici. La vue console (« Voir son espace ») est une autre
//    route, sans jeton : elle n'écrit RIEN dans ce journal (garde dans le spec).
// `lireDossierParLien` est mémoïsée par requête : layout et page partagent la même lecture.

import { after } from "next/server";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { motifEchecLien } from "@/features/apporteurs-reseau/journal-connexions";
import {
  lireEntetesDeLaRequete,
  noterAvecEntetes,
} from "@/features/apporteurs-reseau/journal-connexions-requete";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

export default async function JournalConnexionsLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string; jeton: string }>;
}): Promise<React.JSX.Element> {
  try {
    const { id, jeton } = await params;
    if (id.toLowerCase() !== ID_DOSSIER_EXEMPLE) {
      const d = await lireDossierParLien(id, jeton);
      const entetes = await lireEntetesDeLaRequete(); // AVANT after() : headers() n'y est plus lisible
      after(async () => {
        try {
          if (d) {
            const ouvert = d.restreint === true || etatDeLaPage(d.statut) !== "neutre";
            await noterAvecEntetes(
              d.id,
              ouvert ? "ouverture" : "echec_espace_ferme",
              d.versionLien,
              entetes,
            );
            return;
          }
          const motif = await motifEchecLien(id, jeton);
          if (motif) await noterAvecEntetes(id, motif.evenement, motif.versionLien, entetes);
        } catch {
          /* jamais bloquant */
        }
      });
    }
  } catch {
    /* le journal ne doit jamais empêcher l'espace de s'afficher */
  }
  return <>{children}</>;
}
