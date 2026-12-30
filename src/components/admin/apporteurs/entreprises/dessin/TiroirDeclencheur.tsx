"use client";
// use-client: ouvre le tiroir au clic et le referme quand la page annonce la réussite d'un geste.

import { ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";

import { Tiroir } from "@/components/admin/ui/console/Tiroir";

import { useConfirmation } from "../ConfirmationReponse";

type Declencheur =
  | {
      type: "bouton";
      libelle: React.ReactNode;
      variante?: "principal" | "secondaire" | "discret";
      plein?: boolean;
      nom?: string;
    }
  | {
      type: "ligne";
      debut?: React.ReactNode;
      titre: React.ReactNode;
      sous?: React.ReactNode;
      bout?: React.ReactNode;
    };

const CLASSE = {
  principal: "admin-button",
  secondaire: "admin-button-secondary",
  discret: "admin-button-ghost",
} as const;

export function TiroirDeclencheur({
  declencheur,
  titre,
  retour = null,
  children,
}: {
  declencheur: Declencheur;
  titre: React.ReactNode;
  /**
   * Message de la page après une redirection. Il est écrit SOUS la fenêtre modale : son arrivée la
   * ferme. Objet neuf à chaque réponse du serveur, donc deux refus identiques se voient aussi.
   */
  retour?: { message: string } | null;
  children: React.ReactNode;
}): React.ReactElement {
  const [ouvert, setOuvert] = useState(false);
  // Le contenu n'est monté qu'au premier clic, puis gardé : un texte commencé n'est pas perdu.
  const [monte, setMonte] = useState(false);
  const version = useConfirmation()?.version ?? 0;
  const [versionVue, setVersionVue] = useState(version);
  const [aMontrer, setAMontrer] = useState(false);
  const [retourVu, setRetourVu] = useState(retour);
  // Après une réussite, le contenu repart neuf : un formulaire vidé ne laisse pas un tiroir vide.
  const [passage, setPassage] = useState(0);
  if (retourVu !== retour) {
    setRetourVu(retour);
    if (retour && ouvert) setOuvert(false);
  }
  if (versionVue !== version) {
    setVersionVue(version);
    if (ouvert) {
      setOuvert(false);
      setPassage((n) => n + 1);
      setAMontrer(true);
    }
  }
  // Fenêtre modale fermée : le message de la page redevient lisible et reçoit le focus.
  useEffect(() => {
    if (!aMontrer) return;
    const t = setTimeout(() => {
      document.querySelector<HTMLElement>('p[role="status"][tabindex="-1"]')?.focus();
      setAMontrer(false);
    }, 0);
    return () => clearTimeout(t);
  }, [aMontrer]);

  const ouvrir = () => {
    setMonte(true);
    setOuvert(true);
  };
  const tiroir = (
    <Tiroir titre={titre} ouvert={ouvert} fermer={() => setOuvert(false)}>
      {monte ? (
        <div key={passage} className="flex flex-col gap-4">
          {children}
        </div>
      ) : null}
    </Tiroir>
  );

  // La ligne porte son tiroir dans le même `<li>` : une liste ne contient que des `<li>`.
  if (declencheur.type === "ligne") {
    return (
      <li>
        <button
          type="button"
          onClick={ouvrir}
          className="flex min-h-[64px] w-full flex-wrap items-center gap-3 px-4 py-2 text-left hover:bg-[color:var(--cd-ivoire)] sm:px-5"
        >
          {declencheur.debut}
          <span className="flex-[1_1_12rem] [overflow-wrap:anywhere]">
            <span className="block text-[16px] leading-tight font-semibold">
              {declencheur.titre}
            </span>
            {declencheur.sous ? (
              <span className="block text-[15px] text-[color:var(--cd-doux)]">
                {declencheur.sous}
              </span>
            ) : null}
          </span>
          {declencheur.bout}
          <ChevronRight
            size={18}
            aria-hidden="true"
            className="shrink-0 text-[color:var(--cd-controle)]"
          />
        </button>
        {tiroir}
      </li>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={ouvrir}
        {...(declencheur.nom ? { "aria-label": declencheur.nom } : {})}
        className={`${CLASSE[declencheur.variante ?? "secondaire"]} min-h-[48px] justify-center ${declencheur.plein ? "w-full" : ""}`}
      >
        {declencheur.libelle}
      </button>
      {tiroir}
    </>
  );
}
