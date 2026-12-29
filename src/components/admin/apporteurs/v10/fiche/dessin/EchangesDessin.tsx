/**
 * Nouveau dessin de la console (lot 6-H6), onglet « Échanges » : la conversation en bulles à gauche,
 * les repères et les rendez-vous à droite, les e-mails envoyés repliés dessous. Mêmes données et
 * mêmes gestes que l'onglet actuel ; rien n'est lu ni calculé en plus (le nombre affiché est celui
 * des lignes déjà lues). Composant serveur.
 */
import { CalendarClock, Mail, MessageCircle } from "lucide-react";

import { AdminBadge } from "@/components/admin/ui";
import { Carte, Repli } from "@/components/admin/ui/console";
import type { MessageRecuApporteur } from "@/features/apporteurs-reseau/messages-recus";

const dateHeureParis = (d: Date) =>
  d.toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });

export interface PropsEchangesDessin {
  /** `null` : le rôle n'a pas le droit de lire les messages. */
  messages: readonly MessageRecuApporteur[] | null;
  panneMessages: boolean;
  apporteurId: string;
  /** Action « Répondu » ; absente pour un rôle qui ne peut pas agir. */
  repondre?: (fd: FormData) => Promise<void>;
  erreur?: string | null | undefined;
  /** Nombre d'e-mails lus, « 200+ » si la lecture s'est arrêtée à sa limite ; `null` : non affiché. */
  nombreEmails: string | null;
  /** Rendez-vous rattachés à venir ; `null` : non lus ou illisibles. */
  rendezVousAVenir: number | null;
  rendezVous: React.ReactNode;
  /** Historique, documents remis et e-mails envoyés : les blocs de l'onglet. */
  envoyes: React.ReactNode;
  /** La lecture d'un de ces blocs a échoué : le repli est ouvert, la panne se voit. */
  envoyesEnPanne: boolean;
}

function Repere({
  icone: Icone,
  nombre,
  mot,
}: {
  icone: typeof Mail;
  nombre: React.ReactNode;
  mot: string;
}) {
  return (
    <Carte comme="div" className="flex items-center gap-4">
      <span
        aria-hidden="true"
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-admin-md)] bg-[color:var(--cd-sable)]"
      >
        <Icone size={24} />
      </span>
      <p className="leading-tight">
        <span className="grand block text-[26px]">{nombre}</span>
        <span className="doux">{mot}</span>
      </p>
    </Carte>
  );
}

function Message({
  m,
  apporteurId,
  repondre,
}: {
  m: MessageRecuApporteur;
  apporteurId: string;
  repondre?: (fd: FormData) => Promise<void>;
}) {
  const Icone = m.source === "demande_aide" ? MessageCircle : Mail;
  const aRepondre = !m.traiteLe && !m.automatique;
  return (
    <li className="max-w-full sm:max-w-[85%]">
      <p className="doux mb-1 flex flex-wrap items-center gap-2">
        <Icone size={16} aria-hidden="true" />
        {dateHeureParis(m.recuLe)}
        <span>
          {m.source === "demande_aide" ? "Demande d'aide (espace apporteur)" : "E-mail reçu"}
          {m.automatique ? " · réponse automatique" : ""}
        </span>
        {m.traiteLe ? (
          <AdminBadge tone="success">Répondu le {dateHeureParis(m.traiteLe)}</AdminBadge>
        ) : aRepondre ? (
          <AdminBadge tone="warning">À répondre</AdminBadge>
        ) : null}
      </p>
      <div
        className={`rounded-[var(--radius-admin-md)] rounded-bl-[4px] p-4 text-[16px] [overflow-wrap:anywhere] ${
          aRepondre ? "bg-[color:var(--cd-ambre-doux)]" : "bg-[color:var(--cd-sable)]"
        }`}
      >
        <p className="font-bold">{m.objet}</p>
        {m.extrait ? <p className="mt-1">{m.extrait}</p> : null}
      </div>
      {aRepondre && repondre ? (
        <form action={repondre} className="mt-2">
          <input type="hidden" name="id" value={m.id} />
          <input type="hidden" name="apporteurId" value={apporteurId} />
          <button type="submit" className="admin-button-secondary">
            Marquer « Répondu »
          </button>
        </form>
      ) : null}
    </li>
  );
}

export function EchangesDessin(p: PropsEchangesDessin): React.ReactElement {
  return (
    <div className="flex flex-col gap-4">
      {p.erreur ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {p.erreur.slice(0, 400)}
        </p>
      ) : null}
      <div className="grid items-start gap-4 xl:grid-cols-[3fr_2fr]">
        {p.messages ? (
          <Carte aria-label="Messages reçus">
            <h2 className="mb-4">
              {p.panneMessages ? "Messages reçus" : `Messages reçus (${p.messages.length})`}
            </h2>
            {p.panneMessages ? (
              <p role="alert" className="admin-alert admin-alert-error">
                Les messages n&apos;ont pas pu être lus. Rechargez la page dans un instant.
              </p>
            ) : p.messages.length === 0 ? (
              <p className="doux">Aucun message reçu de cet apporteur pour l&apos;instant.</p>
            ) : (
              <ol className="grid gap-4">
                {p.messages.map((m) => (
                  <Message
                    key={m.id}
                    m={m}
                    apporteurId={p.apporteurId}
                    {...(p.repondre ? { repondre: p.repondre } : {})}
                  />
                ))}
              </ol>
            )}
          </Carte>
        ) : null}
        <div className="flex flex-col gap-4">
          {p.nombreEmails !== null ? (
            <Repere icone={Mail} nombre={p.nombreEmails} mot="E-mails envoyés" />
          ) : null}
          {p.rendezVousAVenir !== null ? (
            <Repere icone={CalendarClock} nombre={p.rendezVousAVenir} mot="Rendez-vous à venir" />
          ) : null}
          {p.rendezVous}
        </div>
      </div>
      {p.envoyes ? (
        <Repli icone={Mail} titre="E-mails envoyés et documents remis" ouvert={p.envoyesEnPanne}>
          <div className="flex flex-col gap-4">{p.envoyes}</div>
        </Repli>
      ) : null}
    </div>
  );
}
