import type { ReactNode } from "react";

import type { EntrepriseAnnuaire } from "@/features/apporteurs-reseau/annuaire/format";
import type { Disponibilite } from "@/features/apporteurs-reseau/verifier-disponibilite";
import { nomDepartementSansArticle } from "@/lib/equipe/departements";

import { Carte } from "../blocs/Carte";
import { Icone, type NomIcone } from "../icones";
import { libelleEffectif } from "./effectif";
import { TEXTES_TROUVER as T } from "./textes";

const ETATS: Record<Disponibilite, { classe: string; icone: NomIcone }> = {
  disponible: {
    classe: "bg-[var(--color-pep-vert-soft)] text-[var(--color-pep-vert)]",
    icone: "coche",
  },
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

/** Une carte : le nom, « métier · ville », les personnes quand elles sont connues, l'état, les gestes. */
export function CarteResultat({
  entreprise,
  disponibilite,
  actions,
}: {
  entreprise: EntrepriseAnnuaire;
  disponibilite: Disponibilite | null;
  actions: ReactNode;
}) {
  const ligne = [activiteDe(entreprise), entreprise.commune].filter(Boolean).join(" · ");
  const personnes = libelleEffectif(entreprise.trancheEffectif);
  return (
    <Carte className="flex h-full flex-col [overflow-wrap:anywhere]">
      <h3 className="text-fg text-[20px] leading-tight font-bold">{entreprise.denomination}</h3>
      {ligne ? <p className="text-fg-soft mt-1 text-[18px]">{ligne}</p> : null}
      {personnes ? <p className="text-fg-soft text-[18px]">{personnes}</p> : null}
      <div>
        <Etat valeur={disponibilite} />
      </div>
      {actions}
    </Carte>
  );
}
