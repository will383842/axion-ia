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
  return (
    <section className="mt-8" data-vos-challenges="">
      <EnTeteSection titre={T.titre} phrase={challenges.length > 0 ? T.libre : T.aucun} />
      {challenges.length > 0 ? (
        <div className="mt-3 grid gap-3">
          {challenges.map((c) => (
            <CarteChallengeV10 key={c.vue.id} c={c} contexte={contexte} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
