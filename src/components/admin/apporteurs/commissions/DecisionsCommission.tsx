// Lot 6 de la refonte de la console des apporteurs — les décisions d'une carte de commission.
//
// Composants SERVEUR (aucun JavaScript client) : chaque formulaire appelle directement l'action
// serveur de `actions-commissions`, sans rien changer à sa signature ni à ses champs. Seule la
// présentation est regroupée ici, pour que la page garde un ordre fixe de boutons en pied de carte :
//   1. l'action principale de l'état ; 2. les secondaires ; 3. le volet « Autres décisions ».

import {
  ajusterCommissionAction,
  annulerRealisationAction,
  classerActiviteAction,
  constaterNonCommissionneAction,
  leverSuspensionAction,
  marquerHorsGrilleAction,
  marquerRealiseeAction,
  suspendreCommissionAction,
} from "@/features/apporteurs-reseau/actions-commissions";

const LIGNE = "flex flex-wrap items-end gap-[var(--space-admin-2)]";
const PETIT = "text-[length:var(--text-admin-sm)]";

/** « Marquer la prestation réalisée » : la date proposée est le jour de Paris, jamais dans le futur. */
export function RealiserForm({
  id,
  jour,
  principal,
}: {
  id: string;
  /** Jour de Paris (AAAA-MM-JJ) proposé par défaut et plafond du champ. */
  jour: string;
  /** Action principale de la carte (sinon secondaire : une carte « à qualifier » a déjà « Qualifier »). */
  principal: boolean;
}) {
  return (
    <form action={marquerRealiseeAction} className={LIGNE}>
      <input type="hidden" name="id" value={id} />
      <label className={`flex flex-col gap-1 ${PETIT}`}>
        Réalisée le
        <input
          type="date"
          name="realiseeLe"
          required
          max={jour}
          defaultValue={jour}
          className="admin-input"
        />
      </label>
      <button type="submit" className={principal ? "admin-button" : "admin-button-secondary"}>
        Marquer la prestation réalisée
      </button>
    </form>
  );
}

export function AnnulerRealisationForm({ id }: { id: string }) {
  return (
    <form action={annulerRealisationAction} className={LIGNE}>
      <input type="hidden" name="id" value={id} />
      <label className={`flex flex-col gap-1 ${PETIT}`}>
        Motif de l&apos;annulation
        <input
          type="text"
          name="motif"
          required
          minLength={3}
          maxLength={500}
          className="admin-input"
        />
      </label>
      <button type="submit" className="admin-button-secondary">
        Annuler la réalisation
      </button>
    </form>
  );
}

export function LeverSuspensionForm({ id }: { id: string }) {
  return (
    <form action={leverSuspensionAction}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="admin-button-secondary">
        Lever la suspension
      </button>
    </form>
  );
}

export function SuspendreForm({ id }: { id: string }) {
  return (
    <details className={PETIT}>
      <summary className="cursor-pointer font-medium">
        Le client conteste par écrit : suspendre
      </summary>
      <form action={suspendreCommissionAction} className={`mt-[var(--space-admin-2)] ${LIGNE}`}>
        <input type="hidden" name="id" value={id} />
        <input
          name="motif"
          className="admin-input"
          required
          maxLength={300}
          aria-label="Contestation du client"
          placeholder="Date et objet de la contestation écrite"
        />
        <button type="submit" className="admin-button-secondary">
          Suspendre la commission
        </button>
      </form>
    </details>
  );
}

export function AjusterForm({ id }: { id: string }) {
  return (
    <details className={PETIT}>
      <summary className="cursor-pointer font-medium">Réduire ou annuler</summary>
      <form
        action={ajusterCommissionAction}
        className="mt-[var(--space-admin-2)] flex flex-col gap-[var(--space-admin-2)]"
      >
        <input type="hidden" name="id" value={id} />
        <label className="flex items-center gap-[var(--space-admin-2)]">
          <input type="radio" name="mode" value="reduire" defaultChecked />
          Prix HT net conservé
          <input
            name="prix"
            inputMode="decimal"
            placeholder="1500"
            className="admin-input"
            aria-label="Prix HT net conservé en euros"
          />
          € (la commission est recalculée par la règle du contrat)
        </label>
        <label className="flex items-center gap-[var(--space-admin-2)]">
          <input type="radio" name="mode" value="annuler" />
          Annuler la commission (commande annulée, prestation non réalisée, démentie)
        </label>
        <input
          name="motif"
          required
          maxLength={300}
          className="admin-input"
          aria-label="Motif"
          placeholder="Motif (prix conservé, annulation, démenti…)"
        />
        <label className="flex items-center gap-[var(--space-admin-2)]">
          <input type="checkbox" name="confirmer" value="oui" required />
          Je confirme : tracé au journal, la ligne reste conservée.
        </label>
        <div>
          <button type="submit" className="admin-button-secondary">
            Enregistrer
          </button>
        </div>
      </form>
    </details>
  );
}

export function NonCommissionneForm({ id }: { id: string }) {
  return (
    <form
      action={constaterNonCommissionneAction}
      className="flex flex-col gap-[var(--space-admin-2)]"
    >
      <p className="font-medium">Produit non commissionné (A1.7)</p>
      <input type="hidden" name="id" value={id} />
      <input
        name="motif"
        required
        minLength={10}
        maxLength={500}
        className="admin-input"
        aria-label="Motif"
        placeholder="Motif (communiqué à l'apporteur)"
      />
      <label className="flex items-center gap-[var(--space-admin-2)]">
        <input type="checkbox" name="confirmer" value="oui" required />
        Je confirme : l&apos;apporteur reçoit la décision et son motif.
      </label>
      <div>
        <button type="submit" className="admin-button-secondary">
          Constater non commissionné
        </button>
      </div>
    </form>
  );
}

export function HorsGrilleForm({ id }: { id: string }) {
  return (
    <form action={marquerHorsGrilleAction}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" className="admin-button-secondary">
        Produit hors grille (A1.7)
      </button>
    </form>
  );
}

export function ClasserForm({ id }: { id: string }) {
  return (
    <form action={classerActiviteAction} className={LIGNE}>
      <input type="hidden" name="id" value={id} />
      <label className={`flex flex-col gap-1 ${PETIT}`}>
        Activité de la facture (inconnue)
        <select name="activite" className="admin-input" defaultValue="">
          <option value="" disabled>
            Choisir…
          </option>
          <option value="formation">Formation (puis palier)</option>
          <option value="un_a_un">1-to-1 (aucune commission)</option>
          <option value="audit">Audit (30 %)</option>
          <option value="implementation">Intégration (15 %)</option>
          <option value="conference">
            {
              "Conférence (500 € par conférence en 2.6, aucune en 2.8)" /* price-exempt: règle contractuelle de commission, pas un tarif du catalogue */
            }
          </option>
          <option value="site_web">Site web (15 %)</option>
        </select>
      </label>
      <button type="submit" className="admin-button-secondary">
        Classer
      </button>
    </form>
  );
}

/** Volet repliable « Autres décisions » : natif (`<details>`), pas de JavaScript. */
export function AutresDecisions({ children }: { children: React.ReactNode }) {
  return (
    <details
      className={`${PETIT} rounded border border-[color:var(--color-admin-border)] p-[var(--space-admin-2)]`}
    >
      <summary className="cursor-pointer font-medium">Autres décisions</summary>
      <div className="mt-[var(--space-admin-2)] flex flex-col gap-[var(--space-admin-3)]">
        {children}
      </div>
    </details>
  );
}
