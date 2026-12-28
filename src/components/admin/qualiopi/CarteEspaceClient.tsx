/** Carte « Espace client » de l'écran Interrupteurs (ADR 0086), à part des lots Qualiopi. */
import type { ComponentProps } from "react";

import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminCard } from "@/components/admin/ui/AdminCard";
import type { EtatEspaceClient } from "@/server/espace-client/interrupteur";

import { EspaceClientSelecteur } from "./EspaceClientSelecteur";

interface Props extends Omit<ComponentProps<typeof EspaceClientSelecteur>, "etat"> {
  /** `illisible` : l'état n'a pas pu être lu ; l'espace est alors fermé, comme éteint. */
  etat: EtatEspaceClient | "illisible";
}

export function CarteEspaceClient({ etat, action, desactive }: Props) {
  const lu = etat === "illisible" ? "eteint" : etat;
  return (
    <AdminCard as="section" className="mt-[var(--space-admin-5,12px)]">
      <div className="flex flex-wrap items-start justify-between gap-[var(--space-admin-5,12px)]">
        <div className="max-w-prose">
          <h2 className="font-semibold">
            Espace client{" "}
            <AdminBadge tone={lu === "ouvert" ? "success" : lu === "essai" ? "warning" : "neutral"}>
              {lu === "ouvert" ? "Ouvert" : lu === "essai" ? "Essai" : "Éteint"}
            </AdminBadge>
          </h2>
          <ul className="admin-meta-small mt-[var(--space-admin-2)] list-disc pl-5">
            <li>
              <strong>Éteint</strong> : personne n&apos;entre.
            </li>
            <li>
              <strong>Essai</strong> : seulement les fiches de test internes, jamais un vrai client.
            </li>
            <li>
              <strong>Ouvert</strong> : les personnes invitées depuis la fiche d&apos;un client
              peuvent entrer. Ouvrir n&apos;invite personne tout seul.
            </li>
          </ul>
          <p className="admin-meta-small mt-[var(--space-admin-2)]">
            Revenir à « Éteint » ferme l&apos;entrée tout de suite. Chaque changement est inscrit au
            journal d&apos;activité.
          </p>
          {etat === "illisible" ? (
            <p role="alert" className="admin-meta-small">
              L&apos;état n&apos;a pas pu être lu. Tant que c&apos;est le cas, personne
              n&apos;entre. Rechargez la page avant de changer quoi que ce soit.
            </p>
          ) : null}
          {desactive ? (
            <p role="note" className="admin-meta-small">
              <strong>Lecture seule.</strong> Seul un administrateur peut changer cet état.
            </p>
          ) : null}
        </div>
        <EspaceClientSelecteur
          etat={lu}
          action={action}
          desactive={desactive || etat === "illisible"}
        />
      </div>
    </AdminCard>
  );
}
