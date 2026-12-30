// Les e-mails envoyés à UNE personne — le tableau que partagent toutes ses fiches.
//
// Composant SERVEUR : il ne lit rien et ne garde rien. La donnée lui est donnée
// par la fiche (qui, elle, a vérifié le rôle) ; ici on ne fait que la montrer.
// Pas de "use client" : le tableau part avec la page, et aucune adresse ne
// transite par le navigateur autrement que dans le HTML rendu.
//
// Deux absences sont tolérées, et ce n'est pas de la complaisance : les lignes
// d'avant la copie du journal (2026-09-27) n'ont ni objet, ni pièces jointes, ni
// destinataire enregistré, et une fiche doit rester lisible avec elles.

import Link from "next/link";

import { AdminCard } from "@/components/admin/ui";
import type { EmailDeLaFiche } from "@/features/admin-emails/emails-de-la-personne";
import { rattachement } from "@/features/admin-emails/libelle-rattachement";
import { libelleStatutLigne } from "@/features/admin-emails/statut-libelles";
import type { PieceJointeLien } from "@/features/apporteurs-reseau/lien-piece-jointe";

/** Heure de Paris : la console est française, et l'heure du serveur ne l'est pas. */
const dateHeure = (d: Date) =>
  d.toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });

export function EmailsEnvoyesDeLaFiche({
  titre,
  emails,
  base,
  tronque = false,
  adresses,
  libelleGabarit,
  estAutomatique,
  panne = false,
  pieceJointe,
  evenements = [],
}: {
  /** Titre du bloc, sans le compteur : « Historique des e-mails ». */
  titre: string;
  emails: readonly EmailDeLaFiche[];
  /** `/fr/<adminPrefix>` — préfixe des liens vers le journal. */
  base: string;
  /** La limite a mordu : l'écran le dit, et renvoie au journal filtré. */
  tronque?: boolean;
  /** Les adresses lues. Affichées, et proposées en filtre quand on tronque. */
  adresses?: readonly string[];
  /** Repli lisible quand la copie du journal manque (ex. « Lien espace »). */
  libelleGabarit?: (template: string) => string;
  /** Dit si la ligne est partie toute seule (badge « automatique »). */
  estAutomatique?: (jobId: string | null | undefined) => boolean;
  /** La lecture a échoué : on le dit, on ne fait pas croire à une boîte vide. */
  panne?: boolean;
  /**
   * Dit où ouvrir une pièce jointe (« Ouvrir », « (non conservée) », « (accès réservé) »). Absent :
   * la liste de noms seule, comme avant (les autres fiches ne l'utilisent pas).
   */
  pieceJointe?: (nomFichier: string) => PieceJointeLien;
  /**
   * Faits de la fiche qui ne sont PAS un e-mail (ex. « Contrat demandé par le candidat (bouton de l'e-mail) »),
   * rangés dans la chronologie, du plus récent au plus ancien. Ils ne comptent pas dans le nombre d'e-mails.
   */
  evenements?: readonly { readonly date: Date; readonly libelle: string }[];
}): React.ReactElement {
  // « prévu le … » n'a de sens que pour une ligne encore en attente dont
  // l'échéance n'est pas passée ; sinon c'est la date de la ligne qui compte.
  // Horloge lue UNE fois par rendu, comme le bandeau de la fiche candidat : le
  // composant est serveur, il n'y a pas de navigateur à interroger.
  const maintenant = new Date().getTime();
  const quand = (e: EmailDeLaFiche): string => {
    const due = e.dueAt ?? null;
    return e.status === "pending" && due !== null && due.getTime() > maintenant
      ? `prévu le ${dateHeure(due)}`
      : dateHeure(e.date);
  };
  const lienJournal = (adresse: string): string =>
    `${base}/emails-envoyes?fenetre=0&destinataire=${encodeURIComponent(adresse)}`;
  const compteur = `${emails.length}${tronque ? "+" : ""}`;
  // La chronologie : e-mails et événements, le plus récent d'abord (à égalité, l'e-mail passe en premier).
  type Ligne = { e: EmailDeLaFiche } | { ev: { date: Date; libelle: string } };
  const lignes: Ligne[] = [
    ...emails.map((e): Ligne => ({ e })),
    ...evenements.map((ev): Ligne => ({ ev })),
  ].sort((a, b) => {
    const da = "e" in a ? a.e.date : a.ev.date;
    const db = "e" in b ? b.e.date : b.ev.date;
    return db.getTime() - da.getTime();
  });

  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-3)] font-semibold">
        {titre} ({compteur})
      </h2>
      {adresses && adresses.length > 0 ? (
        <p className="mb-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] [overflow-wrap:anywhere] text-[color:var(--color-admin-fg-muted)]">
          E-mails adressés à : {adresses.join(", ")}
        </p>
      ) : null}
      {panne ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Le journal des e-mails est illisible pour l&apos;instant.
        </p>
      ) : emails.length === 0 && evenements.length === 0 ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Aucun e-mail envoyé à cette personne pour l&apos;instant.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[length:var(--text-admin-sm)]">
            <thead>
              <tr className="text-[color:var(--color-admin-fg-muted)]">
                <th className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                  Date et heure
                </th>
                <th className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">Objet</th>
                <th className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                  Destinataire
                </th>
                <th className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                  Pièces jointes
                </th>
                <th className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">Statut</th>
                <th className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">Rattaché à</th>
                <th className="py-[var(--space-admin-2)]">Copie</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((ligne) => {
                if ("ev" in ligne) {
                  return (
                    <tr
                      key={`evenement-${ligne.ev.date.getTime()}-${ligne.ev.libelle}`}
                      className="border-t border-[color:var(--color-admin-border)]"
                      data-evenement-fiche
                    >
                      <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                        {dateHeure(ligne.ev.date)}
                      </td>
                      <td className="py-[var(--space-admin-2)] font-semibold" colSpan={6}>
                        {ligne.ev.libelle}
                      </td>
                    </tr>
                  );
                }
                const e = ligne.e;
                const rat = rattachement(e.entityType ?? null, e.entityId ?? null, base);
                const pieces = (e.piecesJointes ?? []).join(", ");
                const zoho = e.origine === "zoho-manuel";
                return (
                  <tr key={e.id} className="border-t border-[color:var(--color-admin-border)]">
                    <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                      {quand(e)}
                    </td>
                    <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                      {zoho
                        ? e.objet || "(effacé)"
                        : (e.objet ?? libelleGabarit?.(e.template) ?? e.template)}
                      {zoho ? (
                        <span className="ml-[var(--space-admin-2)] rounded border border-[color:var(--color-admin-border)] px-1 text-[color:var(--color-admin-fg-muted)]">
                          envoyé à la main (Zoho)
                        </span>
                      ) : null}
                      {!zoho && estAutomatique?.(e.jobId) ? (
                        <span className="ml-[var(--space-admin-2)] rounded border border-[color:var(--color-admin-border)] px-1 text-[color:var(--color-admin-fg-muted)]">
                          automatique
                        </span>
                      ) : null}
                      {!zoho && e.objet ? (
                        <div className="text-[color:var(--color-admin-fg-muted)]">{e.template}</div>
                      ) : null}
                    </td>
                    <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                      {e.destinataire ?? "—"}
                    </td>
                    <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                      {pieceJointe && (e.piecesJointes ?? []).length > 0 ? (
                        <ul className="flex flex-col gap-[var(--space-admin-1)]">
                          {(e.piecesJointes ?? []).map((nom, i) => {
                            const p = pieceJointe(nom);
                            return (
                              <li key={`${nom}-${i}`}>
                                {nom}{" "}
                                {p.etat === "lien" ? (
                                  <a
                                    href={p.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline"
                                  >
                                    Ouvrir
                                  </a>
                                ) : (
                                  <span className="text-[color:var(--color-admin-fg-muted)]">
                                    {p.etat === "reserve" ? "(accès réservé)" : "(non conservée)"}
                                  </span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        pieces || "—"
                      )}
                    </td>
                    <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                      {libelleStatutLigne({ status: e.status, bounceType: e.bounceType ?? null })}
                      {e.error ? (
                        <div className="text-[color:var(--color-admin-fg-muted)]">
                          {e.error.slice(0, 200)}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-[var(--space-admin-2)] pr-[var(--space-admin-3)]">
                      {zoho ? (
                        "—"
                      ) : rat.lien ? (
                        <Link href={rat.lien} className="underline">
                          {rat.libelle}
                        </Link>
                      ) : (
                        rat.libelle
                      )}
                    </td>
                    <td className="py-[var(--space-admin-2)]">
                      {zoho ? (
                        e.lienZoho ? (
                          <a
                            href={e.lienZoho}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="admin-button-ghost"
                          >
                            Ouvrir dans Zoho
                          </a>
                        ) : (
                          "—"
                        )
                      ) : (
                        <Link href={`${base}/emails-envoyes/${e.id}`} className="underline">
                          Voir la copie exacte
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {tronque && adresses && adresses.length > 0 ? (
        <p className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] [overflow-wrap:anywhere] text-[color:var(--color-admin-fg-muted)]">
          D&apos;autres e-mails existent au-delà de cette liste. Tout l&apos;historique de cette
          adresse est dans le journal :{" "}
          {adresses.map((a, i) => (
            <span key={a}>
              {i > 0 ? " · " : null}
              <Link href={lienJournal(a)} className="underline">
                {a}
              </Link>
            </span>
          ))}
        </p>
      ) : null}
    </AdminCard>
  );
}
