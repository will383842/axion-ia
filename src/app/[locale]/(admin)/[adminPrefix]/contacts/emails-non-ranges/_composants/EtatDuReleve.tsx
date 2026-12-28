/** Bandeau : quand la boîte a été lue pour la dernière fois, et ce que la liste ne montre pas. */
import {
  LIBELLES_EXCLUSIONS,
  RAISONS_EXCLUSION,
  type Dossier,
} from "@/features/emails-non-ranges/categories";
import {
  exclusionsTrenteJours,
  releveEnRetard,
  type CompteRendu,
} from "@/features/emails-non-ranges/compte-rendu";
import { formatDateFrShort, formatTimeFr } from "@/lib/format-date-fr";

const ZOHO = "Vérifiez dans Zoho si vous attendez un message.";
const NOMS: Readonly<Record<Dossier, string>> = {
  reception: "la boîte de réception",
  spam: "le dossier spam",
};

export function EtatDuReleve({
  compteRendu,
  dossier,
  maintenant,
  boitesReservees,
}: {
  /** `null` : le compte rendu n'a pas pu être lu. */
  compteRendu: CompteRendu | null;
  /** Le dossier de la boîte que montre l'onglet ouvert. */
  dossier: Dossier;
  maintenant: Date;
  /** Le rôle voit la catégorie réservée : on lui dit ce que le relevé peut ne pas couvrir. */
  boitesReservees: boolean;
}): React.ReactElement {
  const etat = compteRendu?.[dossier] ?? null;
  const nom = NOMS[dossier];
  const alertes: string[] = [];
  if (compteRendu === null) {
    alertes.push(`Le compte rendu du dernier passage n'a pas pu être lu. ${ZOHO}`);
  } else if (etat !== null) {
    if (releveEnRetard(compteRendu, dossier, maintenant)) {
      alertes.push(
        `Le dernier passage date de plus d'une heure : des messages récents peuvent manquer. ${ZOHO}`,
      );
    }
    if (etat.bloque) {
      alertes.push(`La lecture n'avance plus pour ${nom} : des messages peuvent manquer. ${ZOHO}`);
    } else if (!etat.complet || etat.plafond) {
      alertes.push(`Tout n'a pas encore été lu dans ${nom} : la suite vient au prochain passage.`);
    }
    if (etat.illisibles > 0) {
      const s = etat.illisibles > 1;
      alertes.push(
        `${etat.illisibles} message${s ? "s n'ont" : " n'a"} pas pu être lu${s ? "s" : ""} : nouvel essai au prochain passage.`,
      );
    }
  }
  const parRaison = compteRendu ? exclusionsTrenteJours(compteRendu, dossier, maintenant) : {};
  const exclus = RAISONS_EXCLUSION.flatMap((raison) => {
    const nombre = parRaison[raison] ?? 0;
    return nombre > 0 ? [{ raison, nombre }] : [];
  });
  const passe = etat ? new Date(etat.passeLe) : null;

  return (
    <section
      aria-label="Lecture de la boîte"
      className="mb-[var(--space-admin-6)] flex flex-col gap-[var(--space-admin-3)] text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-soft)]"
    >
      {compteRendu !== null && passe === null ? (
        <p>{`Aucun passage pour l'instant : ${nom} n'a pas encore été lu${dossier === "reception" ? "e" : ""}.`}</p>
      ) : null}
      {passe !== null ? (
        <p>{`Dernier passage : ${formatDateFrShort(passe)} à ${formatTimeFr(passe)}.`}</p>
      ) : null}
      {alertes.map((texte) => (
        <p key={texte} className="admin-alert admin-alert-warning">
          {texte}
        </p>
      ))}
      {exclus.length > 0 ? (
        <details>
          <summary className="cursor-pointer py-[var(--space-admin-3)]">
            {`Messages laissés de côté sur les 30 derniers jours : ${exclus.reduce((s, e) => s + e.nombre, 0)}`}
          </summary>
          <ul className="ml-[var(--space-admin-6)] list-disc">
            {exclus.map((e) => (
              <li key={e.raison}>{`${LIBELLES_EXCLUSIONS[e.raison]} : ${e.nombre}`}</li>
            ))}
          </ul>
          <p className="mt-[var(--space-admin-3)]">
            Ils ne sont pas dans la liste. En cas de doute, vérifiez dans Zoho.
          </p>
        </details>
      ) : null}
      {boitesReservees ? (
        <p>
          Seule la boîte principale est lue. Si les adresses dpo@, handicap@ et accessibilite@ ont
          leur propre boîte, leurs messages n&apos;apparaissent pas ici.
        </p>
      ) : null}
    </section>
  );
}
