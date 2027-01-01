// Interrupteurs du réseau d'apporteurs (IMP-42). Tous éteints par défaut ; rien ne s'allume tout seul.
// `equipe.*` : bascule réservée au super administrateur, tracée au journal. `APPORTEUR(S)_*` : lecture seule (Coolify).
import type { Metadata } from "next";
import Link from "next/link";

import { BasculeInterrupteurEquipe } from "@/components/admin/apporteurs/BasculeInterrupteurEquipe";
import { AdminBadge, AdminCard, AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { dateFr } from "@/features/apporteurs-reseau/autofacture-donnees";
import { RYTHME_VIREMENT_GROUPE_PAR_DEFAUT } from "@/features/apporteurs-reseau/console/reglages-lecture";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";
import { lireInterrupteursConsole } from "@/features/apporteurs-reseau/console/interrupteurs-lecture";
import {
  CLE_LISTE_FORCAGE,
  LIBELLE_CONTENEUR,
  MENTION_NON_BRANCHE,
  MESSAGE_RISQUE,
} from "@/features/apporteurs-reseau/console/interrupteurs-registre";
import { basculerInterrupteurEquipeAction } from "@/server/actions/apporteurs/interrupteurs";
import { gardePage } from "@/server/auth/garde-page";
import { MOTIF_REFUS, peutEngager } from "@/server/auth/habilitations";

import { PanneauOuverturePages } from "./_v2/PanneauOuverturePages";

/** Console V10 allumée, cet écran est « Réglages » : même titre d'onglet que la page qui y renvoie. */
export function generateMetadata(): Metadata {
  return {
    title: consoleV10Active()
      ? "Réglages des apporteurs | Axion-IA.com Admin"
      : "Interrupteurs du réseau | Axion-IA.com Admin",
  };
}

export const dynamic = "force-dynamic";

/** Le nom technique (clé ou variable) reste disponible, replié. */
function DetailTechnique({ nom }: { nom: string }) {
  return (
    <details className="text-[length:var(--text-admin-sm)]">
      <summary className="cursor-pointer">Détail technique</summary>
      <code>{nom}</code>
    </details>
  );
}

export default async function InterrupteursApporteursPage({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const peutPiloter = peutEngager(acces.role, "piloter_interrupteurs_apporteurs");
  const vue = await lireInterrupteursConsole();

  return (
    <AdminPageShell width="wide">
      <Link
        href={`/fr/${adminPrefix}/apporteurs`}
        className="text-[length:var(--text-admin-sm)] underline"
      >
        ← Apporteurs
      </Link>
      <AdminPageHeader
        title={consoleV10Active() ? "Réglages" : "Interrupteurs du réseau"}
        description="Chaque fonction du réseau d'apporteurs d'Axion-IA.com est éteinte tant qu'on ne l'allume pas. Éteint : le comportement d'avant."
      />

      {!peutPiloter ? (
        <p role="note">
          <strong>Lecture seule.</strong> {MOTIF_REFUS.piloter_interrupteurs_apporteurs}
        </p>
      ) : null}

      <PanneauOuverturePages peutModifier={peutPiloter} />

      {vue.groupes.map((g) => (
        <AdminCard as="section" key={g.id}>
          <h2 className="mb-[var(--space-admin-3)] font-semibold" data-theme={g.id}>
            {g.titre}
          </h2>
          <ul className="flex flex-col gap-[var(--space-admin-4)]">
            {g.lignes.map((i) => (
              <li key={i.cle} className="flex flex-col gap-1" data-cle={i.cle}>
                <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
                  <strong>{i.libelle}</strong>
                  <AdminBadge tone={i.actif ? "success" : "neutral"} dot>
                    {i.actif ? "Allumé" : "Éteint"}
                  </AdminBadge>
                  {i.nonBranche ? (
                    <AdminBadge tone="warning">{MENTION_NON_BRANCHE}</AdminBadge>
                  ) : null}
                  {i.risque ? (
                    <AdminBadge tone="warning">
                      {i.risque === "argent" ? "Touche à l'argent" : "Fait partir des envois"}
                    </AdminBadge>
                  ) : null}
                  {i.actif && i.depuis ? <span>depuis le {dateFr(i.depuis)}</span> : null}
                </div>
                <span>
                  {i.actif ? "Allumé" : "Éteint"} : {i.actif ? i.effet : i.effetEteint}.
                </span>
                {i.nonBranche ? (
                  <span>Rien ne le lit encore : l&apos;allumer ne change rien.</span>
                ) : null}
                {i.risque ? <span>{MESSAGE_RISQUE[i.risque]}</span> : null}
                <DetailTechnique nom={i.cle} />
                <BasculeInterrupteurEquipe
                  cle={i.cle}
                  libelle={i.libelle}
                  actif={i.actif}
                  risque={i.risque}
                  desactive={!peutPiloter}
                  action={basculerInterrupteurEquipeAction}
                />
              </li>
            ))}
          </ul>
        </AdminCard>
      ))}

      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] font-semibold">Sous-réglages (lecture seule)</h2>
        <p className="mb-[var(--space-admin-3)]">
          Posés par la commande du pilote. Ils ne comptent que si l&apos;interrupteur parent est
          allumé.
        </p>
        <ul className="flex flex-col gap-[var(--space-admin-3)]">
          {vue.sousReglages.map((r) => (
            <li key={r.cle} className="flex flex-col gap-1" data-reglage={r.cle}>
              <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
                <strong>{r.libelle}</strong>
                <AdminBadge tone={r.actif ? "success" : "neutral"} dot>
                  {r.actif ? "Allumé" : "Éteint"}
                </AdminBadge>
                {!r.parentActif ? <AdminBadge tone="neutral">Parent éteint</AdminBadge> : null}
              </div>
              <span>Parent : {r.parentLibelle}.</span>
              <DetailTechnique nom={r.cle} />
            </li>
          ))}
          <li className="flex flex-col gap-1" data-reglage={CLE_LISTE_FORCAGE}>
            <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
              <strong>Comptes autorisés à forcer une mise en ligne</strong>
              <AdminBadge tone={vue.nbAutorisesForcage > 0 ? "warning" : "neutral"}>
                {vue.nbAutorisesForcage === 0
                  ? "Personne"
                  : `${vue.nbAutorisesForcage} compte${vue.nbAutorisesForcage > 1 ? "s" : ""}`}
              </AdminBadge>
            </div>
            <DetailTechnique nom={CLE_LISTE_FORCAGE} />
          </li>
        </ul>
      </AdminCard>

      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] font-semibold">
          Variables de l&apos;espace apporteur (lecture seule)
        </h2>
        <p className="mb-[var(--space-admin-3)]">
          Ces variables se changent dans Coolify, pas depuis cet écran. Absente = éteinte.
        </p>
        <p role="note" className="mb-[var(--space-admin-3)]">
          <strong>Cet écran lit seulement le conteneur du site.</strong> Le worker est un autre
          conteneur, avec ses propres variables : leur état n&apos;est pas visible ici.
        </p>
        <ul className="flex flex-col gap-[var(--space-admin-3)]">
          {vue.variables.map((v) => (
            <li key={v.nom} className="flex flex-col gap-1" data-nom={v.nom}>
              <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
                <strong>{v.libelle}</strong>
                <AdminBadge tone={v.actif ? "success" : "neutral"} dot>
                  {v.actif ? "Allumé" : "Éteint"}
                </AdminBadge>
                {v.nonBranche ? (
                  <AdminBadge tone="warning">{MENTION_NON_BRANCHE}</AdminBadge>
                ) : null}
                {v.risque ? (
                  <AdminBadge tone="warning">
                    {v.risque === "argent" ? "Touche à l'argent" : "Fait partir des envois"}
                  </AdminBadge>
                ) : null}
              </div>
              <span>Ce que ça change : {v.effet}</span>
              {v.conteneur ? <span>{LIBELLE_CONTENEUR[v.conteneur]}</span> : null}
              <DetailTechnique nom={v.nom} />
            </li>
          ))}
          <li className="flex flex-col gap-1" data-nom="APPORTEUR_ESPACE_V10_PILOTES">
            <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
              <strong>Apporteurs pilotes du nouvel espace (V10)</strong>
              <AdminBadge tone={vue.nbPilotesV10 > 0 ? "warning" : "neutral"}>
                {vue.nbPilotesV10 === 0
                  ? "Aucun"
                  : `${vue.nbPilotesV10} pilote${vue.nbPilotesV10 > 1 ? "s" : ""}`}
              </AdminBadge>
            </div>
            <span>
              Ce que ça change : ces apporteurs voient le nouvel espace même interrupteur éteint.
              Les identifiants ne sont pas affichés.
            </span>
            <DetailTechnique nom="APPORTEUR_ESPACE_V10_PILOTES" />
          </li>
        </ul>
      </AdminCard>

      {vue.autresReglages?.length ? (
        <AdminCard as="section">
          <h2 className="mb-[var(--space-admin-3)] font-semibold">
            Autres réglages (lecture seule)
          </h2>
          <p className="mb-[var(--space-admin-3)]">
            Conteneur du site seulement. Aucune valeur n&apos;est affichée.
          </p>
          <ul className="flex flex-col gap-[var(--space-admin-3)]">
            {vue.autresReglages.map((r) => (
              <li key={r.nom} className="flex flex-col gap-1" data-autre={r.nom}>
                <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
                  <strong>{r.libelle}</strong>
                  <AdminBadge tone={r.pose ? "success" : "neutral"}>
                    {r.pose ? "Posé" : "Absent"}
                  </AdminBadge>
                  {r.risque ? <AdminBadge tone="warning">Fait partir des envois</AdminBadge> : null}
                </div>
                {r.conteneur ? <span>{LIBELLE_CONTENEUR[r.conteneur]}</span> : null}
                <DetailTechnique nom={r.nom} />
              </li>
            ))}
          </ul>
        </AdminCard>
      ) : null}

      {consoleV10Active() ? (
        <AdminCard as="section">
          <h2 className="mb-[var(--space-admin-3)] font-semibold">Virement groupé</h2>
          <p>Rythme : {RYTHME_VIREMENT_GROUPE_PAR_DEFAUT} (valeur par défaut).</p>
        </AdminCard>
      ) : null}
    </AdminPageShell>
  );
}
