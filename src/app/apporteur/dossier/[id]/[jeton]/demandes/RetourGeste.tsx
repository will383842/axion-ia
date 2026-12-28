// Ce qu'un geste sur les demandes vient de faire, dit à l'écran. Serveur, sans JavaScript client.
import { ANCRE_RETOUR_RAPPEL, type CodeGeste } from "./retour-geste";
import { TEXTES_DEMANDES as T } from "./textes-demandes";

/** Ce que la page a lu dans l'adresse (`?geste=`, `?demande=`). */
type GesteLu = { demandeId: string; geste?: CodeGeste } | null;

/** Dans la carte d'une demande : le refus du dernier geste sur CETTE demande, sinon rien. */
export function RefusGeste({
  lu,
  demandeId,
  essaiNote = false,
}: {
  lu: GesteLu;
  demandeId: string;
  /** L'essai est noté : un ancien refus de « J'ai essayé » ne s'affiche plus. */
  essaiNote?: boolean;
}) {
  const code = essaiNote && lu?.geste === "essai_refuse" ? undefined : lu?.geste;
  if (!code || !lu?.demandeId || lu.demandeId.toLowerCase() !== demandeId.toLowerCase())
    return null;
  return (
    <p role="alert" className="bg-sand text-fg mt-3 rounded-2xl p-4 text-[18px] font-bold">
      {T.gestes[code]}
    </p>
  );
}

/** Près de la case de rappel : la case de rappel a été enregistrée, ou pas. */
export function RetourRappel({ lu }: { lu: GesteLu }) {
  const code = lu?.geste;
  if (code !== "rappel_enregistre" && code !== "rappel_echec") return null;
  return (
    <p
      id={ANCRE_RETOUR_RAPPEL}
      role={code === "rappel_echec" ? "alert" : "status"}
      className="bg-sand text-fg mt-3 scroll-mt-[72px] rounded-2xl p-4 text-[18px] font-bold"
    >
      {T.gestes[code]}
    </p>
  );
}
