"use client";
// use-client: formulaire à état local (régime, n° de TVA, date, confirmation, retour du serveur).

// Fiche apporteur : « Changer le régime de TVA à compter du JJ/MM/AAAA » (contrat 2.8, art. 4.7 et 6.3).
// Le droit « contresigner », le contrat signé et toutes les règles sont refaits côté serveur
// (`changerRegimeTvaAction`). Les autofactures déjà émises ne sont jamais modifiées.

import { useState, useTransition } from "react";

import {
  annulerChangementRegimeTvaAction,
  changerRegimeTvaAction,
  piecesEmisesDepuisAction,
} from "@/features/apporteurs-reseau/actions-regime-tva";
import { appelSur, messageCoupure } from "@/features/apporteurs-reseau/appel-sur";

import { MessageRetour } from "./ApercuEmail";

export interface ChangementAffiche {
  id: string;
  libelle: string;
  effetLe: string;
  saisiLe: string;
  annule: boolean;
  aVenir: boolean;
}

export function ChangerRegimeTva({
  apporteurId,
  regimeActuel,
  historique,
}: {
  apporteurId: string;
  regimeActuel: "assujetti" | "franchise_293b" | null;
  historique: ChangementAffiche[];
}) {
  const [regime, setRegime] = useState<"assujetti" | "franchise_293b">(
    regimeActuel === "assujetti" ? "franchise_293b" : "assujetti",
  );
  const [pieces, setPieces] = useState<Array<{ numero: string; emiseLe: string }>>([]);
  const [confirme, setConfirme] = useState(false);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  /** La lecture des pièces déjà émises a été coupée : sans ce message, on croirait qu'il n'y en a pas. */
  const [erreurPieces, setErreurPieces] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();

  const apercu = (effetAu: string) => {
    demarrer(async () => {
      try {
        const r = await piecesEmisesDepuisAction({ apporteurId, effetAu });
        setPieces(r.ok ? r.pieces : []);
        setErreurPieces(null);
      } catch {
        setPieces([]);
        setErreurPieces(messageCoupure());
      }
      setConfirme(false);
    });
  };

  const prevus = historique.filter((c) => c.aVenir && !c.annule);
  const passes = historique.filter((c) => !(c.aVenir && !c.annule));
  return (
    <div className="mt-[var(--space-admin-2)] flex flex-col gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
      {/* Les changements prévus sont ici, une seule fois, avec leur bouton : le message de
          retour est au même niveau, visible même volet fermé. */}
      {prevus.length > 0 ? (
        <ul aria-label="Changements de régime de TVA prévus" className="flex flex-col gap-1">
          {prevus.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>
                Prévu : {c.libelle}, à compter du {c.effetLe} (saisi le {c.saisiLe})
              </span>
              <button
                type="button"
                className="admin-button-secondary"
                disabled={enCours}
                onClick={() =>
                  demarrer(async () =>
                    setRetour(
                      await appelSur(() =>
                        annulerChangementRegimeTvaAction({ apporteurId, changementId: c.id }),
                      ),
                    ),
                  )
                }
              >
                Annuler ce changement
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <MessageRetour retour={retour} />
      <details>
        <summary className="cursor-pointer">Changer le régime de TVA</summary>
        <form
          className="mt-[var(--space-admin-2)] flex flex-col gap-[var(--space-admin-2)]"
          onSubmit={(ev) => {
            ev.preventDefault();
            const fd = new FormData(ev.currentTarget);
            // Hors transition : effacée dès le début, pas à la fin de l'enregistrement.
            setErreurPieces(null);
            demarrer(async () => {
              const r = await appelSur(() =>
                changerRegimeTvaAction({
                  apporteurId,
                  regimeTva: regime,
                  numeroTva: String(fd.get("numeroTva") ?? ""),
                  effetAu: String(fd.get("effetAu") ?? ""),
                  confirmePiecesEmises: confirme,
                }),
              );
              if (!r.ok && "piecesEmises" in r && r.piecesEmises) setPieces(r.piecesEmises);
              setRetour({ ok: r.ok, message: r.message });
            });
          }}
        >
          <label className="flex flex-col gap-1">
            Nouveau régime
            <select
              className="admin-input"
              value={regime}
              onChange={(e) => setRegime(e.target.value as "assujetti" | "franchise_293b")}
            >
              <option value="assujetti">Facture la TVA</option>
              <option value="franchise_293b">Ne facture pas la TVA (franchise, 293 B)</option>
            </select>
          </label>
          {regime === "assujetti" ? (
            <label className="flex flex-col gap-1">
              Numéro de TVA (obligatoire)
              <input
                name="numeroTva"
                required
                maxLength={20}
                placeholder="FR12345678901"
                className="admin-input"
              />
            </label>
          ) : null}
          <label className="flex flex-col gap-1">
            À compter du (JJ/MM/AAAA)
            <input
              name="effetAu"
              required
              inputMode="numeric"
              pattern="\d{2}/\d{2}/\d{4}"
              placeholder="01/12/2026"
              className="admin-input"
              onBlur={(e) => apercu(e.currentTarget.value)}
            />
          </label>
          <p className="text-[color:var(--color-admin-fg-muted)]">
            S&apos;applique aux autofactures établies à partir de cette date (art. 4.7). Les pièces
            déjà émises ne sont jamais modifiées : une commission facturée sans TVA reste sans TVA
            au virement. La commission reste en hors taxes.
          </p>
          {erreurPieces ? (
            <p role="alert" className="text-[color:var(--color-admin-destructive)]">
              {erreurPieces}
            </p>
          ) : null}
          {pieces.length > 0 ? (
            <div role="alert" className="text-[color:var(--color-admin-warning-fg)]">
              Ces {pieces.length} pièces ont déjà été émises depuis cette date et restent au régime
              d&apos;alors : {pieces.map((p) => p.numero).join(", ")}. Toute rectification est une
              décision à part ; l&apos;apporteur supporte les conséquences d&apos;une information
              tardive (art. 6.3).
              <label className="mt-1 flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={confirme}
                  onChange={(e) => setConfirme(e.target.checked)}
                />
                Je confirme
              </label>
            </div>
          ) : null}
          <button type="submit" className="admin-button-secondary" disabled={enCours}>
            Enregistrer
          </button>
        </form>
        {passes.length > 0 ? (
          <ul
            aria-label="Changements de régime de TVA déjà appliqués"
            className="mt-[var(--space-admin-3)] flex flex-col gap-1 text-[color:var(--color-admin-fg-muted)]"
          >
            {passes.map((c) => (
              <li key={c.id} className={c.annule ? "line-through" : undefined}>
                {c.libelle}, à compter du {c.effetLe} (saisi le {c.saisiLe})
                {c.annule ? " : annulé" : ""}
              </li>
            ))}
          </ul>
        ) : null}
      </details>
    </div>
  );
}
