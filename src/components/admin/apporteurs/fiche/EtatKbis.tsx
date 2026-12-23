// Encart « Kbis » de la fiche (lot 39) : où en est la preuve d'activité quand le registre public
// est muet. Composant d'affichage pur : aucun état, aucune donnée sensible (ni fichier ni SIREN).

import {
  libelleMotifKbis,
  type EtatPieceKbis,
  type MotifKbis,
} from "@/features/apporteurs-reseau/regles-kbis";
import { libelleRaisonRegistre } from "@/features/apporteurs-reseau/signature-regles";

const MOTIF_DE_L_ETAT: Record<EtatPieceKbis, MotifKbis> = {
  aucune: "non_recu",
  deposee: "a_juger",
  a_retransmettre: "a_retransmettre",
  conforme: "case_a_cocher",
};

const MESSAGE_INTROUVABLE =
  "Introuvable au registre public : un Kbis ne suffit pas, le contrat ne peut pas être contresigné.";

export function EtatKbis({
  raison,
  piece,
}: {
  /** Raison posée avec le marqueur : « introuvable », « indisponible », ou absente (ancien dossier). */
  raison: string | null | undefined;
  piece: EtatPieceKbis;
}) {
  // Même règle que `registreIndisponibleMarque` : tout marqueur dont la raison n'est pas « introuvable »
  // (ancien dossier sans raison, valeur inconnue) se dit « indisponible », jamais un motif douteux.
  const raisonAffichee = raison === "introuvable" ? "introuvable" : "indisponible";
  if (raisonAffichee === "introuvable") {
    return (
      <span
        data-testid="etat-kbis"
        className="flex flex-col gap-[var(--space-admin-1)] rounded-[var(--radius-admin-md)] bg-[color:var(--color-admin-warning-soft)] px-[var(--space-admin-2)] text-[color:var(--color-admin-warning-fg)]"
      >
        <span className="font-semibold">{libelleRaisonRegistre(raisonAffichee)}</span>
        <span>{MESSAGE_INTROUVABLE}</span>
        <span>Vérifier le SIREN, l&apos;activité et le NAF à la main.</span>
      </span>
    );
  }
  const detail =
    piece === "conforme"
      ? "Justificatif d'immatriculation conforme : cochez la case « J'ai vérifié sur le justificatif d'immatriculation » au moment de contresigner."
      : libelleMotifKbis(MOTIF_DE_L_ETAT[piece]);
  return (
    <span
      data-testid="etat-kbis"
      className="flex flex-col gap-[var(--space-admin-1)] rounded-[var(--radius-admin-md)] bg-[color:var(--color-admin-warning-soft)] px-[var(--space-admin-2)] text-[color:var(--color-admin-warning-fg)]"
    >
      <span className="font-semibold">{libelleRaisonRegistre(raisonAffichee)}</span>
      <span>{detail}</span>
      <span>Vérifier le SIREN, l&apos;activité et le NAF à la main.</span>
    </span>
  );
}
