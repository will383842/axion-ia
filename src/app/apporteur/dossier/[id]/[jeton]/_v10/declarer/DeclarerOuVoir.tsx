// Après une vérification : « Disponible » → déclarer ; « Déjà à vous » → voir ses déclarations. Serveur.

import type { Disponibilite } from "@/features/apporteurs-reseau/verifier-disponibilite";

import { TEXTES_ENTREPRISES as T } from "../textes-v10/entreprises";
import { BoutonDeclarer } from "./BoutonDeclarer";

export function DeclarerOuVoir({
  id,
  jeton,
  siret,
  denomination = "",
  disponibilite,
}: {
  id: string;
  jeton: string;
  siret: string | null | undefined;
  denomination?: string;
  disponibilite: Disponibilite | null;
}) {
  if (disponibilite === "deja_a_vous") {
    return (
      <a
        href={`/apporteur/dossier/${id}/${jeton}/entreprises`}
        className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
      >
        {T.voirMesDeclarations}
      </a>
    );
  }
  if (disponibilite !== "disponible" || !siret) return null;
  return <BoutonDeclarer id={id} jeton={jeton} siret={siret} denomination={denomination} />;
}
