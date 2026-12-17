// Interrupteurs du réseau d'apporteurs (IMP-42). Tous éteints par défaut ; rien ne s'allume tout seul.
// `equipe.*` : bascule réservée au super administrateur, tracée au journal. `APPORTEUR_*` : lecture seule (Coolify).
import Link from "next/link";

import { BasculeInterrupteurEquipe } from "@/components/admin/apporteurs/BasculeInterrupteurEquipe";
import { AdminBadge, AdminCard, AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { dateFr } from "@/features/apporteurs-reseau/autofacture-donnees";
import { lireInterrupteursConsole } from "@/features/apporteurs-reseau/console/interrupteurs-lecture";
import { MESSAGE_RISQUE } from "@/features/apporteurs-reseau/console/interrupteurs-registre";
import { basculerInterrupteurEquipeAction } from "@/server/actions/apporteurs/interrupteurs";
import { gardePage } from "@/server/auth/garde-page";
import { MOTIF_REFUS, peutEngager } from "@/server/auth/habilitations";

export const dynamic = "force-dynamic";

export default async function InterrupteursApporteursPage({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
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
        title="Interrupteurs du réseau"
        description="Chaque fonction du réseau d'apporteurs d'Axion-IA.com est éteinte tant qu'on ne l'allume pas. Éteint : le comportement d'avant."
      />

      {!peutPiloter ? (
        <p role="note">
          <strong>Lecture seule.</strong> {MOTIF_REFUS.piloter_interrupteurs_apporteurs}
        </p>
      ) : null}

      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] font-semibold">Interrupteurs modifiables ici</h2>
        <p className="mb-[var(--space-admin-3)]">
          Chaque changement demande une confirmation et s&apos;inscrit au journal d&apos;activité
          (qui, quand, ancien et nouvel état).
        </p>
        <ul className="flex flex-col gap-[var(--space-admin-4)]">
          {vue.equipe.map((i) => (
            <li key={i.cle} className="flex flex-col gap-1" data-cle={i.cle}>
              <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
                <strong>{i.libelle}</strong>
                <AdminBadge tone={i.actif ? "success" : "neutral"} dot>
                  {i.actif ? "Allumé" : "Éteint"}
                </AdminBadge>
                {i.risque ? (
                  <AdminBadge tone="warning">
                    {i.risque === "argent" ? "Touche à l'argent" : "Fait partir des envois"}
                  </AdminBadge>
                ) : null}
                {i.actif && i.depuis ? <span>depuis le {dateFr(i.depuis)}</span> : null}
              </div>
              <span>Ce que ça change : {i.effet}.</span>
              {i.risque ? <span>{MESSAGE_RISQUE[i.risque]}</span> : null}
              <code>{i.cle}</code>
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

      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] font-semibold">
          Variables de l&apos;espace apporteur (lecture seule)
        </h2>
        <p className="mb-[var(--space-admin-3)]">
          Ces variables se changent dans Coolify, pas depuis cet écran. Absente = éteinte.
        </p>
        <ul className="flex flex-col gap-[var(--space-admin-3)]">
          {vue.variables.map((v) => (
            <li key={v.nom} className="flex flex-col gap-1" data-nom={v.nom}>
              <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
                <strong>{v.libelle}</strong>
                <AdminBadge tone={v.actif ? "success" : "neutral"} dot>
                  {v.actif ? "Allumé" : "Éteint"}
                </AdminBadge>
                {v.risque ? (
                  <AdminBadge tone="warning">
                    {v.risque === "argent" ? "Touche à l'argent" : "Fait partir des envois"}
                  </AdminBadge>
                ) : null}
              </div>
              <span>Ce que ça change : {v.effet}</span>
              <code>{v.nom}</code>
            </li>
          ))}
        </ul>
      </AdminCard>
    </AdminPageShell>
  );
}
