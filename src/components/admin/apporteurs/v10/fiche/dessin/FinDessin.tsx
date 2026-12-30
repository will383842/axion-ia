/**
 * Nouveau dessin de la console (lot 6-H6), onglet « Fin de contrat » : trois repères (reprendre une
 * somme, mettre fin au contrat, effacer le dossier) au-dessus des blocs actuels, qui gardent leurs
 * formulaires et leurs confirmations. Un geste impossible est dit, sans lien. Composant serveur.
 */
import { CircleStop, Lock, Undo2, type LucideIcon } from "lucide-react";

import { precisionDernierJour } from "@/features/apporteurs-reseau/preavis-textes";
import { AdminBadge } from "@/components/admin/ui";
import { Carte } from "@/components/admin/ui/console";

export interface PropsFinDessin {
  nombreVersees: number;
  signe: boolean;
  /** Résilié, effet passé : rien à résilier, mais un contrat a bien existé. */
  contratTermine: boolean;
  /** Résiliation déjà notifiée : date d'effet formatée. */
  effetNotifie: string | null;
  /** Dernier jour du contrat, pour le dire avec la date d'effet. */
  dernierJour?: string | undefined;
  effaceLe: string | null;
  /** `null` : effacement permis ; sinon la raison pour laquelle il ne l'est pas. */
  refusSuppression: string | null;
  finDeContrat: React.ReactNode;
  place: React.ReactNode;
}

function Repere({
  icone: Icone,
  titre,
  mot,
  lien,
}: {
  icone: LucideIcon;
  titre: string;
  mot: string;
  /** Ancre et libellé ; absent quand le geste est impossible. */
  lien?: { href: string; mot: string } | null;
}) {
  return (
    <Carte className="flex flex-col gap-3">
      <span
        aria-hidden="true"
        className={`flex h-12 w-12 items-center justify-center rounded-[var(--radius-admin-md)] ${
          lien
            ? "bg-[color:var(--cd-brique-doux)] text-[color:var(--cd-brique-fonce)]"
            : "bg-[color:var(--cd-sable)]"
        }`}
      >
        <Icone size={24} />
      </span>
      <h2 className="leading-tight">{titre}</h2>
      <p className="doux">{mot}</p>
      <div className="mt-auto">
        {lien ? (
          <a href={lien.href} className="admin-button-ghost">
            {lien.mot}
          </a>
        ) : (
          <AdminBadge>Impossible</AdminBadge>
        )}
      </div>
    </Carte>
  );
}

export function FinDessin(p: PropsFinDessin): React.ReactElement {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Repere
          icone={Undo2}
          titre="Reprendre une somme"
          mot={
            p.nombreVersees > 0
              ? "Après un avoir ou un remboursement."
              : "Aucune commission versée."
          }
          lien={p.nombreVersees > 0 ? { href: "#fin-de-contrat", mot: "Voir la reprise" } : null}
        />
        <Repere
          icone={CircleStop}
          titre="Mettre fin au contrat"
          mot={
            p.effetNotifie
              ? `Résiliation notifiée, effet le ${p.effetNotifie}. ${precisionDernierJour(p.dernierJour, p.effetNotifie)}`.trim()
              : p.signe
                ? "Résiliation du contrat."
                : p.contratTermine
                  ? "Contrat déjà terminé."
                  : "Aucun contrat en cours."
          }
          lien={p.signe ? { href: "#resiliation", mot: "Voir la résiliation" } : null}
        />
        <Repere
          icone={Lock}
          titre="Effacer le dossier"
          mot={
            p.effaceLe
              ? `Dossier effacé le ${p.effaceLe}.`
              : (p.refusSuppression ?? "Cette action ne peut pas être annulée.")
          }
          lien={
            p.effaceLe || p.refusSuppression
              ? null
              : { href: "#place-dans-le-reseau", mot: "Voir l'effacement" }
          }
        />
      </div>
      <div id="fin-de-contrat" className="scroll-mt-4">
        {p.finDeContrat}
      </div>
      <div id="place-dans-le-reseau" className="scroll-mt-4">
        {p.place}
      </div>
    </div>
  );
}
