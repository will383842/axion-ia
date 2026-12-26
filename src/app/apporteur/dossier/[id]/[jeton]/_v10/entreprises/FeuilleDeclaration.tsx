import type { ReactNode } from "react";

import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { Feuille } from "../../_communs/Feuille";
import { TEXTES_ENTREPRISES as T } from "../textes-v10/entreprises";

/**
 * La feuille « Déclarer une entreprise » : feuille basse sous 768 px, panneau à droite au-dessus
 * (le bloc `Feuille`, sans JavaScript). Le formulaire existant est posé à l'intérieur, inchangé.
 * Absente en vue administrateur (lecture seule). Serveur.
 */
export function FeuilleDeclaration({
  contexte,
  formulaire,
}: {
  contexte: ContexteEspace;
  formulaire: ReactNode;
}) {
  if (contexte.mode !== "apporteur") return null;
  return (
    <Feuille titre={T.feuilleTitre} ouverture={T.declarer}>
      {formulaire}
    </Feuille>
  );
}

/** « Comment bien déclarer » : l'aide repliée, avec le lien vers la page d'aide (jamais en console). */
export function CommentBienDeclarer({
  contexte,
  lignes,
}: {
  contexte: ContexteEspace;
  lignes: readonly string[];
}) {
  const aide = lienDocument(contexte, "/aide");
  return (
    <details className="bg-paper border-border rounded-2xl border">
      <summary className="focus-visible:outline-terracotta text-terracotta-deep flex min-h-[48px] cursor-pointer items-center rounded-2xl px-4 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid">
        {T.commentTitre}
      </summary>
      <div className="border-border space-y-2 border-t px-4 py-3 text-[18px]">
        {lignes.map((l) => (
          <p key={l}>{l}</p>
        ))}
        {aide ? (
          <p>
            <a
              href={aide}
              className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
            >
              {T.commentAide}
            </a>
          </p>
        ) : null}
      </div>
    </details>
  );
}
