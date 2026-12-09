"use client";
// use-client: bloc interactif de l'éditeur de devis (case, montant, motif) qui relit la proposition au serveur.

/**
 * Bloc « Déduction de la Journée IA » (CGV art. 47.7), monté dans les éditeurs de devis (PR D5).
 *
 * Ce bloc PROPOSE ; le serveur décide : il rejoue la règle à chaque enregistrement (PR D4). Quand
 * l'interrupteur est éteint, il ne s'affiche pas du tout. Charte : orange brique, ivoire, mocha,
 * jamais de bleu (jetons `--color-admin-*`).
 */
import { useEffect, useMemo, useState } from "react";
import { lireDeductionJourneeIaAction } from "@/server/actions/qualiopi/devis-deduction";
import type { VueDeduction } from "@/server/qualiopi/devis/deduction-journee-ia/vue";
import {
  MOTIF_DEDUCTION_MIN,
  valeurDepuis,
  type DeductionExistante,
  type EtatBloc,
  type ValeurDeduction,
} from "./deduction-valeur";

export interface LigneOrdinaire {
  designation: string;
  quantite: number;
  prixUnitaireHtCents: number;
  offreTierId?: string;
  offreCode?: string;
}

export interface PropsDeductionBloc {
  clientId: string;
  /** Devis classique : les lignes ordinaires saisies (hors déduction). */
  lignes: LigneOrdinaire[];
  /** Devis à formules : l'offre en cours de saisie (déduction conditionnelle). */
  offre?: unknown;
  activite: string;
  journeeIa: boolean;
  /** Révision : le devis remplacé. */
  replacesDevisId?: string | null;
  existante: DeductionExistante | null;
  disabled?: boolean;
  onChange: (valeur: ValeurDeduction) => void;
}

const eur = (c: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(c / 100);
const jourFr = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "date inconnue");

const ACTIVITES = ["formation", "un_a_un", "audit", "implementation", "site_web"] as const;

export function DeductionJourneeIaBloc(props: PropsDeductionBloc): React.ReactElement | null {
  const { clientId, lignes, offre, activite, journeeIa, replacesDevisId, existante, onChange } =
    props;
  const formules = offre !== undefined;
  const [vue, setVue] = useState<VueDeduction | null>(null);
  // `null` = l'admin n'a pas touché à « Ajouter quand même » (le forçage d'un brouillon est repris).
  const [forceManuel, setForceManuel] = useState<boolean | null>(null);
  const [etat, setEtat] = useState<EtatBloc>({
    coche: true,
    montantEur: existante ? String(existante.montantCents / 100).replace(".", ",") : "",
    // Motif déjà enregistré : prérempli, jamais redemandé à chaque ouverture.
    motif: existante?.motif ?? "",
    force: false,
    ...(existante ? { journeeDevisId: existante.journeeDevisId } : {}),
  });

  // Les lignes servent de clé : on relit la proposition quand la mise en place change.
  const cle = useMemo(
    () =>
      JSON.stringify([
        clientId,
        lignes,
        offre ?? null,
        activite,
        journeeIa,
        etat.journeeDevisId,
        etat.dateSaisie ?? null,
      ]),
    [clientId, lignes, offre, activite, journeeIa, etat.journeeDevisId, etat.dateSaisie],
  );
  useEffect(() => {
    if (clientId === "") return;
    let actif = true;
    const t = setTimeout(() => {
      void lireDeductionJourneeIaAction({
        clientId,
        activite: (ACTIVITES as readonly string[]).includes(activite)
          ? (activite as (typeof ACTIVITES)[number])
          : null,
        journeeIa,
        lignes,
        ...(formules ? { offre } : {}),
        ...(replacesDevisId ? { replacesDevisId } : {}),
        ...(etat.journeeDevisId ? { journeeDevisId: etat.journeeDevisId } : {}),
        ...(etat.dateSaisie && /^\d{4}-\d{2}-\d{2}$/.test(etat.dateSaisie)
          ? { dateJourneeSaisie: etat.dateSaisie }
          : {}),
      }).then(
        (r) => {
          if (actif) setVue("data" in r ? r.data : null);
        },
        () => {
          if (actif) setVue(null);
        },
      );
    }, 400);
    return () => {
      actif = false;
      clearTimeout(t);
    };
    // `cle` résume toutes les entrées de la lecture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);

  // Réouverture d'un brouillon qui porte une déduction FORCÉE : le forçage est repris tant que
  // l'admin n'a pas touché à la case (sinon un simple changement de désignation lirait « pas de
  // déduction » et demanderait un motif de retrait : elle serait retirée sans qu'il l'ait voulu).
  const propositionVue = vue?.actif ? vue.proposition : null;
  const forcageRepris =
    existante !== null &&
    forceManuel === null &&
    propositionVue !== null &&
    !propositionVue.applicable &&
    propositionVue.forcable;
  const force = forceManuel ?? forcageRepris;
  const etatEffectif = useMemo(
    () => (force === etat.force ? etat : { ...etat, force, coche: force ? true : etat.coche }),
    [etat, force],
  );
  const valeur = useMemo(
    () => valeurDepuis(vue, etatEffectif, { formules, existante }),
    [vue, etatEffectif, formules, existante],
  );
  useEffect(() => {
    onChange(valeur);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valeur]);

  if (vue === null || !vue.actif || vue.proposition === null) return null;
  const p = vue.proposition;
  const cible = p.applicable ? p : etatEffectif.force ? p.forcage : null;
  // Décocher sur un devis neuf n'écrit rien (aucune déduction à retirer) : pas de motif à demander.
  const motifRequis =
    (!etatEffectif.coche && existante !== null) ||
    (cible !== null && !p.applicable) ||
    valeur.erreur?.startsWith("Indiquez");

  const champ =
    "w-full rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]";

  return (
    <section
      aria-labelledby="deduction-journee-ia-titre"
      className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]"
    >
      <h2
        id="deduction-journee-ia-titre"
        className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-base)] font-semibold text-[color:var(--color-admin-fg)]"
      >
        Déduction de la Journée IA
      </h2>

      {vue.journees.length > 1 ? (
        <div className="mb-[var(--space-admin-3)]">
          <label
            htmlFor="deduction-journee-choix"
            className="mb-[var(--space-admin-1)] block text-[length:var(--text-admin-xs)] font-semibold text-[color:var(--color-admin-fg-muted)]"
          >
            Journée à déduire
          </label>
          <select
            id="deduction-journee-choix"
            className={champ}
            disabled={props.disabled}
            value={etat.journeeDevisId ?? (cible ? cible.journeeDevisId : "")}
            onChange={(e) => {
              setForceManuel(false);
              setEtat({ ...etat, journeeDevisId: e.target.value, force: false });
            }}
          >
            {vue.journees.map((j) => (
              <option key={j.journeeDevisId} value={j.journeeDevisId}>
                {j.numero} · {jourFr(j.dateJournee)}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {p.applicable ? (
        <>
          <label className="flex items-start gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]">
            <input
              type="checkbox"
              checked={etat.coche}
              disabled={props.disabled}
              onChange={(e) => setEtat({ ...etat, coche: e.target.checked })}
              className="mt-[3px]"
            />
            <span>
              Déduire la Journée IA du {jourFr(p.dateJournee)} ({p.numero}) :{" "}
              <strong className="tabular-nums">− {eur(p.montantCents)} HT</strong>. Valable pour une
              signature jusqu&apos;au {jourFr(p.dateLimite)}.
              {p.conditionnelle
                ? " Le seuil s'apprécie à la signature, sur la formule choisie."
                : null}
            </span>
          </label>
          <p className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
            Prix de mise en place avant déduction :{" "}
            <span className="tabular-nums">{eur(p.baseMiseEnPlaceCents)} HT</span>.
          </p>
          {p.avertissements.map((a) => (
            <p
              key={a}
              role="status"
              className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-warning-fg)]"
            >
              {a}
            </p>
          ))}
        </>
      ) : (
        <>
          <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
            {p.texte}
          </p>
          {p.forcable ? (
            <label className="mt-[var(--space-admin-3)] flex items-start gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]">
              <input
                type="checkbox"
                checked={etatEffectif.force}
                disabled={props.disabled}
                onChange={(e) => {
                  setForceManuel(e.target.checked);
                  setEtat({ ...etat, force: e.target.checked, coche: true });
                }}
                className="mt-[3px]"
              />
              <span>Ajouter quand même (motif obligatoire).</span>
            </label>
          ) : null}
        </>
      )}

      {!p.applicable && p.dateRequise && etatEffectif.force ? (
        <div className="mt-[var(--space-admin-3)]">
          <label
            htmlFor="deduction-date-journee"
            className="mb-[var(--space-admin-1)] block text-[length:var(--text-admin-xs)] font-semibold text-[color:var(--color-admin-fg-muted)]"
          >
            Date de la Journée IA (obligatoire : elle s&apos;imprime sur le devis)
          </label>
          <input
            id="deduction-date-journee"
            type="date"
            className={champ}
            disabled={props.disabled}
            value={etat.dateSaisie ?? ""}
            onChange={(e) => setEtat({ ...etat, dateSaisie: e.target.value })}
          />
        </div>
      ) : null}

      {cible !== null && etatEffectif.coche ? (
        <div className="mt-[var(--space-admin-3)]">
          <label
            htmlFor="deduction-montant"
            className="mb-[var(--space-admin-1)] block text-[length:var(--text-admin-xs)] font-semibold text-[color:var(--color-admin-fg-muted)]"
          >
            Montant déduit (€ HT) : laissez vide pour {eur(cible.montantCents)}
          </label>
          <input
            id="deduction-montant"
            inputMode="decimal"
            className={champ}
            disabled={props.disabled}
            value={etat.montantEur}
            onChange={(e) => setEtat({ ...etat, montantEur: e.target.value })}
          />
        </div>
      ) : null}

      {motifRequis && (cible !== null || existante !== null) ? (
        <div className="mt-[var(--space-admin-3)]">
          <label
            htmlFor="deduction-motif"
            className="mb-[var(--space-admin-1)] block text-[length:var(--text-admin-xs)] font-semibold text-[color:var(--color-admin-fg-muted)]"
          >
            Motif ({MOTIF_DEDUCTION_MIN} caractères au moins)
          </label>
          <textarea
            id="deduction-motif"
            rows={2}
            className={champ}
            disabled={props.disabled}
            value={etat.motif}
            onChange={(e) => setEtat({ ...etat, motif: e.target.value })}
          />
        </div>
      ) : null}

      {valeur.erreur ? (
        <p
          role="alert"
          className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-error)]"
        >
          {valeur.erreur}
        </p>
      ) : null}
    </section>
  );
}
