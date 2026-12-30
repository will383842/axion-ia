import { AdminCard } from "@/components/admin/ui";
import {
  LIMITE_COMPLEMENTS,
  type ComplementNonTransmis,
  type ComplementsATraiter,
} from "@/features/apporteurs-reseau/completer/complements";
import { LIBELLE_TYPE_COMPLEMENT } from "@/features/apporteurs-reseau/completer/regles";
import { heureConsole } from "@/features/apporteurs-reseau/statut-rendez-vous";
import { envoiCompleterActif } from "@/features/apporteurs-reseau/interrupteur-completer";

import { DecisionComplement } from "./DecisionComplement";

const MOTIF_NON_TRANSMIS: Record<ComplementNonTransmis["motif"], string> = {
  etablissement: "SIRET de l'établissement présenté invalide : rien n'est envoyé",
  entreprise_inconnue:
    "le CRM n'a pas trouvé de fiche (entreprise ou établissement absent, ou fiche sans SIRET)",
  fiche_a_la_corbeille: "la fiche du CRM est à la corbeille",
  fige: "refusé par le CRM, valeur non acceptée ou contrat terminé : plus aucun envoi",
};

/** Compléments proposés par les apporteurs. Rendue pour les administrateurs seulement. */
export function SectionComplements({
  aTraiter,
  nonTransmis,
}: {
  aTraiter: ComplementsATraiter;
  nonTransmis: ComplementNonTransmis[];
}) {
  const { lignes: complements, illisibles } = aTraiter;
  const discret = "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]";
  return (
    <AdminCard as="section">
      <div className="flex flex-col gap-[var(--space-admin-3)]">
        <h2 className="text-[length:var(--text-admin-lg)] font-semibold">Compléments proposés</h2>
        <p className={discret}>
          Vérifiez qu&apos;il s&apos;agit de l&apos;entreprise et qu&apos;aucun nom de personne
          n&apos;apparaît (pour un téléphone : le standard, pas une ligne personnelle).{" "}
          {envoiCompleterActif()
            ? "Un complément validé part ensuite au CRM, si la synchronisation du réseau est allumée."
            : "La validation n'envoie encore rien au CRM."}
        </p>
        {complements.length + illisibles.length >= LIMITE_COMPLEMENTS ? (
          <p role="status" className="text-[length:var(--text-admin-sm)]">
            Liste limitée aux {LIMITE_COMPLEMENTS} plus anciens.
          </p>
        ) : null}
        {illisibles.length > 0 ? (
          <div className="flex flex-col gap-[var(--space-admin-2)]">
            <p role="status" className="text-[length:var(--text-admin-sm)]">
              {illisibles.length} illisible{illisibles.length > 1 ? "s" : ""} : à refuser.
            </p>
            {illisibles.map((id) => (
              <DecisionComplement key={id} id={id} refusSeul />
            ))}
          </div>
        ) : null}
        {complements.length === 0 && illisibles.length === 0 ? (
          <p className="text-[color:var(--color-admin-fg-muted)]">Aucun complément à examiner.</p>
        ) : (
          <ul className="flex flex-col gap-[var(--space-admin-3)]">
            {complements.map((c) => (
              <li
                key={c.id}
                className="flex flex-col gap-[var(--space-admin-2)] border-t border-[color:var(--color-admin-border)] pt-[var(--space-admin-3)] first:border-t-0 first:pt-0"
              >
                <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                  <strong>{c.entreprise}</strong>
                  <span className={discret}>
                    {c.siren} · proposé le {heureConsole(c.proposeLe)}
                    {c.apporteur ? ` par ${c.apporteur}` : ""}
                  </span>
                </div>
                <p className="text-[length:var(--text-admin-sm)] break-words">
                  {LIBELLE_TYPE_COMPLEMENT[c.type]} : {c.valeur}
                </p>
                {c.type === "telephone" && /^(?:\+33 ?|0)[67]/.test(c.valeur) ? (
                  <p className="text-[length:var(--text-admin-sm)]">
                    Numéro de portable : vérifiez que c&apos;est celui de l&apos;entreprise.
                  </p>
                ) : null}
                <DecisionComplement id={c.id} />
              </li>
            ))}
          </ul>
        )}
        {nonTransmis.length > 0 ? (
          <div className="flex flex-col gap-[var(--space-admin-2)] border-t border-[color:var(--color-admin-border)] pt-[var(--space-admin-3)]">
            <h3 className="font-semibold">
              Validés, non rangés dans le CRM ({nonTransmis.length})
            </h3>
            <p className={discret}>
              La valeur reste ici. Si elle est utile, reportez-la à la main dans le CRM.
            </p>
            <ul className="flex flex-col gap-[var(--space-admin-2)]">
              {nonTransmis.map((c) => (
                <li key={c.id} className="text-[length:var(--text-admin-sm)] break-words">
                  <strong>{c.entreprise}</strong> ({c.siren}) · {LIBELLE_TYPE_COMPLEMENT[c.type]} :{" "}
                  {c.valeur ?? "illisible"} · {MOTIF_NON_TRANSMIS[c.motif]}
                  {c.abandon ? " (trois essais, plus aucun envoi)" : ""}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </AdminCard>
  );
}
