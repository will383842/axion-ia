"use client";
// use-client: sélection de plusieurs messages, gestes et annonce du résultat.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminBulkActions } from "@/components/admin/ui/AdminBulkActions";
import { AdminEmptyState } from "@/components/admin/ui/AdminEmptyState";
import {
  marquerTraitesAction,
  remettreATraiterAction,
  rouvrirAction,
  type ResultatGeste,
} from "@/features/emails-non-ranges/actions";
import type { LigneEmail } from "@/features/emails-non-ranges/lecture";
import type { Onglet } from "@/features/emails-non-ranges/onglets";

interface Props {
  readonly lignes: ReadonlyArray<LigneEmail>;
  readonly onglet: Onglet;
  readonly base: string;
  readonly titre: string;
  readonly vide: string;
}

export function ListeEmails({ lignes, onglet, base, titre, vide }: Props): React.ReactElement {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [coches, setCoches] = useState<ReadonlySet<string>>(new Set());
  const [resultat, setResultat] = useState<ResultatGeste | null>(null);
  const zoneResultat = useRef<HTMLDivElement>(null);

  const aTraiter = onglet === "a-traiter" || onglet === "spam";
  // Une ligne partie de la liste ne reste pas sélectionnée en cachette.
  const selection = lignes.filter((l) => coches.has(l.id)).map((l) => l.id);
  const tout = lignes.length > 0 && selection.length === lignes.length;

  // Le bouton actionné disparaît avec sa ligne : le focus va au résultat, qui reste collé sous la barre du haut.
  // Sans `preventScroll`, la page remonterait en tête à chaque message traité.
  useEffect(() => {
    if (resultat !== null) zoneResultat.current?.focus({ preventScroll: true });
  }, [resultat]);

  const lancer = (geste: () => Promise<ResultatGeste>): void => {
    demarrer(async () => {
      let r: ResultatGeste;
      try {
        r = await geste();
      } catch {
        // Sans `router.refresh()` : réseau coupé, il échouerait aussi, et le navigateur remplacerait la console
        // par sa propre page d'erreur, sans ce message.
        setResultat({
          ok: false,
          erreur: "La console n'a pas répondu. Actualisez la page pour voir où en est le message.",
        });
        return;
      }
      setResultat(r);
      if (r.ok) setCoches(new Set());
      router.refresh();
    });
  };

  const basculer = (id: string): void => {
    setCoches(
      new Set(coches.has(id) ? selection.filter((autre) => autre !== id) : [...selection, id]),
    );
  };

  return (
    <section
      aria-label={titre}
      aria-busy={enCours}
      className={selection.length > 0 ? "pb-[120px]" : undefined}
    >
      <div
        ref={zoneResultat}
        tabIndex={-1}
        className={
          resultat !== null
            ? "sticky top-[calc(var(--admin-topbar-h)+var(--space-admin-3))] z-[calc(var(--z-admin-sticky)-1)] mb-[var(--space-admin-5)] outline-none"
            : "outline-none"
        }
      >
        {resultat !== null ? (
          <p
            role={resultat.ok ? "status" : "alert"}
            className={`admin-alert ${resultat.ok ? "admin-alert-success" : "admin-alert-error"}`}
          >
            {resultat.ok ? resultat.message : resultat.erreur}
          </p>
        ) : null}
      </div>

      {lignes.length === 0 ? <AdminEmptyState title={vide} /> : null}

      {aTraiter && lignes.length > 0 ? (
        <label className="mb-[var(--space-admin-3)] inline-flex min-h-[var(--target-admin-min-mobile)] cursor-pointer items-center gap-[var(--space-admin-4)] text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg)]">
          <input
            type="checkbox"
            checked={tout}
            disabled={enCours}
            onChange={() => setCoches(tout ? new Set() : new Set(lignes.map((l) => l.id)))}
          />
          Tout sélectionner sur cette page
        </label>
      ) : null}

      <ul className="space-y-[var(--space-admin-4)]">
        {lignes.map((l) => (
          <li
            key={l.id}
            className="flex gap-[var(--space-admin-4)] rounded-[var(--radius-admin-lg)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-6)]"
          >
            {aTraiter ? (
              <label className="-mt-[10px] -ml-[10px] flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center">
                <input
                  type="checkbox"
                  checked={coches.has(l.id)}
                  disabled={enCours}
                  onChange={() => basculer(l.id)}
                />
                <span className="sr-only">{`Sélectionner : ${l.objet}, de ${l.nom ?? l.adresse}`}</span>
              </label>
            ) : null}
            <div className="flex min-w-0 flex-1 flex-col gap-[var(--space-admin-3)] text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-soft)]">
              <h2 className="text-[length:var(--text-admin-base)] font-semibold break-words text-[color:var(--color-admin-fg)]">
                {l.objet}
              </h2>
              <p className="[overflow-wrap:anywhere]">
                {l.nom !== null ? `${l.nom} · ${l.adresse}` : l.adresse}
              </p>
              <p>{`Reçu le ${l.recuLe}`}</p>
              <p className="flex flex-wrap gap-[var(--space-admin-3)]">
                <AdminBadge>{l.categorie}</AdminBadge>
                {l.dejaConnu ? <AdminBadge tone="outline">Expéditeur déjà connu</AdminBadge> : null}
                {l.pieceJointe ? <AdminBadge tone="outline">Pièce jointe</AdminBadge> : null}
                {l.spam ? <AdminBadge tone="warning">Trouvé dans le spam</AdminBadge> : null}
              </p>
              {l.extrait !== null ? <p className="break-words">{`« ${l.extrait} »`}</p> : null}
              {l.texteNonGarde ? (
                <p>Le texte n&apos;est pas affiché ici. Lisez-le dans Zoho.</p>
              ) : null}
              {l.traiteLe !== null ? <p>{`Traité le ${l.traiteLe}`}</p> : null}
              {l.rangement !== null && onglet === "ranges" ? (
                <p>{`Rangé le ${l.rangement.le}. ${l.rangement.motif}.`}</p>
              ) : null}
              {l.spam ? (
                <p id={`avis-${l.id}`} className="admin-alert admin-alert-warning">
                  Ce message vient du spam. N&apos;ouvrez aucune pièce jointe et ne suivez aucun
                  lien sans être sûr de l&apos;expéditeur.
                </p>
              ) : null}
              <div className="flex flex-wrap items-center gap-[var(--space-admin-4)]">
                {/* <a> et non <Link> : un préchargement écrirait une fausse ouverture au journal. */}
                <a
                  href={`${base}/${l.id}/ouvrir`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="admin-button-secondary admin-button-tactile"
                  {...(l.spam ? { "aria-describedby": `avis-${l.id}` } : {})}
                >
                  Ouvrir dans Zoho
                  <span className="sr-only">{` (nouvel onglet) : ${l.objet}`}</span>
                </a>
                {aTraiter ? (
                  <Geste
                    libelle="Traité"
                    objet={l.objet}
                    enCours={enCours}
                    agir={() => lancer(() => marquerTraitesAction([l.id]))}
                  />
                ) : null}
                {onglet === "traites" ? (
                  <Geste
                    libelle="Rouvrir"
                    objet={l.objet}
                    enCours={enCours}
                    agir={() => lancer(() => rouvrirAction(l.id))}
                  />
                ) : null}
                {onglet === "ranges" ? (
                  <Geste
                    libelle="Remettre à traiter"
                    objet={l.objet}
                    enCours={enCours}
                    agir={() => lancer(() => remettreATraiterAction(l.id))}
                  />
                ) : null}
              </div>
            </div>
          </li>
        ))}
      </ul>

      <AdminBulkActions
        selectedCount={selection.length}
        totalCount={lignes.length}
        onClear={() => setCoches(new Set())}
        className="flex-wrap"
        actions={
          <button
            type="button"
            className="admin-button admin-button-tactile"
            disabled={enCours}
            onClick={() => lancer(() => marquerTraitesAction(selection))}
          >
            Marquer comme traités
          </button>
        }
      />
    </section>
  );
}

function Geste({
  libelle,
  objet,
  enCours,
  agir,
}: {
  libelle: string;
  objet: string;
  enCours: boolean;
  agir: () => void;
}): React.ReactElement {
  return (
    <button
      type="button"
      className="admin-button-secondary admin-button-tactile"
      disabled={enCours}
      onClick={agir}
    >
      {libelle}
      <span className="sr-only">{` : ${objet}`}</span>
    </button>
  );
}
