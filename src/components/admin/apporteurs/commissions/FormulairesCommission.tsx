"use client";
// use-client: qualification (choix du palier) et versement confirmé, avec retour sans recharger.

import { createContext, useActionState, useContext, useEffect, useRef, useState } from "react";

import {
  marquerVerseAction,
  qualifierCommissionAction,
  type EtatActionCommission,
} from "@/features/apporteurs-reseau/actions-commissions";
import { parseMontantCents } from "@/features/apporteurs-reseau/montant-vire";

const INITIAL: EtatActionCommission = { etat: "initial" };

function Retour({ etat }: { etat: EtatActionCommission }) {
  if (etat.etat === "initial") return null;
  return (
    <span
      role={etat.etat === "ok" ? "status" : "alert"}
      className={
        etat.etat === "ok"
          ? "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-success)]"
          : "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-destructive)]"
      }
    >
      {etat.message}
    </span>
  );
}

const Annonce = createContext<(message: string | null) => void>(() => {});

/**
 * La réussite d'un virement se dit AU-DESSUS de la liste (recette console M3) : la ligne confirmée
 * quitte la liste, et un message rangé dans son formulaire disparaîtrait avec elle.
 */
export function ZoneVirements({ children }: { children: React.ReactNode }) {
  const [message, setMessage] = useState<string | null>(null);
  const zone = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    // La ligne confirmée peut être loin sous le message : on l'amène à l'écran.
    if (message) zone.current?.scrollIntoView?.({ block: "center" });
  }, [message]);
  return (
    <Annonce.Provider value={setMessage}>
      {message ? (
        <p ref={zone} role="status" className="admin-alert admin-alert-success">
          {message}
        </p>
      ) : null}
      {children}
    </Annonce.Provider>
  );
}

export function QualifierForm({
  id,
  paliers,
}: {
  id: string;
  paliers: ReadonlyArray<{ id: string; libelle: string; detail: string }>;
}) {
  const [etat, action, enCours] = useActionState(qualifierCommissionAction, INITIAL);
  return (
    <form action={action} className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
      <input type="hidden" name="id" value={id} />
      <select
        name="palier"
        required
        defaultValue=""
        className="admin-input"
        aria-label="Palier de formation"
      >
        <option value="" disabled>
          Palier…
        </option>
        {paliers.map((p) => (
          <option key={p.id} value={p.id}>
            {p.libelle} ({p.detail})
          </option>
        ))}
      </select>
      <input
        type="number"
        name="quantite"
        min={1}
        max={99}
        step={1}
        defaultValue={1}
        required
        className="admin-input"
        style={{ width: "5rem" }}
        aria-label="Quantité (sessions ou journées)"
        title="Sessions identiques dans la commande ; pour 3 jours ou plus et la Journée IA : total des journées"
      />
      {paliers.some((p) => p.id.endsWith("-3j-plus")) ? (
        <input
          type="number"
          name="sessions"
          min={1}
          max={33}
          step={1}
          className="admin-input"
          style={{ width: "13rem" }}
          placeholder="Sessions (3 jours ou plus)"
          aria-label="Sessions (3 jours ou plus)"
          title="Seulement pour une formation de 3 jours ou plus : nombre de sessions dans la commande"
        />
      ) : null}
      <button type="submit" className="admin-button" disabled={enCours}>
        Qualifier
      </button>
      <Retour etat={etat} />
    </form>
  );
}

export function VerserForm({
  apporteurId,
  numero,
  montant,
  attenduCents,
  echeance,
  echeanceDepassee = false,
  origineEcheance = "30 jours après l'encaissement",
  siren,
  fin4Exigee = false,
  compteFin4 = null,
  precedentFin4 = null,
  groupe,
}: {
  apporteurId: string;
  numero: string;
  montant: string;
  /** IMP-22 : montant dû en centimes ; le « Montant viré » saisi doit lui être égal. */
  attenduCents: number;
  /** IMP-22 : date limite déjà formatée (30 jours après l'encaissement). */
  echeance: string;
  echeanceDepassee?: boolean;
  /** D'où vient la date limite (une facture reçue part de sa réception). */
  origineEcheance?: string;
  /** IMP-22 : SIREN de la fiche (null = aucun virement). */
  siren: string | null;
  /** Lot 7 : les quatre derniers caractères lus sur le RIB ouvert sont demandés (interrupteur allumé ou choix du compte). */
  fin4Exigee?: boolean;
  compteFin4?: string | null;
  /** Lot 7 : 10 jours après une validation, le compte précédent est proposé. */
  precedentFin4?: string | null;
  /** Versement du mois : la liste exacte des factures et des avoirs affichés (`numero` vide). */
  groupe?: { numeros: readonly string[]; avoirs: readonly string[] };
}) {
  const annoncer = useContext(Annonce);
  const [etat, action, enCours] = useActionState(
    async (avant: EtatActionCommission, fd: FormData) => {
      const r = await marquerVerseAction(avant, fd);
      annoncer(r.etat === "ok" ? r.message : null);
      return r;
    },
    INITIAL,
  );
  const [fin4, setFin4] = useState("");
  const [compte, setCompte] = useState("");
  const [coche, setCoche] = useState(false);
  const [vire, setVire] = useState("");
  if (etat.etat === "ok") return <Retour etat={etat} />;
  const pret =
    !!siren &&
    coche &&
    (!fin4Exigee || /^[A-Za-z0-9]{4}$/.test(fin4)) &&
    (!precedentFin4 || compte !== "") &&
    parseMontantCents(vire) === attenduCents;
  return (
    <form action={action} className="flex flex-col gap-[var(--space-admin-2)]">
      <input type="hidden" name="apporteurId" value={apporteurId} />
      <input type="hidden" name="numero" value={numero} />
      {groupe ? (
        <>
          <input type="hidden" name="numeros" value={groupe.numeros.join(",")} />
          <input type="hidden" name="avoirs" value={groupe.avoirs.join(",")} />
        </>
      ) : null}
      <input type="hidden" name="attenduCents" value={attenduCents} />
      <h4 className="font-medium">Virement fait ?</h4>
      <p className="text-[length:var(--text-admin-sm)]">
        Montant dû : <strong>{montant}</strong> · à verser avant le {echeance} ({origineEcheance})
        {echeanceDepassee ? " (dépassée)" : ""}
      </p>
      <p
        className="text-[length:var(--text-admin-sm)]"
        style={siren ? undefined : { color: "var(--color-admin-destructive)" }}
      >
        {siren
          ? `SIREN ${siren.replace(/(\d{3})(?=\d)/g, "$1 ")} (vérifié à la signature)`
          : "SIREN manquant : aucun virement."}
      </p>
      {precedentFin4 ? (
        <fieldset className="text-[length:var(--text-admin-sm)]">
          <legend>Sur quel compte ce virement est-il parti ?</legend>
          <label className="mr-[var(--space-admin-3)] inline-flex items-center gap-[var(--space-admin-2)]">
            <input
              type="radio"
              name="compte"
              value="actuel"
              checked={compte === "actuel"}
              required
              onChange={() => setCompte("actuel")}
            />
            Compte actuel (se termine par {compteFin4 ?? "?"})
          </label>
          <label className="inline-flex items-center gap-[var(--space-admin-2)]">
            <input
              type="radio"
              name="compte"
              value="precedent"
              checked={compte === "precedent"}
              required
              onChange={() => setCompte("precedent")}
            />
            Compte précédent (se termine par {precedentFin4})
          </label>
        </fieldset>
      ) : null}
      {fin4Exigee ? (
        <label className="inline-flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
          Quatre derniers caractères de l&apos;IBAN lus sur le RIB
          <input
            type="text"
            name="fin4"
            required
            maxLength={4}
            minLength={4}
            pattern="[A-Za-z0-9]{4}"
            autoComplete="off"
            className="admin-input"
            style={{ width: "5rem" }}
            value={fin4}
            onChange={(e) => setFin4(e.target.value)}
          />
        </label>
      ) : null}
      <label className="inline-flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
        Montant viré (€)
        <input
          type="text"
          name="montantVire"
          inputMode="decimal"
          required
          autoComplete="off"
          className="admin-input"
          style={{ width: "8rem" }}
          value={vire}
          onChange={(e) => setVire(e.target.value)}
        />
      </label>
      <label className="inline-flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
        <input
          type="checkbox"
          name="confirmer"
          value="oui"
          required
          checked={coche}
          onChange={(e) => setCoche(e.target.checked)}
        />
        Virement de {montant} fait
      </label>
      <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
        <button type="submit" className="admin-button" disabled={!pret || enCours}>
          {enCours ? "…" : "Confirmer : virement fait"}
        </button>
        {pret ? null : (
          <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
            Le bouton reste fermé tant que les gardes ne sont pas remplies.
          </span>
        )}
      </div>
      <Retour etat={etat} />
    </form>
  );
}
