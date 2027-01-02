// Historique des connexions : chaque page de l'espace d'un apporteur ouverte avec un lien est
// notée (plan 2026-12-04, lot 9). Pour l'apporteur, ce layout pose sous
// `children`, sur toute page dont l'ouverture est notée, la ligne `InformationCrm` : le journal ne dit
// pas quelle page a été vue, et l'envoi au CRM tient une ouverture pour la preuve que l'information a
// été montrée (ADR 0051 § m). Seul JS : la question avant déconnexion, `GardeDeconnexion` ;
// sous `voir-en-tant-que`, il ajoute le bandeau de l'emprunt (seul JS : `GardeConsultation`).
//
// ⛔ Garde-fous (verrouillés par `layout-journal.spec.tsx`) :
//  · l'écriture part dans `after()` : la page n'attend jamais le journal ;
//  · rien n'est écrit pour l'identifiant d'exemple, ni pour un identifiant inconnu ;
//  · une erreur du journal ne casse JAMAIS l'accès (try/catch, `noterConnexion` ne lève pas) ;
//  · seul le lien de l'apporteur est noté. « Voir en tant que » (segment `voir-en-tant-que`,
//    session d'emprunt d'un administrateur) n'écrit RIEN dans ce journal : ce layout rend alors
//    le bandeau de l'emprunt au-dessus de la page, et les traces vont au journal d'audit.
// `lireDossierParLien` est mémoïsée par requête : layout et page partagent la même lecture.

import { after } from "next/server";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { motifEchecLien } from "@/features/apporteurs-reseau/journal-connexions";
import {
  lireEntetesDeLaRequete,
  noterAvecEntetes,
} from "@/features/apporteurs-reseau/journal-connexions-requete";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { GardeDeconnexion } from "./_communs/GardeDeconnexion";
import { InformationCrm } from "./_communs/InformationCrm";

export default async function JournalConnexionsLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string; jeton: string }>;
}): Promise<React.JSX.Element> {
  let informer = false;
  try {
    const { id, jeton } = await params;
    if (jeton === JETON_EMPRUNT) return await avecBandeauEmprunt(id, children);
    if (id.toLowerCase() !== ID_DOSSIER_EXEMPLE) {
      const d = await lireDossierParLien(id, jeton);
      const entetes = await lireEntetesDeLaRequete(); // AVANT after() : headers() n'y est plus lisible
      const ouvert = !!d && (d.restreint === true || etatDeLaPage(d.statut) !== "neutre");
      informer = ouvert;
      after(async () => {
        try {
          if (d) {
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
  return (
    <>
      <GardeDeconnexion />
      {children}
      {informer ? <InformationCrm /> : null}
    </>
  );
}

/**
 * L'espace emprunté : le bandeau en haut, seulement si la session d'emprunt est valide (sinon la
 * page elle-même rend le 404 neutre). Vérification chargée paresseusement : rien pour un apporteur.
 */
async function avecBandeauEmprunt(
  id: string,
  children: React.ReactNode,
): Promise<React.JSX.Element> {
  // Imports PARESSEUX (vérification ET bandeau) : le bandeau tire les commandes, donc la session
  // admin (`@/auth`) ; le lien d'un apporteur ne charge rien de tout cela.
  const { empruntDeLaRequete, identiteEmprunt } =
    await import("@/features/apporteurs-reseau/emprunt/verification");
  const { BandeauEmprunt } = await import("./_emprunt/BandeauEmprunt");
  const s = await empruntDeLaRequete(id);
  const qui = s ? await identiteEmprunt(s.apporteurId) : null;
  if (!s || !qui) return <>{children}</>;
  return (
    <>
      <BandeauEmprunt
        apporteurId={s.apporteurId}
        prenom={qui.prenom}
        nom={qui.nom}
        mode={s.mode}
        essai={qui.essai}
        expireA={s.expireA}
      />
      {children}
    </>
  );
}
