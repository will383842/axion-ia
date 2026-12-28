/** Bandeau : quand la boîte a été lue pour la dernière fois, et ce que la liste ne montre pas. */
import type { EtatReleve } from "@/features/emails-non-ranges/compte-rendu";
import { formatDateFrShort, formatTimeFr } from "@/lib/format-date-fr";

const ZOHO = "Vérifiez dans Zoho si vous attendez un message.";

export function EtatDuReleve({
  releve,
  spam,
  boitesReservees,
}: {
  releve: EtatReleve;
  /** L'onglet ouvert est « Spam à vérifier ». */
  spam: boolean;
  /** Le rôle voit la catégorie réservée : on lui dit ce que le relevé peut ne pas couvrir. */
  boitesReservees: boolean;
}): React.ReactElement {
  const alertes: string[] = [];
  if (releve.etat === "illisible") {
    alertes.push(`Le compte rendu du dernier passage n'a pas pu être lu. ${ZOHO}`);
  }
  if (releve.etat === "lu") {
    if (releve.enRetard) {
      alertes.push(
        `Le dernier passage date de plus d'une heure : des messages récents peuvent manquer. ${ZOHO}`,
      );
    }
    if (releve.curseurBloque) {
      alertes.push(`La lecture de la boîte n'avance plus : des messages peuvent manquer. ${ZOHO}`);
    }
    if (spam && releve.spamIncomplet) {
      alertes.push("Le dossier spam est trop long : il n'a pas été lu en entier.");
    }
  }

  return (
    <section
      aria-label="Lecture de la boîte"
      className="mb-[var(--space-admin-6)] flex flex-col gap-[var(--space-admin-3)] text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-soft)]"
    >
      {releve.etat === "aucun" ? (
        <p>Aucun passage pour l&apos;instant : la boîte n&apos;a pas encore été lue.</p>
      ) : null}
      {releve.etat === "lu" ? (
        <p>
          {`Dernier passage : ${formatDateFrShort(releve.termineLe)} à ${formatTimeFr(releve.termineLe)}.`}
        </p>
      ) : null}
      {alertes.map((texte) => (
        <p key={texte} className="admin-alert admin-alert-warning">
          {texte}
        </p>
      ))}
      {releve.etat === "lu" && spam && releve.spamNonGarde > 0 ? (
        <p>
          {`Sur les 30 derniers jours, ${releve.spamNonGarde} autre${releve.spamNonGarde > 1 ? "s" : ""} message${releve.spamNonGarde > 1 ? "s" : ""} du spam ne ${releve.spamNonGarde > 1 ? "sont" : "est"} pas dans cette liste.`}
        </p>
      ) : null}
      {releve.etat === "lu" && releve.totalExclus > 0 ? (
        <details>
          <summary className="cursor-pointer py-[var(--space-admin-3)]">
            {`Messages laissés de côté sur les 30 derniers jours : ${releve.totalExclus}`}
          </summary>
          <ul className="ml-[var(--space-admin-6)] list-disc">
            {releve.exclus.map((e) => (
              <li key={e.libelle}>{`${e.libelle} : ${e.nombre}`}</li>
            ))}
          </ul>
          <p className="mt-[var(--space-admin-3)]">
            Ils ne sont pas dans la liste. En cas de doute, vérifiez dans Zoho.
          </p>
        </details>
      ) : null}
      {boitesReservees ? (
        <p>
          Seule la boîte principale est lue. Si les adresses dpo@ et handicap@ ont leur propre
          boîte, leurs messages n&apos;apparaissent pas ici.
        </p>
      ) : null}
    </section>
  );
}
