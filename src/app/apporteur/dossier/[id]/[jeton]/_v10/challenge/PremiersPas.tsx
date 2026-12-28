// « Premiers pas » au PREMIER JOUR (lot 5-E7) : la personne n'a encore rien déclaré, sa carte est là quand
// même. Au-delà, elle vit dans « Vos challenges ». Serveur, zéro JavaScript client, aucun calcul.
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";

import type { ContexteEspace } from "../../_vues/contexte";
import { CarteChallengeV10 } from "./CarteChallengeV10";
import type { ChallengeVu } from "./lecture";

const enCarte = (challenges: readonly ChallengeVu[] | null) =>
  (challenges ?? []).filter((c) => c.genre === "premiers_pas" && !c.replie);

export function PremiersPasPremierJour({
  challenges,
  contexte,
}: {
  challenges: readonly ChallengeVu[] | null;
  contexte: ContexteEspace;
}) {
  const cartes = enCarte(challenges);
  if (cartes.length === 0) return null;
  return (
    <div className="mt-4 grid gap-3" data-premiers-pas="">
      {cartes.map((c) => (
        <CarteChallengeV10 key={c.vue.id} c={c} contexte={contexte} />
      ))}
    </div>
  );
}

/** « Prime du mois » sans les challenges déjà montrés en carte « Premiers pas ». */
export function horsPremiersPas(
  encart: VueEncartChallenge | null,
  challenges: readonly ChallengeVu[] | null,
): VueEncartChallenge | null {
  const ids = new Set(enCarte(challenges).map((c) => c.vue.id));
  if (!encart || ids.size === 0) return encart;
  const [premier, ...autres] = [encart, ...(encart.autres ?? [])].filter((v) => !ids.has(v.id));
  return premier ? { ...premier, autres } : null;
}
