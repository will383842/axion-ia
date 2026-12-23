// Ouverture automatique des vagues de cas concrets : état et bouton (plan, PR 3 étape 7).

import { AdminBadge, AdminCard } from "@/components/admin/ui";
import { motifLisible, nomLisible } from "@/server/cas-concrets/messages";
import { formatDateFrShort } from "@/lib/format-date-fr";

import { BoutonsOuverture } from "./BoutonsOuverture";
import type { EtatOuverture } from "./etat-ouverture";

const MODES = {
  arret: { libelle: "Arrêtées", ton: "neutral" },
  essai: { libelle: "Essai : rien ne s'ouvre", ton: "warning" },
  marche: { libelle: "En marche", ton: "success" },
} as const;

const jour = (j: string) => formatDateFrShort(new Date(`${j}T12:00:00Z`));
const instant = (i: string) =>
  new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Paris",
  }).format(new Date(i));

/** Une adresse de page du site, cliquable ; le reste (le site, le plan) reste du texte. */
const lien = (url: string) => (url.startsWith("/fr/") ? url : null);

export function PanneauOuverture({
  etat,
  peutModifier,
}: {
  etat: EtatOuverture;
  peutModifier: boolean;
}): React.ReactElement {
  const { mode, ouvertes, total, prochaine, controle } = etat;
  return (
    <AdminCard as="section" className="mb-[var(--space-admin-5)]">
      <div className="flex flex-col gap-[var(--space-admin-3,8px)]">
        <h2>
          Ouverture automatique des vagues{" "}
          <AdminBadge tone={MODES[mode].ton}>{MODES[mode].libelle}</AdminBadge>
        </h2>
        {!etat.lu && (
          <p role="alert">La base n&apos;a pas répondu : les informations sont incomplètes.</p>
        )}
        <p>
          Vagues ouvertes : {ouvertes.length} sur {total}
          {ouvertes.length > 0 &&
            ` (${ouvertes.map((v) => `${nomLisible(v.nom)}, ${jour(v.date)}`).join(" ; ")})`}
        </p>
        <p>
          {prochaine
            ? `Prochaine : ${nomLisible(prochaine.nom)}, pas avant le ${jour(prochaine.date)}.`
            : "Toutes les vagues sont ouvertes."}
        </p>
        <p>
          {controle
            ? `Dernier contrôle : ${instant(controle.fin)}, ${controle.pages} pages lues, ${
                controle.vert ? "tout est bon." : `${controle.defauts.length} défaut(s).`
              }`
            : "Aucun contrôle enregistré pour le moment."}
        </p>
        {controle && controle.defauts.length > 0 && (
          <ul>
            {controle.defauts.map((d, i) => {
              const href = lien(d.url);
              return (
                <li key={`${d.url}-${i}`}>
                  {href ? (
                    <a href={href} target="_blank" rel="noreferrer">
                      {href}
                    </a>
                  ) : (
                    "Le site"
                  )}
                  {" : "}
                  {motifLisible(d.motif)}
                </li>
              );
            })}
          </ul>
        )}
        <p className="admin-meta-small">Arrêter ne ferme aucune page déjà en ligne.</p>
        {peutModifier && <BoutonsOuverture mode={etat.lu ? mode : "marche"} />}
      </div>
    </AdminCard>
  );
}
