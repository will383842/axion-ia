"use client";
// use-client: formulaire à état local (réponse de l'action, envoi en cours, message de retour).

// [E10b] « Attribuer à un collaborateur » : l'écran de Will (super_admin seulement ; la page ne l'affiche
// pas aux autres rôles, et l'action refuse de toute façon). Aucune confirmation n'existe : la propre
// entreprise du collaborateur et celle qu'un autre collaborateur suit déjà sont refusées telles quelles. Les champs sont contrôlés : la saisie
// est gardée après un refus (un formulaire React vide ses champs libres après chaque envoi).

import { useActionState, useEffect, useRef, useState } from "react";

import {
  affecterDeForceAction,
  type EtatAffectation,
} from "@/features/apporteurs-reseau/actions-affectation-forcee";

const MOTIF_MIN = 15;

export interface CollaborateurChoix {
  id: string;
  libelle: string;
}

export function AffecterDeForce({
  collaborateurs,
  collaborateurId,
  siret,
  demandeId,
  evenementId,
  personneNom,
  personneEmail,
  titre = "Attribuer à un collaborateur",
}: {
  collaborateurs: CollaborateurChoix[];
  /** Pré-choisi, modifiable. */
  collaborateurId?: string;
  siret?: string;
  /** Si le geste part d'une demande : la personne est lue dans la demande, les deux champs disparaissent. */
  demandeId?: string;
  evenementId?: string;
  personneNom?: string;
  personneEmail?: string;
  titre?: string;
}) {
  const [etat, envoyer, enCours] = useActionState(
    (prec: EtatAffectation, fd: FormData) => affecterDeForceAction(prec, fd),
    { etat: "initial" } as EtatAffectation,
  );
  const [collab, setCollab] = useState(collaborateurId ?? "");
  const [siretSaisi, setSiretSaisi] = useState(siret ?? "");
  const [nom, setNom] = useState(personneNom ?? "");
  const [email, setEmail] = useState(personneEmail ?? "");
  const [motif, setMotif] = useState("");
  const resultat = useRef<HTMLDivElement>(null);
  // Le résultat est annoncé et reçoit le focus : l'envoi ne laisse pas la personne devant un écran muet.
  useEffect(() => {
    if (etat.etat !== "initial") resultat.current?.focus();
  }, [etat]);
  const longueurMotif = Math.min(motif.trim().length, MOTIF_MIN);
  return (
    <details className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
      <summary className="admin-button-secondary cursor-pointer">{titre}</summary>
      <form
        action={envoyer}
        className="mt-[var(--space-admin-2)] grid max-w-xl gap-[var(--space-admin-2)]"
      >
        {demandeId ? <input type="hidden" name="demandeId" value={demandeId} /> : null}
        {evenementId ? <input type="hidden" name="evenementId" value={evenementId} /> : null}
        <label className="flex flex-col gap-1">
          Collaborateur
          <select
            name="apporteurId"
            required
            value={collab}
            onChange={(ev) => setCollab(ev.target.value)}
            className="admin-input"
          >
            <option value="" disabled>
              Choisir un collaborateur
            </option>
            {collaborateurs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.libelle}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          SIRET
          <input
            name="siret"
            required
            inputMode="numeric"
            maxLength={20}
            value={siretSaisi}
            onChange={(ev) => setSiretSaisi(ev.target.value)}
            className="admin-input"
          />
        </label>
        {demandeId ? null : (
          <>
            <label className="flex flex-col gap-1">
              Personne jointe (nom)
              <input
                name="personneNom"
                required
                maxLength={200}
                value={nom}
                onChange={(ev) => setNom(ev.target.value)}
                className="admin-input"
              />
            </label>
            <label className="flex flex-col gap-1">
              Son e-mail
              <input
                name="personneEmail"
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(ev) => setEmail(ev.target.value)}
                className="admin-input"
              />
            </label>
          </>
        )}
        <label className="flex flex-col gap-1">
          Motif (obligatoire)
          <textarea
            name="motif"
            required
            minLength={MOTIF_MIN}
            value={motif}
            onChange={(ev) => setMotif(ev.target.value)}
            rows={3}
            maxLength={2000}
            className="admin-input"
          />
          <span className="text-[color:var(--color-admin-fg-muted)]">
            Ne notez ici ni nom, ni téléphone, ni adresse.
          </span>
          <span className="text-[color:var(--color-admin-fg-muted)]">
            {longueurMotif} / {MOTIF_MIN}
          </span>
        </label>
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Assurez-vous que le client a été appelé, ou qu&apos;il le sera.
        </p>
        <div>
          <button type="submit" disabled={enCours} className="admin-button-cta min-h-11">
            {enCours ? "Un instant…" : "Attribuer l'entreprise"}
          </button>
        </div>
        <div
          ref={resultat}
          tabIndex={-1}
          className="min-h-[4.5rem] rounded-[var(--radius-admin-md)] focus:ring-2 focus:ring-[color:var(--color-admin-ring)] focus:outline-none"
        >
          {etat.etat === "ok" ? <p role="status">{etat.message}</p> : null}
          {etat.etat === "erreur" ? (
            <p role="alert" className="rounded border p-[var(--space-admin-2)]">
              {etat.message}
            </p>
          ) : null}
        </div>
      </form>
    </details>
  );
}
