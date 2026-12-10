/**
 * Console V10, fiche apporteur : l'en-tête (écran C-04).
 *
 * Photo (composant existant), nom, état, ligne d'identité, dernière connexion, « Voir son espace »,
 * UNE seule action pleine selon le statut (les trois cas d'aujourd'hui, calculés par la page et
 * donnés tels quels), puis « Renvoyer le lien de son espace » replié. Aucune barre de section
 * propre à la fiche. Composant serveur ; seuls les composants client existants sont réemployés.
 */
import Link from "next/link";

import { LienVoirEspace } from "@/components/admin/apporteurs/espace/LienVoirEspace";
import { PhotoApporteur } from "@/components/admin/apporteurs/fiche/PhotoApporteur";
import type { SuiviEnvoi } from "@/components/admin/apporteurs/fiche/BlocsFiche";
import { AdminBadge, AdminPageHeader } from "@/components/admin/ui";
import { lireSuiviEnvoiContrat } from "@/features/apporteurs-reseau/suivi-envoi-contrat";
import type { FicheApporteur } from "@/features/apporteurs-reseau/requetes-console";

import { RenvoyerLien } from "./RenvoyerLien";

const SUIVI_VIDE: SuiviEnvoi = { envoiDossier: null, envoiEspace: null, relances: [] };

const jour = (d: Date): string =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

export interface PropsEnTeteFiche {
  fiche: FicheApporteur;
  statut: { libelle: string; ton: "neutral" | "warning" | "success" | "destructive" };
  retire: boolean;
  voitPii: boolean;
  lienPhoto: string | null;
  peutPhoto: boolean;
  role: string | undefined;
  adminPrefix: string;
  /** L'action principale d'aujourd'hui (`null` : aucune pour ce statut). */
  principale: { libelle: string; href: string } | null;
  /** « Dernière connexion … » déjà rendu par la page, `null` sans droit. */
  derniereConnexion: React.ReactNode;
  /** `/fr/<adminPrefix>/emails-envoyes` si le rôle y a droit, sinon `null`. */
  baseEmailsEnvoyes: string | null;
}

export async function EnTeteFiche(p: PropsEnTeteFiche): Promise<React.ReactElement> {
  const d = p.fiche.dossier;
  const nomComplet = `${d.prenom} ${d.nom}`.trim();
  // Même condition que le bloc de l'onglet Contrat, et jamais sans droit sur les données personnelles.
  const peutRenvoyerBase = p.voitPii && !p.retire;
  const peutRenvoyer = peutRenvoyerBase && (d.statut === "signe" || d.statut === "a_verifier");
  const suivi = peutRenvoyer
    ? await lireSuiviEnvoiContrat(d.id).catch(() => SUIVI_VIDE)
    : SUIVI_VIDE;
  return (
    <div className="flex flex-col gap-[var(--space-admin-4)] sm:flex-row sm:items-start">
      {p.voitPii ? (
        <PhotoApporteur
          apporteurId={d.id}
          prenom={d.prenom}
          nom={d.nom}
          lienPhoto={p.lienPhoto}
          peutDeposer={p.peutPhoto}
        />
      ) : null}
      <div className="min-w-0 flex-1">
        <AdminPageHeader
          title={nomComplet || "Apporteur"}
          meta={
            <span className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
              <AdminBadge plein tone={p.statut.ton}>
                {p.statut.libelle}
              </AdminBadge>
              {p.retire ? (
                <AdminBadge plein tone="neutral">
                  Retiré du réseau
                </AdminBadge>
              ) : null}
              {d.denomination ? <span>{d.denomination}</span> : null}
              {d.siren ? <span>SIREN {d.siren}</span> : null}
              {d.signeParSocieteAt ? (
                <span>Contresignée le {jour(d.signeParSocieteAt)}</span>
              ) : null}
              {p.derniereConnexion}
            </span>
          }
          {...(p.principale || p.role
            ? {
                actions: (
                  <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                    <LienVoirEspace role={p.role} adminPrefix={p.adminPrefix} apporteurId={d.id} />
                    {p.principale ? (
                      <Link href={p.principale.href} className="admin-button-cta">
                        {p.principale.libelle}
                      </Link>
                    ) : null}
                  </div>
                ),
              }
            : {})}
        />
        <RenvoyerLien
          apporteurId={d.id}
          statut={d.statut}
          retire={!peutRenvoyerBase}
          suivi={suivi}
          baseEmailsEnvoyes={p.baseEmailsEnvoyes}
        />
      </div>
    </div>
  );
}
