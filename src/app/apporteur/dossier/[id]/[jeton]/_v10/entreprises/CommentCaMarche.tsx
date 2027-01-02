// « Comment ça marche ? » (audit I3) : les gestes expliqués ensemble, replié, en haut de « Mes entreprises »
// et de « Mon carnet ». Une ligne par geste OUVERT à la personne. Serveur, sans JavaScript.
import { TEXTES_ENTREPRISES as T } from "../textes-v10/entreprises";

export function CommentCaMarche({
  trouver,
  carnet,
  transmettre,
}: {
  /** L'annuaire répond à cet apporteur. */
  trouver: boolean;
  /** « Mon carnet » lui est ouvert. */
  carnet: boolean;
  /** Le bouton « Transmettre » existe dans son carnet. */
  transmettre: boolean;
}) {
  const M = T.modeDEmploi;
  const lignes = [
    trouver ? M.trouver : null,
    carnet ? M.carnet : null,
    transmettre ? M.transmettre : null,
    M.declarer,
  ].filter((l) => l !== null);
  return (
    <details data-comment-ca-marche="" className="bg-paper border-border rounded-2xl border">
      <summary className="focus-visible:outline-terracotta text-terracotta-deep flex min-h-[48px] cursor-pointer items-center rounded-2xl px-4 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid">
        {M.titre}
      </summary>
      <ul className="border-border space-y-2 border-t px-4 py-3 text-[18px]">
        {lignes.map((l) => (
          <li key={l.geste}>
            <strong>{l.geste}</strong> : {l.phrase}
          </li>
        ))}
      </ul>
    </details>
  );
}
