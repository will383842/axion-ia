// Suivi des corrections à 7 et 28 jours (V4-2) — onglet Équipe, section « À valider ».
// Composant serveur, formulaires natifs. Une valeur inconnue s'écrit « indisponible », jamais 0.
import { AdminCard } from "@/components/admin/ui";
import { prisma } from "@/lib/prisma";
import { marquerValideeGsc } from "@/server/actions/content-gen/pilotage-suivi-corrections";
import {
  lireSuiviCorrections,
  type ResultatSuivi,
} from "@/server/seo-pilotage/suivi-corrections/lecture";
import { ConfirmerAction } from "./ConfirmerAction";

const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? "s" : ""}`;

export function CorrectionsASuivre({
  donnees,
  peutDecider,
}: {
  readonly donnees: ResultatSuivi;
  /** Administrateur seulement : un éditeur voit le bloc sans le bouton. */
  readonly peutDecider: boolean;
}) {
  if (donnees.etat === "indisponible") {
    return (
      <AdminCard>
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          Le suivi des corrections : <strong>indisponible</strong> pour l&apos;instant. Ce
          n&apos;est pas un « aucune correction ».
        </p>
      </AdminCard>
    );
  }
  const { compteurs: c } = donnees;
  return (
    <div className="space-y-4">
      <p className="admin-meta-block">
        {donnees.majLe === null
          ? "Le suivi n'a pas encore tourné : aucune correction suivie pour l'instant."
          : `Mis à jour le ${jourFr(donnees.majLe.slice(0, 10))}${donnees.perime ? " — périmé (plus de 14 jours)" : ""}.`}{" "}
        Suivies : <strong>{c.suivies}</strong> · corrigées : <strong>{c.corrigees}</strong> · à
        revoir : <strong>{c.aRevoir}</strong> · validées dans Google : <strong>{c.validees}</strong>
        .
      </p>
      <section aria-labelledby="corr-valider" className="space-y-2">
        <h3 id="corr-valider" className="text-sm font-semibold">
          Valider la correction dans la Search Console
        </h3>
        {donnees.aValider.length === 0 ? (
          <p className="text-sm">Aucune correction à valider pour l&apos;instant.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {donnees.aValider.map((g) => (
              <li key={g.motif ?? "_"} className="flex flex-wrap items-start gap-2">
                <span>
                  {g.libelle} : {pluriel(g.adresses, "adresse")} corrigée
                  {g.adresses > 1 ? "s" : ""} depuis le {jourFr(g.depuis)}. À faire : Search Console
                  › Pages › ce motif › Valider la correction.
                </span>
                {peutDecider ? (
                  <ConfirmerAction
                    libelle="C'est fait"
                    question="Confirmer que la correction a été validée dans la Search Console ?"
                    confirmer="Oui, c'est fait"
                    action={marquerValideeGsc}
                    champs={{ motif: g.motif ?? "" }}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="corr-revoir" className="space-y-2">
        <h3 id="corr-revoir" className="text-sm font-semibold">
          Corrections sans effet
        </h3>
        {donnees.aRevoir.length === 0 ? (
          <p className="text-sm">Aucune correction sans effet.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {donnees.aRevoir.map((g) => (
              <li key={g.motif ?? "_"}>
                <strong>À revoir</strong> — {g.libelle} : {pluriel(g.adresses, "adresse")}, motif
                encore présent à 28 jours (depuis le {jourFr(g.depuis)}).
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Version qui lit elle-même (composant serveur) : insérée telle quelle dans la section « À valider ». */
export async function CorrectionsASuivreEnLigne({
  peutDecider,
}: {
  readonly peutDecider: boolean;
}) {
  const donnees = await lireSuiviCorrections(prisma, new Date());
  return <CorrectionsASuivre donnees={donnees} peutDecider={peutDecider} />;
}
