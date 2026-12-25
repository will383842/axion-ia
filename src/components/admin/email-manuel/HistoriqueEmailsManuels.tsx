// Historique des e-mails écrits à la main depuis la console, sur la fiche client. Composant serveur :
// aucune adresse n'est lue ni affichée (nom du destinataire, objet, statut et date seulement).
//
// Lecture par fiche OU par contact de la fiche : une fusion de fiches déplace les contacts, pas les
// e-mails déjà écrits.

import { LIBELLE_STATUT_EMAIL, type EtatBrouillon } from "@/lib/email-manuel/composeur";
import { CONSIGNE_VERIFIER_ZEPTOMAIL, estIssueInconnue } from "@/lib/email/reponse-manuelle-etat";
import { prisma } from "@/lib/prisma";

import { ReessayerEmail } from "./ReessayerEmail";

const dateParis = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

/** Un nom ou un motif pourrait citer une adresse : elle ne s'affiche jamais ici. */
const sansAdresse = (texte: string): string =>
  texte.replace(/[^\s<>()"';,]+@[^\s<>()"';,]+/g, "(adresse masquée)");

async function lire(clientId: string) {
  return prisma.emailManuel.findMany({
    where: { OR: [{ clientId }, { contact: { clientId } }], statut: { not: "brouillon" } },
    orderBy: { creeLe: "desc" },
    take: 50,
    select: {
      id: true,
      objet: true,
      statut: true,
      destinataireNom: true,
      ecritParId: true,
      ecritParNom: true,
      creeLe: true,
      envoyeLe: true,
      motif: true,
    },
  });
}

export async function HistoriqueEmailsManuels({
  clientId,
  acteurId,
}: {
  clientId: string;
  /** Seul l'auteur peut relancer son e-mail (le serveur le vérifie aussi). */
  acteurId: string | null;
}) {
  const lignes = await lire(clientId);
  return (
    <section aria-labelledby="historique-emails-manuels" className="admin-carte">
      <h2 id="historique-emails-manuels" className="admin-carte-titre">
        E-mails écrits depuis la console
      </h2>
      {lignes.length === 0 ? (
        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          Aucun e-mail écrit depuis la console pour cette fiche.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lignes.map((l) => {
            const objet = l.objet === "" ? "(objet effacé)" : l.objet;
            const incertain = l.statut !== "envoye" && estIssueInconnue(l.motif);
            return (
              <li key={l.id} className="text-[length:var(--text-admin-sm)]">
                <span className="font-medium">{objet}</span> · à{" "}
                {l.destinataireNom ? sansAdresse(l.destinataireNom) : "—"} ·{" "}
                {LIBELLE_STATUT_EMAIL[l.statut as EtatBrouillon] ?? l.statut} ·{" "}
                {dateParis.format(l.envoyeLe ?? l.creeLe)} · par {sansAdresse(l.ecritParNom)}
                {incertain ? (
                  <p className="text-[color:var(--color-admin-warning)]">
                    On ne sait pas si cet e-mail est parti. {CONSIGNE_VERIFIER_ZEPTOMAIL}
                  </p>
                ) : l.statut === "echec" || l.statut === "retenu" ? (
                  <span className="text-[color:var(--color-admin-fg-muted)]">
                    {" "}
                    ({sansAdresse(l.motif ?? "motif inconnu")})
                  </span>
                ) : null}
                {/* Monté pour toute ligne de l'auteur : la réponse reste lisible quand le statut change. */}
                {l.ecritParId === acteurId ? (
                  <ReessayerEmail
                    emailManuelId={l.id}
                    objet={objet}
                    possible={l.statut === "echec" && !incertain}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
