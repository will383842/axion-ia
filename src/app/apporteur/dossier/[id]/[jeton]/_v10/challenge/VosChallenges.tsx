// « Vos challenges » sur l'Accueil V10 : une carte par challenge, plusieurs à la fois possibles. Serveur.
import type { ContexteEspace } from "../../_vues/contexte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { TEXTES_CHALLENGE_V10 as T } from "../textes-v10/challenge";
import { CarteChallengeV10 } from "./CarteChallengeV10";
import type { ChallengeVu } from "./lecture";

export function VosChallenges({
  challenges,
  contexte,
}: {
  challenges: readonly ChallengeVu[];
  contexte: ContexteEspace;
}) {
  const ouverts = challenges.filter((c) => !c.replie);
  const replies = challenges.filter((c) => c.replie);
  // Deux cartes ou plus : les phrases identiques sont écrites une fois, avant les cartes.
  const commun = ouverts.length > 1;
  return (
    <section className="mt-8" data-vos-challenges="">
      <EnTeteSection titre={T.titre} phrase={challenges.length > 0 ? T.libre : T.aucun} />
      {commun ? (
        <div data-conditions-communes="" className="text-fg-soft mt-3 text-[18px] leading-relaxed">
          <p className="text-fg font-bold">{T.communTitre}</p>
          <p className="mt-1">{T.communConditions}</p>
          <p className="mt-1">{T.rassuranceAccord}</p>
          {ouverts.some(
            (c) =>
              c.avancement !== "indisponible" &&
              c.avancement?.cumulMention &&
              !c.vue.nonCumulAuReglement,
          ) ? (
            <p className="mt-1">{T.cumul}</p>
          ) : null}
        </div>
      ) : null}
      {ouverts.length > 0 ? (
        <div className="mt-3 grid gap-3">
          {ouverts.map((c) => (
            <CarteChallengeV10 key={c.vue.id} c={c} contexte={contexte} commun={commun} />
          ))}
        </div>
      ) : null}
      {replies.length > 0 ? (
        <details className="mt-3">
          <summary className="text-terracotta-deep focus-visible:outline-terracotta min-h-[48px] cursor-pointer py-3 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid">
            {T.termines}
          </summary>
          <div className="mt-2 grid gap-3">
            {replies.map((c) => (
              <CarteChallengeV10 key={c.vue.id} c={c} contexte={contexte} />
            ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}
