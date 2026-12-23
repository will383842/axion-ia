"use client";
// use-client: formulaire à état local (saisie, étape de confirmation, envoi en cours, message de retour).

// Fiche apporteur : bouton « Corriger les coordonnées » (e-mail, téléphone, adresse).
// Le droit « valider_changement_iban » (super_admin), le format, le doublon d'e-mail, la fermeture des demandes d'IBAN et
// l'envoi des deux e-mails sont refaits côté serveur (`corrigerCoordonneesAction`).
// Quand l'e-mail ou le téléphone change, un second clic « Oui, corriger » est demandé : il dit ce qui va se passer.

import { useState, useTransition } from "react";

import { corrigerCoordonneesAction } from "@/features/apporteurs-reseau/actions-identite";
import { appelSur } from "@/features/apporteurs-reseau/appel-sur";

type Saisie = { email: string; telephone: string; adresse: string };

export function CorrigerCoordonnees({
  apporteurId,
  email,
  telephone,
  adresse,
  marqueActive = false,
}: {
  apporteurId: string;
  email: string | null;
  telephone: string | null;
  adresse: string | null;
  /** Une contestation « sans retour » est active : le bouton « Adresse vérifiée par appel » est proposé. */
  marqueActive?: boolean;
}) {
  const [verifAConfirmer, setVerifAConfirmer] = useState(false);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [aConfirmer, setAConfirmer] = useState<Saisie | null>(null);
  const [enCours, demarrer] = useTransition();

  function envoyer(s: Saisie) {
    demarrer(async () => {
      const r = await appelSur(() => corrigerCoordonneesAction({ apporteurId, ...s }));
      setRetour(r);
      setAConfirmer(null);
    });
  }

  function verifier() {
    demarrer(async () => {
      const r = await appelSur(() =>
        corrigerCoordonneesAction({
          apporteurId,
          email: email ?? "",
          adresseVerifiee: true,
        }),
      );
      setRetour(r);
      setVerifAConfirmer(false);
    });
  }

  return (
    <details className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
      <summary className="admin-button-secondary cursor-pointer">Corriger les coordonnées</summary>
      <form
        className="mt-[var(--space-admin-2)] grid max-w-xl gap-[var(--space-admin-2)]"
        onSubmit={(ev) => {
          ev.preventDefault();
          const fd = new FormData(ev.currentTarget);
          const s: Saisie = {
            email: String(fd.get("email") ?? "").trim(),
            telephone: String(fd.get("telephone") ?? "").trim(),
            adresse: String(fd.get("adresse") ?? "").trim(),
          };
          setRetour(null);
          const emailChange = s.email.toLowerCase() !== (email ?? "").trim().toLowerCase();
          const telChange = s.telephone !== "" && s.telephone !== (telephone ?? "").trim();
          if (emailChange || telChange) setAConfirmer(s);
          else envoyer(s);
        }}
      >
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Modifiez ce qui est faux, puis enregistrez. Ce qui ne change pas reste tel quel.
        </p>
        <label className="flex flex-col gap-1">
          E-mail
          <input
            name="email"
            type="email"
            required
            maxLength={254}
            defaultValue={email ?? ""}
            className="admin-input"
          />
        </label>
        <label className="flex flex-col gap-1">
          Téléphone
          <input
            name="telephone"
            type="tel"
            maxLength={30}
            defaultValue={telephone ?? ""}
            className="admin-input"
          />
        </label>
        <label className="flex flex-col gap-1">
          Adresse
          <input
            name="adresse"
            maxLength={250}
            defaultValue={adresse ?? ""}
            className="admin-input"
          />
        </label>
        {aConfirmer ? (
          <div
            role="alertdialog"
            aria-label="Confirmer le changement de coordonnées"
            className="rounded border border-[color:var(--color-admin-border)] p-[var(--space-admin-2)]"
          >
            <p className="font-semibold">
              Vous changez l&apos;e-mail ou le téléphone. Ce qui va se passer :
            </p>
            <ul className="ml-4 list-disc">
              <li>
                toute demande de changement d&apos;IBAN en cours est <strong>fermée</strong> ;
              </li>
              <li>
                l&apos;apporteur est <strong>prévenu</strong> par e-mail (e-mail changé : sur
                l&apos;ancienne ET la nouvelle adresse) ;
              </li>
              <li>
                e-mail changé : les anciens liens d&apos;accès à son espace sont coupés, le nouveau
                part à la nouvelle adresse ;
              </li>
              <li>le changement est noté dans l&apos;historique de la fiche.</li>
            </ul>
            <div className="mt-[var(--space-admin-2)] flex gap-[var(--space-admin-2)]">
              <button
                type="button"
                className="admin-button"
                disabled={enCours}
                onClick={() => envoyer(aConfirmer)}
              >
                Oui, corriger
              </button>
              <button
                type="button"
                className="admin-button-secondary"
                disabled={enCours}
                onClick={() => setAConfirmer(null)}
              >
                Revenir
              </button>
            </div>
          </div>
        ) : (
          <div>
            <button type="submit" className="admin-button" disabled={enCours}>
              Enregistrer
            </button>
          </div>
        )}
        {marqueActive ? (
          <div className="rounded border border-[color:var(--color-admin-border)] p-[var(--space-admin-2)]">
            <p>
              L&apos;apporteur a contesté un changement d&apos;adresse : son accès est coupé. Après
              l&apos;avoir appelé au numéro de sa fiche, vous pouvez lever le blocage sans changer
              l&apos;adresse.
            </p>
            {verifAConfirmer ? (
              <div role="alertdialog" aria-label="Confirmer l'adresse vérifiée par appel">
                <p className="font-semibold">
                  Je confirme avoir appelé l&apos;apporteur et vérifié que l&apos;adresse e-mail de
                  la fiche est bien la sienne.
                </p>
                <div className="mt-[var(--space-admin-2)] flex gap-[var(--space-admin-2)]">
                  <button
                    type="button"
                    className="admin-button"
                    disabled={enCours}
                    onClick={verifier}
                  >
                    Oui, adresse vérifiée
                  </button>
                  <button
                    type="button"
                    className="admin-button-secondary"
                    disabled={enCours}
                    onClick={() => setVerifAConfirmer(false)}
                  >
                    Revenir
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="admin-button-secondary mt-[var(--space-admin-2)]"
                disabled={enCours}
                onClick={() => setVerifAConfirmer(true)}
              >
                Adresse vérifiée par appel
              </button>
            )}
          </div>
        ) : null}
        {retour ? (
          <p
            role={retour.ok ? "status" : "alert"}
            className={
              retour.ok
                ? "text-[color:var(--color-admin-success)]"
                : "text-[color:var(--color-admin-destructive)]"
            }
          >
            {retour.message}
          </p>
        ) : null}
      </form>
    </details>
  );
}
