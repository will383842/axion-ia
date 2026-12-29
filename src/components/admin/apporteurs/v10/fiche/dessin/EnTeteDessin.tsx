/**
 * Nouveau dessin de la console (lot 6-H5), en-tête de la fiche : avatar ou photo, nom, état, ligne
 * d'identité, puis les contacts et les gestes. Mêmes droits qu'avant : téléphone et e-mail pour qui
 * voit les données personnelles, « Son espace » par `peutVoirEspaceApporteur`, l'action principale
 * seulement si elle aboutit (un rôle sans le droit d'agir ne la voit pas). Composant serveur.
 */
import Link from "next/link";
import { Mail, Phone } from "lucide-react";

import { PhotoApporteur } from "@/components/admin/apporteurs/fiche/PhotoApporteur";
import type { SuiviEnvoi } from "@/components/admin/apporteurs/fiche/BlocsFiche";
import { AdminBadge, AdminButton } from "@/components/admin/ui";
import { Avatar, BoutonIcone } from "@/components/admin/ui/console";
import { lireSuiviEnvoiContrat } from "@/features/apporteurs-reseau/suivi-envoi-contrat";

import type { PropsEnTeteFicheApporteur } from "../EnTeteFicheApporteur";
import { RenvoyerLien } from "../RenvoyerLien";

const SUIVI_VIDE: SuiviEnvoi = { envoiDossier: null, envoiEspace: null, relances: [] };

const jour = (d: Date): string =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

export async function EnTeteDessin(p: PropsEnTeteFicheApporteur): Promise<React.ReactElement> {
  const d = p.fiche.dossier;
  const nomComplet = `${d.prenom} ${d.nom}`.trim() || "Apporteur";
  const peutRenvoyerBase = p.voitPii && !p.retire;
  const peutRenvoyer = peutRenvoyerBase && (d.statut === "signe" || d.statut === "a_verifier");
  const suivi =
    peutRenvoyer && p.onglet !== "contrat"
      ? await lireSuiviEnvoiContrat(d.id).catch(() => SUIVI_VIDE)
      : SUIVI_VIDE;
  // « Voir les commissions » ne fait que lire ; les deux autres mènent à un geste d'administration.
  const principale = p.principale && (p.peutAgir || d.statut === "signe") ? p.principale : null;
  return (
    <header>
      <div className="flex flex-wrap items-center gap-4">
        {p.voitPii ? (
          <PhotoApporteur
            apporteurId={d.id}
            prenom={d.prenom}
            nom={d.nom}
            lienPhoto={p.lienPhoto}
            peutDeposer={p.peutPhoto}
          />
        ) : (
          <Avatar nom={nomComplet} taille={72} />
        )}
        <div className="min-w-0 flex-1 basis-[240px]">
          <h1 className="text-[length:var(--text-admin-xl)] leading-tight font-bold tracking-tight [overflow-wrap:anywhere]">
            {nomComplet}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[16px] text-[color:var(--cd-doux)]">
            {d.denomination ? <span>{d.denomination}</span> : null}
            <AdminBadge plein tone={p.statut.ton}>
              {p.statut.libelle}
            </AdminBadge>
            {p.retire ? (
              <AdminBadge plein tone="neutral">
                Retiré du réseau
              </AdminBadge>
            ) : null}
            {d.siren ? <span>SIREN {d.siren}</span> : null}
            {d.signeParSocieteAt ? <span>Contresignée le {jour(d.signeParSocieteAt)}</span> : null}
            {p.derniereConnexion}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {p.voitPii && d.telephone ? (
            <BoutonIcone
              icone={Phone}
              nom={`Appeler : ${d.telephone}`}
              href={`tel:${d.telephone.replace(/\s/g, "")}`}
            />
          ) : null}
          {p.voitPii && d.email ? (
            <BoutonIcone icone={Mail} nom={`Écrire à ${d.email}`} href={`mailto:${d.email}`} />
          ) : null}
          {p.voitEspace ? (
            <AdminButton
              variant="secondary"
              href={`/fr/${p.adminPrefix}/apporteurs/${d.id}/espace`}
            >
              Voir son espace
            </AdminButton>
          ) : null}
          {principale ? (
            <Link href={principale.href} className="admin-button-cta">
              {principale.libelle}
            </Link>
          ) : null}
        </div>
      </div>
      {p.onglet === "contrat" ? null : (
        <RenvoyerLien
          apporteurId={d.id}
          statut={d.statut}
          retire={!peutRenvoyerBase}
          peutAgir={p.peutAgir}
          suivi={suivi}
          baseEmailsEnvoyes={p.baseEmailsEnvoyes}
        />
      )}
    </header>
  );
}
