"use client";
// use-client: saisie du % d'acompte + boutons de facturation (useTransition + refresh)

/**
 * Facturation d'un devis accepté (Hub facturation) :
 *   - « Facturer un acompte de X % » → facture d'ACOMPTE (document séparé,
 *     obligatoire fiscalement quand un acompte est demandé à la commande) ;
 *   - « Facturer le solde / la totalité » → lignes du devis, acomptes déduits.
 * Rien d'automatique : chaque facture = un clic. L'alerte Chorus Pro remonte
 * si le client est du secteur public.
 */

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  apercuFactureDepuisDevisAction,
  genererFactureDepuisDevisAction,
} from "@/server/actions/qualiopi/facturation-hub";
import { useConfirmation } from "@/components/admin/ui/useConfirmation";
import { eurosFr } from "@/server/qualiopi/financements/euros-fr";
import type { PalierSuivant } from "@/server/qualiopi/devis/palier-suivant";

export function FacturerDevisButtons({
  devisId,
  dejaFactureHtCents,
  totalDevisHtCents,
  palierSuivant,
  palierIndisponible,
  partsDejaFacturees = false,
}: {
  devisId: string;
  dejaFactureHtCents: number;
  totalDevisHtCents: number;
  /** Devis à formules : palier d'échéancier suivant (acompte pré-rempli et verrouillé). */
  palierSuivant?: PalierSuivant;
  /** Devis à formules : motif pour lequel le serveur refusera toute facturation. */
  palierIndisponible?: string;
  /** Des parts du devis sont déjà facturées depuis ses sessions. */
  partsDejaFacturees?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // Le texte saisi est gardé tel quel : un champ vidé reste vide, jamais remis à 30.
  const [saisie, setSaisie] = useState("30");
  // Avec un échéancier, le champ est verrouillé : il suit le palier reçu (pas l'état).
  const texteAcompte =
    palierSuivant !== undefined && !palierSuivant.estSolde
      ? String(palierSuivant.pourcentage)
      : saisie;
  const { demander, dialogue } = useConfirmation();
  const [message, setMessage] = useState<string | null>(null);

  const emettre = (demande: Record<string, unknown>) => {
    startTransition(async () => {
      const res = await genererFactureDepuisDevisAction(demande);
      if ("error" in res) {
        setMessage(res.error);
        router.refresh();
        return;
      }
      setMessage(
        `Facture ${res.data.numero} émise.${res.data.chorusProRequis ? " Attention : client secteur public : dépôt Chorus Pro OBLIGATOIRE." : ""}`,
      );
      router.refresh();
    });
  };

  const facturer = (avecAcompte: boolean) => {
    setMessage(null);
    const pourcentage = /^\d+$/.test(texteAcompte.trim()) ? Number(texteAcompte) : Number.NaN;
    if (avecAcompte && !(pourcentage >= 1 && pourcentage <= 90)) {
      setMessage(
        "Indiquez un acompte en nombre entier, entre 1 et 90 %. Aucune facture n'a été émise.",
      );
      return;
    }
    const demande = {
      devisId,
      nature: avecAcompte ? "acompte" : "solde",
      ...(avecAcompte ? { acomptePercent: pourcentage } : {}),
      ...(palierSuivant !== undefined ? { palierRang: palierSuivant.rang } : {}),
    };
    startTransition(async () => {
      const res = await apercuFactureDepuisDevisAction(demande);
      if ("error" in res) {
        setMessage(res.error);
        router.refresh();
        return;
      }
      const {
        htCents,
        ttcCents,
        clientNom,
        pourcentage: part,
        totalite,
        dejaFactureHtCents: deja,
      } = res.data;
      // Une facture émise ailleurs depuis l'affichage : la personne doit voir le nouveau total avant
      // de confirmer, sinon le même acompte part deux fois depuis deux onglets.
      if (deja !== dejaFactureHtCents) {
        setMessage(
          "Les factures de ce devis ont changé depuis l'affichage. Vérifiez les montants mis à jour, puis recommencez. Aucune facture n'a été émise.",
        );
        router.refresh();
        return;
      }
      // Jamais « 0 % » pour un reste non nul, ni « 100 % » pour une partie seulement.
      const partDite = part < 1 ? "moins de 1" : part >= 100 && !totalite ? "plus de 99" : part;
      const objet = avecAcompte
        ? `Acompte de ${part} %`
        : `${totalite ? "Totalité" : "Solde"}, soit ${partDite} % du devis`;
      demander(
        {
          titre: "Émettre cette facture ?",
          description: `${objet} : ${eurosFr(htCents)} HT, soit ${eurosFr(ttcCents)} TTC, pour ${clientNom}. Une facture émise ne se corrige que par un avoir.`,
          libelleConfirmer: "Émettre la facture",
        },
        () =>
          emettre({
            ...demande,
            montantHtConfirmeCents: htCents,
            montantTtcConfirmeCents: ttcCents,
            dejaFactureConfirmeCents: deja,
          }),
      );
    });
  };

  const restant = totalDevisHtCents - dejaFactureHtCents;

  return (
    <div className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-4)]">
      <p className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-xs)] font-semibold tracking-wide text-[color:var(--color-admin-fg-muted)] uppercase">
        Facturation
      </p>
      <p className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        Déjà facturé : {eurosFr(dejaFactureHtCents)} HT · Restant : {eurosFr(restant)} HT
      </p>
      {palierSuivant !== undefined && (
        <p className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-sm)]">
          Échéancier du devis · palier {palierSuivant.rang}/{palierSuivant.nbPaliers} —{" "}
          {palierSuivant.libelle} · {palierSuivant.pourcentage} % ·{" "}
          {eurosFr(palierSuivant.montantHtCents)} HT
          {palierSuivant.estSolde ? " (solde : acomptes déduits)" : ""}
        </p>
      )}
      {palierIndisponible !== undefined && (
        <p className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-sm)]">
          {palierIndisponible}
        </p>
      )}
      {message !== null && (
        <p className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-sm)]">{message}</p>
      )}
      <div className="flex flex-wrap items-center gap-[var(--space-admin-3)]">
        <label className="flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
          Acompte
          <input
            type="text"
            inputMode="numeric"
            value={texteAcompte}
            readOnly={palierSuivant !== undefined}
            onChange={(e) => setSaisie(e.target.value)}
            className="w-16 rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] px-[var(--space-admin-2)] py-[var(--space-admin-1)]"
          />
          %
        </label>
        <button
          type="button"
          className="admin-button"
          disabled={
            isPending ||
            restant <= 0 ||
            palierIndisponible !== undefined ||
            palierSuivant?.estSolde === true
          }
          onClick={() => facturer(true)}
        >
          Facturer l&apos;acompte
        </button>
        <button
          type="button"
          className="admin-button"
          disabled={isPending || restant <= 0 || palierIndisponible !== undefined}
          onClick={() => facturer(false)}
        >
          {dejaFactureHtCents > 0 || partsDejaFacturees
            ? "Facturer le solde"
            : "Facturer la totalité"}
        </button>
      </div>
      {dialogue}
    </div>
  );
}
