// Console, page des primes : où en est l'accord « faites la facture » des personnes sans avenant.

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import { AdminCard } from "@/components/admin/ui";
import {
  accordFactureRecuAction,
  retirerAccordFactureAction,
} from "@/features/apporteurs-reseau/actions-accord-facture-console";
import { MOTIFS_RETRAIT_ACCORD } from "@/features/apporteurs-reseau/accord-facture-prime";
import { courrielAccord } from "@/features/apporteurs-reseau/accord-facture-prime-texte";

export interface LigneAccordFacture {
  apporteurId: string;
  nom: string;
  /** Jour de l'accord actif, déjà écrit ; `null` : pas donné. */
  donneLe: string | null;
  /** Contrat fini : l'espace est fermé, l'accord se reçoit par e-mail. */
  contratFini: boolean;
  prenom: string;
  montant: string;
}

export const phraseAccordConsole = (donneLe: string | null): string =>
  donneLe
    ? `Accord donné le ${donneLe}. La facture partira au prochain passage.`
    : "Accord pour faire la facture : pas encore donné.";

export function AccordsFacture({
  challengeId,
  titre,
  lignes,
  saisieOuverte,
}: {
  challengeId: string;
  titre: string;
  lignes: readonly LigneAccordFacture[];
  /** Réglage allumé et droit de décider : la saisie d'un accord reçu est proposée. */
  saisieOuverte: boolean;
}): React.JSX.Element | null {
  if (lignes.length === 0) return null;
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-2)] font-semibold">Accords pour faire la facture</h2>
      <ul className="flex flex-col gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
        {lignes.map((l) => (
          <li key={l.apporteurId} data-accord-facture={l.apporteurId}>
            <p>
              <strong>{l.nom || "Apporteur"}</strong> : {phraseAccordConsole(l.donneLe)}
            </p>
            {l.donneLe ? (
              <form
                action={retirerAccordFactureAction}
                className="flex flex-wrap items-center gap-[var(--space-admin-2)]"
              >
                <input type="hidden" name="challengeId" value={challengeId} />
                <input type="hidden" name="apporteurId" value={l.apporteurId} />
                <label className="flex items-center gap-[var(--space-admin-2)]">
                  Motif
                  <select name="motif" className="admin-input" required defaultValue="">
                    <option value="" disabled>
                      Choisir
                    </option>
                    {Object.entries(MOTIFS_RETRAIT_ACCORD).map(([v, t]) => (
                      <option key={v} value={v}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <BoutonEnvoi className="admin-button-secondary">
                  Retirer l&apos;accord : la personne envoie sa facture
                </BoutonEnvoi>
              </form>
            ) : saisieOuverte && l.contratFini ? (
              <>
                <details>
                  <summary className="flex min-h-[44px] cursor-pointer items-center">
                    Le message à envoyer
                  </summary>
                  <p className="whitespace-pre-line select-all">
                    {courrielAccord({ prenom: l.prenom, titre, montant: l.montant })}
                  </p>
                </details>
                <form
                  action={accordFactureRecuAction}
                  className="flex flex-wrap items-center gap-[var(--space-admin-2)]"
                >
                  <input type="hidden" name="challengeId" value={challengeId} />
                  <input type="hidden" name="apporteurId" value={l.apporteurId} />
                  <label className="flex min-h-12 items-center gap-[var(--space-admin-2)]">
                    <input type="checkbox" name="confirme" value="oui" required />
                    J&apos;ai son e-mail d&apos;accord
                  </label>
                  <BoutonEnvoi className="admin-button-secondary">
                    Accord reçu par e-mail
                  </BoutonEnvoi>
                </form>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    </AdminCard>
  );
}
