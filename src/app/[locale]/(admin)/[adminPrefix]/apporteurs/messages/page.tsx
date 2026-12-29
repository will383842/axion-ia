// Console › Apporteurs › « Messages » (nouveau dessin seulement, lot 6-H12). Les messages déjà
// enregistrés sur les fiches, réunis ; le seul geste est « Répondu », celui de la fiche. Rien ne
// s'envoie d'ici.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { Clock, Inbox, Mail, MessageCircle, Scale } from "lucide-react";

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import { AdminBadge, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminFilterTabs } from "@/components/admin/ui/AdminFilterTabs";
import { Anciennete } from "@/components/admin/ui/console/Anciennete";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Carte } from "@/components/admin/ui/console/Carte";
import { EtatErreur, EtatVide } from "@/components/admin/ui/console/Etats";
import { Ligne, ListeLignes } from "@/components/admin/ui/console/Listes";
import { marquerMessageReponduAction } from "@/features/apporteurs-reseau/actions-messages";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import {
  JOURS_REPONSE_CONTESTATION,
  lireMessagesDeLaPage,
  type MessageDeLaPage,
} from "@/features/apporteurs-reseau/messages-recus";
import { erreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { gardePage } from "@/server/auth/garde-page";
import { peutAgirSurLesApporteurs, peutOuvrirDossierApporteur } from "@/server/auth/habilitations";

export const metadata: Metadata = { title: "Messages | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

const quand = (d: Date) =>
  d.toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });

export default async function MessagesPage({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  // Après la garde : un rôle refusé l'est, réglage allumé ou non.
  if (!consoleDessinActif()) notFound();
  // Contenu personnel : même frontière que le bloc « Messages reçus » de la fiche.
  if (!peutOuvrirDossierApporteur(acces.role))
    return (
      <AccesRefuse
        motif="Les messages des apporteurs sont réservés aux rôles autorisés."
        retourHref={`/fr/${adminPrefix}`}
      />
    );
  const repondus = (await searchParams).vue === "repondus";
  const base = `/fr/${adminPrefix}/apporteurs`;
  const lu = await lireMessagesDeLaPage(repondus).catch((err: unknown) => {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-messages-page" },
    });
    return null;
  });
  const peutAgir = peutAgirSurLesApporteurs(acces.role);
  const maintenant = new Date().getTime();
  const total = lu ? (repondus ? lu.repondus : lu.aRepondre) : 0;

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)] px-4">
      <AdminPageHeader title="Messages" />
      {!lu ? (
        <EtatErreur mot="Les messages n’ont pas pu être lus. Rechargez dans un instant." />
      ) : (
        <>
          <nav aria-label="Filtrer les messages">
            <AdminFilterTabs
              current={repondus ? "repondus" : "a_repondre"}
              options={[
                {
                  value: "a_repondre",
                  label: "Réponse non notée",
                  href: `${base}/messages`,
                  count: lu.aRepondre,
                  ...(lu.aRepondre > 0 ? { tone: "warning" as const } : {}),
                },
                {
                  value: "repondus",
                  label: "Répondus",
                  href: `${base}/messages?vue=repondus`,
                  count: lu.repondus,
                },
              ]}
            />
          </nav>
          {lu.lignes.length === 0 ? (
            <EtatVide
              icone={Inbox}
              mot={repondus ? "Aucun message marqué répondu" : "Tout a sa réponse"}
            />
          ) : repondus ? (
            <ListeLignes nom="Messages marqués répondus">
              {lu.lignes.map((m) => (
                <Ligne
                  key={m.id}
                  debut={<Avatar nom={m.nom ?? "Fiche effacée"} />}
                  titre={m.nom ?? "Fiche effacée"}
                  sous={
                    <>
                      {m.objet}
                      {m.traiteLe ? (
                        <span className="block">Noté le {quand(m.traiteLe)}</span>
                      ) : null}
                    </>
                  }
                  bout={
                    <AdminBadge tone="success" plein className="shrink-0">
                      Répondu
                    </AdminBadge>
                  }
                  {...(m.nom === null ? {} : { href: `${base}/${m.apporteurId}?onglet=echanges` })}
                />
              ))}
            </ListeLignes>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {lu.lignes.map((m) => (
                <Message
                  key={m.id}
                  m={m}
                  nom={m.nom ?? "Fiche effacée"}
                  fiche={m.nom === null ? null : `${base}/${m.apporteurId}`}
                  jours={Math.max(0, Math.floor((maintenant - m.recuLe.getTime()) / 86_400_000))}
                  peutAgir={peutAgir}
                />
              ))}
            </ul>
          )}
          {total > lu.lignes.length ? (
            <p className="text-[color:var(--cd-doux)]">
              {lu.lignes.length} messages montrés sur {total}. Les autres sont sur les fiches.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

function Message({
  m,
  nom,
  fiche,
  jours,
  peutAgir,
}: {
  m: MessageDeLaPage;
  nom: string;
  fiche: string | null;
  jours: number;
  peutAgir: boolean;
}) {
  const restants = JOURS_REPONSE_CONTESTATION - jours;
  const Icone = m.contestation ? Scale : m.source === "email" ? Mail : MessageCircle;
  return (
    <Carte comme="li" lisere={m.contestation ? "brique" : "ambre"} className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <Avatar nom={nom} taille={48} />
        <h2 className="min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]">
          {nom}
          <span className="block text-[16px] font-semibold text-[color:var(--cd-doux)]">
            {m.objet}
          </span>
        </h2>
        <span
          aria-hidden="true"
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-admin-md)] ${
            m.contestation
              ? "bg-[color:var(--cd-brique-doux)] text-[color:var(--cd-brique-fonce)]"
              : "bg-[color:var(--cd-ambre-doux)]"
          }`}
        >
          <Icone size={22} />
        </span>
      </div>
      {m.extrait ? (
        <p className="rounded-[var(--radius-admin-md)] rounded-bl-[4px] bg-[color:var(--cd-sable)] p-4 text-[16px] leading-snug [overflow-wrap:anywhere]">
          {m.extrait}
        </p>
      ) : null}
      <p className="text-[15px] text-[color:var(--cd-doux)]">
        {m.source === "demande_aide" ? "Espace apporteur" : "E-mail reçu"} · {quand(m.recuLe)} ·
        Réponse non notée
      </p>
      {m.contestation ? (
        <div>
          <p className="mb-2 flex flex-wrap items-center gap-x-2 text-[16px] font-bold text-[color:var(--cd-brique-fonce)]">
            <Clock size={18} aria-hidden="true" />
            Réponse motivée due
            <span className="ml-auto">
              {restants >= 0
                ? `${restants} j restant${restants > 1 ? "s" : ""}`
                : `${-restants} j de retard`}
            </span>
          </p>
          <div
            aria-hidden="true"
            className="h-3 overflow-hidden rounded-full bg-[color:var(--cd-trait)]"
          >
            <div
              className="h-full rounded-full bg-[color:var(--cd-brique)]"
              style={{ width: `${Math.min(100, (jours / JOURS_REPONSE_CONTESTATION) * 100)}%` }}
            />
          </div>
        </div>
      ) : (
        <Anciennete jours={jours} />
      )}
      <div className="mt-auto grid gap-2 sm:grid-cols-2">
        {peutAgir && fiche ? (
          <form action={marquerMessageReponduAction} className="grid">
            <input type="hidden" name="id" value={m.id} />
            <input type="hidden" name="apporteurId" value={m.apporteurId} />
            <BoutonEnvoi className={m.contestation ? "admin-button" : "admin-button-secondary"}>
              Marquer « Répondu »
            </BoutonEnvoi>
          </form>
        ) : null}
        {fiche ? (
          <Link
            href={`${fiche}?onglet=echanges`}
            className="admin-button-ghost"
            aria-label={`Ouvrir la fiche de ${nom}`}
          >
            Ouvrir la fiche
          </Link>
        ) : null}
      </div>
    </Carte>
  );
}
