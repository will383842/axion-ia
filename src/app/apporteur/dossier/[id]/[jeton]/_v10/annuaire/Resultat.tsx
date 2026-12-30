import type { ReactNode } from "react";

import type { EntrepriseAnnuaire } from "@/features/apporteurs-reseau/annuaire/format";
import type { Disponibilite } from "@/features/apporteurs-reseau/verifier-disponibilite";
import { nomDepartementSansArticle } from "@/lib/equipe/departements";

import { Carte } from "../blocs/Carte";
import { Facade } from "../blocs/dessins";
import { initiales } from "../blocs/PastilleInitiales";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_TROUVER as T } from "./textes";

const ETATS: Record<Disponibilite, { classe: string; icone: NomIcone }> = {
  disponible: { classe: "bg-terracotta/10 text-terracotta-deep", icone: "coche" },
  non_disponible: { classe: "bg-sand text-fg", icone: "cadenas" },
  deja_a_vous: { classe: "border-fg text-fg border-2", icone: "fiche" },
};

/** `null` (l'annuaire ne sait rien de l'établissement) : rien n'est affirmé. */
export function Etat({ valeur }: { valeur: Disponibilite | null }) {
  if (!valeur) return null;
  const { classe, icone } = ETATS[valeur];
  return (
    <p
      className={`mt-2 inline-flex items-center gap-2 rounded-full px-4 py-1 text-[18px] font-bold ${classe}`}
    >
      <Icone nom={icone} taille={22} />
      {T.disponibilite[valeur]}
    </p>
  );
}

export const activiteDe = (e: EntrepriseAnnuaire) => e.secteurLibelle ?? e.nafLibelle;
export const departementDe = (e: EntrepriseAnnuaire) =>
  nomDepartementSansArticle(e.departement) ?? e.departement;

export function CarteResultat({
  entreprise,
  disponibilite,
  actions,
}: {
  entreprise: EntrepriseAnnuaire;
  disponibilite: Disponibilite | null;
  actions: ReactNode;
}) {
  const ligne = [activiteDe(entreprise), entreprise.commune, departementDe(entreprise)]
    .filter(Boolean)
    .join(" · ");
  return (
    <Carte className="[overflow-wrap:anywhere]">
      <div className="flex items-start gap-3">
        <span className="shrink-0 max-[379px]:hidden">
          <Facade
            initiales={initiales(entreprise.denomination)}
            ton={
              disponibilite === "disponible"
                ? "vert"
                : disponibilite === "deja_a_vous"
                  ? "brique"
                  : "neutre"
            }
          />
        </span>
        <div className="min-w-0">
          <h2 className="text-fg text-[20px] leading-tight font-bold">{entreprise.denomination}</h2>
          {entreprise.enseigne ? (
            <p className="text-fg-soft text-[18px]">{entreprise.enseigne}</p>
          ) : null}
          <p className="text-fg-soft mt-1 text-[18px]">{ligne}</p>
          <Etat valeur={disponibilite} />
        </div>
      </div>
      {actions}
    </Carte>
  );
}
