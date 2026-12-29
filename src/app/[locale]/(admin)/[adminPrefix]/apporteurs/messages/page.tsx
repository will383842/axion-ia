// Console › Apporteurs › « Messages » (nouveau dessin seulement, lot 6-H12). Les messages déjà
// enregistrés sur les fiches, réunis ; le seul geste est « Répondu », celui de la fiche. Rien ne
// s'envoie d'ici.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { Clock, Inbox, Mail, MessageCircle, Scale } from "lucide-react";

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import { AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminFilterTabs } from "@/components/admin/ui/AdminFilterTabs";
import { Anciennete } from "@/components/admin/ui/console/Anciennete";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Carte } from "@/components/admin/ui/console/Carte";
import { EtatErreur, EtatVide } from "@/components/admin/ui/console/Etats";
import { marquerMessageReponduAction } from "@/features/apporteurs-reseau/actions-messages";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import {
  lireMessagesDeLaPage,
  type MessageDeLaPage,
} from "@/features/apporteurs-reseau/messages-recus";
import { erreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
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

async function lire(repondus: boolean) {
  const vue = await lireMessagesDeLaPage(repondus);
  const fiches = vue.lignes.length
    ? await prisma.apporteurReseau.findMany({
        where: { id: { in: [...new Set(vue.lignes.map((l) => l.apporteurId))] } },
        select: { id: true, prenom: true, nom: true },
      })
    : [];
  const noms = new Map(
    fiches.map((f) => [
      f.id,
      `${decryptPii(f.prenom) ?? ""} ${decryptPii(f.nom) ?? ""}`.trim() || "(sans nom)",
    ]),
  );
  return { ...vue, noms };
}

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
  const lu = await lire(repondus).catch((err: unknown) => {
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
          <AdminFilterTabs
            label="Filtrer les messages"
            current={repondus ? "repondus" : "a_repondre"}
            options={[
              {
                value: "a_repondre",
                label: "Réponse non notée",
                href: `${base}/messages`,
                count: lu.aRepondre,
              },
              {
                value: "repondus",
                label: "Répondus",
                href: `${base}/messages?vue=repondus`,
                count: lu.repondus,
              },
            ]}
          />
          {lu.lignes.length === 0 ? (
            <EtatVide
              icone={Inbox}
              mot={repondus ? "Aucun message marqué répondu" : "Tout a sa réponse"}
            />
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {lu.lignes.map((m) => (
                <Message
                  key={m.id}
                  m={m}
                  nom={lu.noms.get(m.apporteurId) ?? "Fiche effacée"}
                  fiche={lu.noms.has(m.apporteurId) ? `${base}/${m.apporteurId}` : null}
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
  const Icone = m.contestation ? Scale : m.source === "email" ? Mail : MessageCircle;
  return (
    <Carte
      comme="li"
      {...(m.traiteLe ? {} : { lisere: m.contestation ? "brique" : "ambre" })}
      className="flex flex-col gap-4"
    >
      <div className="flex items-start gap-3">
        <Avatar nom={nom} taille={48} />
        <h2 className="min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]">
          {nom}
          <span className="block text-[16px] font-semibold text-[color:var(--cd-doux)]">
            {m.objet}
          </span>
        </h2>
        <Icone size={22} aria-hidden="true" className="shrink-0" />
      </div>
      {m.extrait ? (
        <p className="rounded-[var(--radius-admin-md)] rounded-bl-[4px] bg-[color:var(--cd-sable)] p-4 text-[16px] leading-snug [overflow-wrap:anywhere]">
          {m.extrait}
        </p>
      ) : null}
      <p className="text-[15px] text-[color:var(--cd-doux)]">
        {m.source === "demande_aide" ? "Espace apporteur" : "E-mail reçu"} · {quand(m.recuLe)}
      </p>
      {m.traiteLe ? (
        <p className="font-semibold">Répondu, noté le {quand(m.traiteLe)}</p>
      ) : (
        <>
          <p className="font-semibold">Réponse non notée</p>
          {m.contestation ? (
            <p className="flex items-center gap-2 font-bold text-[color:var(--cd-brique-fonce)]">
              <Clock size={18} aria-hidden="true" />
              Contestation : réponse motivée due sous 30 jours. Reçue il y a {jours} j.
            </p>
          ) : (
            <Anciennete jours={jours} />
          )}
        </>
      )}
      <div className="mt-auto flex flex-wrap gap-2">
        {fiche ? (
          <Link
            href={`${fiche}?onglet=echanges`}
            className="admin-button-secondary"
            aria-label={`Ouvrir la fiche de ${nom}`}
          >
            Ouvrir la fiche
          </Link>
        ) : null}
        {!m.traiteLe && peutAgir && fiche ? (
          <form action={marquerMessageReponduAction}>
            <input type="hidden" name="id" value={m.id} />
            <input type="hidden" name="apporteurId" value={m.apporteurId} />
            <BoutonEnvoi className="admin-button">Marquer « Répondu »</BoutonEnvoi>
          </form>
        ) : null}
      </div>
    </Carte>
  );
}
