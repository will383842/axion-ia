"use client";
// use-client: useActionState affiche le résultat de chaque geste, et la page est rechargée après un succès.

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useSyncExternalStore, useState } from "react";

import type { EtatGeste } from "@/server/actions/equipe/gestes-equipe";

type Action = (etat: EtatGeste, fd: FormData) => Promise<EtatGeste>;

const CHAMP = "block w-full min-h-11 rounded border border-current/30 bg-white px-3 py-2";
const PLEIN =
  "min-h-11 rounded bg-[var(--color-terracotta)] px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60";
const BORD =
  "min-h-11 rounded border border-current px-4 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-60";

// Zone d'annonce partagée : sur la liste « À relancer », la carte quitte la page dès que le geste est écrit, et son
// message avec elle. Le résultat est donc posé ici, dans une zone montée avant le clic et jamais démontée.
let derniereAnnonce: { message: string; n: number } | null = null;
let abonnes: Array<() => void> = [];
const abonner = (f: () => void) => {
  abonnes = [...abonnes, f];
  return () => {
    abonnes = abonnes.filter((x) => x !== f);
  };
};
function annoncer(message: string) {
  derniereAnnonce = { message, n: (derniereAnnonce?.n ?? 0) + 1 };
  abonnes.forEach((f) => f());
}

/** La zone « status » de la liste : à placer une fois, hors de la liste. Le focus s'y pose après chaque geste. */
export function AnnonceGestes() {
  const annonce = useSyncExternalStore(
    abonner,
    () => derniereAnnonce,
    () => null,
  );
  const zone = useRef<HTMLDivElement>(null);
  const n = annonce?.n ?? 0;
  useEffect(() => {
    if (n > 0) zone.current?.focus();
  }, [n]);
  return (
    <div ref={zone} role="status" aria-live="polite" tabIndex={-1} className="min-h-6">
      {annonce ? <p>{annonce.message}</p> : null}
    </div>
  );
}

/** Résultat visible après chaque clic : succès dans `status`, refus dans `alert` (avec le focus). */
function Resultat({
  etat,
  id,
  annonce = false,
}: {
  etat: EtatGeste;
  id: string;
  annonce?: boolean;
}) {
  const code = etat && !etat.ok ? etat.code : "";
  useEffect(() => {
    if (code) document.getElementById(id)?.focus();
  }, [etat, code, id]);
  return (
    <>
      <div role="alert" className="min-h-6">
        {etat && !etat.ok && (
          <p id={id} tabIndex={-1}>
            {etat.message}
          </p>
        )}
      </div>
      <div role="status" aria-live="polite" className="min-h-6">
        {etat?.ok && !annonce && <p>{etat.message}</p>}
      </div>
    </>
  );
}

function useGeste(action: Action) {
  const router = useRouter();
  const [etat, envoyer, enCours] = useActionState(action, null);
  // Un succès rafraîchit la page par la revalidation de l'action ; un conflit n'a rien écrit : on relit la page.
  const conflit = etat !== null && !etat.ok && etat.code === "conflit";
  useEffect(() => {
    if (conflit) router.refresh();
  }, [etat, conflit, router]);
  return { etat, envoyer, enCours };
}

interface PropsGeste {
  readonly demandeId: string;
  readonly action: Action;
  /** Faux : le geste n'est plus possible ; le formulaire ne reste affiché que pour garder le résultat du clic. */
  readonly disponible?: boolean;
  /** Titre du bloc, rendu avec le formulaire (jamais un titre sans contenu). */
  readonly titre?: string;
  /** Le succès est annoncé dans `AnnonceGestes` (la carte peut quitter la page) et non dans le bloc. */
  readonly annonce?: boolean;
}

/** « Reprendre cette demande » : bouton plein, sauf si l'action attendue est ailleurs (`principal` faux : bouton cerclé). */
export function GesteReprise({
  demandeId,
  action,
  disponible = true,
  titre,
  principal = true,
}: PropsGeste & { readonly principal?: boolean }) {
  const { etat, envoyer, enCours } = useGeste(action);
  if (!disponible && etat === null) return null;
  return (
    <form action={envoyer} aria-busy={enCours} className="max-w-xl space-y-3">
      {titre ? <h3 className="font-semibold">{titre}</h3> : null}
      <input type="hidden" name="demandeId" value={demandeId} />
      <p>L&apos;équipe prend cette demande en main. Le client n&apos;a rien à faire.</p>
      <button type="submit" disabled={enCours || !disponible} className={principal ? PLEIN : BORD}>
        {enCours ? "Un instant…" : "Reprendre cette demande"}
      </button>
      <Resultat etat={etat} id={`reprise-erreur-${demandeId}`} />
    </form>
  );
}

/** « Ajouter le SIRET » : un champ, un bouton cerclé (le bouton plein de la fiche est la reprise). */
export function GesteSiret({ demandeId, action, disponible = true, titre }: PropsGeste) {
  const { etat, envoyer, enCours } = useGeste(action);
  const [siret, setSiret] = useState("");
  const [vu, setVu] = useState<unknown>(null);
  // Un refus garde la saisie (React vide sinon le champ après l'envoi) ; un succès la vide.
  if (etat && etat !== vu) {
    setVu(etat);
    if (etat.ok) setSiret("");
  }
  if (!disponible && etat === null) return null;
  const invalide =
    etat && !etat.ok && (etat.code === "siret_invalide" || etat.code === "autre_entreprise");
  return (
    <form action={envoyer} aria-busy={enCours} className="max-w-xl space-y-3">
      {titre ? <h3 className="font-semibold">{titre}</h3> : null}
      <input type="hidden" name="demandeId" value={demandeId} />
      <label className="block">
        SIRET de l&apos;entreprise (14 chiffres)
        <input
          id={`siret-${demandeId}`}
          name="siret"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={20}
          required
          aria-required="true"
          aria-invalid={invalide ? true : undefined}
          aria-describedby={invalide ? `siret-erreur-${demandeId}` : undefined}
          className={CHAMP}
          value={siret}
          onChange={(e) => setSiret(e.target.value)}
        />
      </label>
      <button type="submit" disabled={enCours || !disponible} className={BORD}>
        {enCours ? "Un instant…" : "Ajouter le SIRET"}
      </button>
      <Resultat etat={etat} id={`siret-erreur-${demandeId}`} />
    </form>
  );
}

/** « Ne plus relancer » : bouton cerclé (le bouton plein du bloc est ailleurs, ou la carte n'en a pas d'autre). */
export function GesteExclusion({
  demandeId,
  action,
  nom,
  disponible = true,
  titre,
  annonce = false,
}: PropsGeste & { readonly nom?: string }) {
  const { etat, envoyer, enCours } = useGeste(action);
  const reussi = etat?.ok === true ? etat.message : null;
  useEffect(() => {
    if (annonce && reussi !== null) annoncer(reussi);
  }, [annonce, reussi, etat]);
  if (!disponible && etat === null) return null;
  return (
    <form action={envoyer} aria-busy={enCours} className="space-y-2">
      {titre ? <h3 className="font-semibold">{titre}</h3> : null}
      <input type="hidden" name="demandeId" value={demandeId} />
      <button
        type="submit"
        disabled={enCours || !disponible}
        className={BORD}
        aria-label={nom && !enCours ? `Ne plus relancer, ${nom}` : undefined}
      >
        {enCours ? "Un instant…" : "Ne plus relancer"}
      </button>
      <Resultat etat={etat} id={`exclusion-erreur-${demandeId}`} annonce={annonce} />
    </form>
  );
}
