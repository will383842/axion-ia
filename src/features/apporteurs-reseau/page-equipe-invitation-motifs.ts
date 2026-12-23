/** [B3a2] Les motifs pour lesquels on n'invite pas, et la phrase de la console pour chacun (sans donnée personnelle). */
export type MotifSansInvitation =
  "non_signe" | "retire" | "preavis" | "refus" | "page_demandee" | "brouillon" | "sans_adresse";

const PHRASES: Partial<Record<MotifSansInvitation, string>> = {
  preavis: "Pas d'invitation pendant un préavis de résiliation.",
  refus: "Elle a indiqué ne pas souhaiter de page.",
  page_demandee: "Sa page est déjà demandée.",
  brouillon: "Elle a déjà commencé sa page.",
};

export function phraseMotifSansInvitation(motif: MotifSansInvitation): string {
  return PHRASES[motif] ?? "Invitation impossible pour ce dossier.";
}
