// « À faire » : ce qui revient à Williams, et ce qu'on attend des sites.

import { CalendarDays } from "lucide-react";

import { Carte, FeuilleDate } from "@/components/admin/ui/console";
import { LienExterne } from "./FicheSite";
import { ecartJours, ecrireJour, feuille, motEcheance, type Geste } from "./gestes";
import { accorder } from "./mots";

const VISIBLES = 5;

function Ligne({ geste, aujourdHui }: { geste: Geste; aujourdHui: string }) {
  const mot = motEcheance(geste.echeance, aujourdHui);
  return (
    <li className="flex gap-3 border-t border-[color:var(--cd-trait)] py-3">
      {geste.echeance ? (
        <span className="self-start">
          <FeuilleDate
            {...feuille(geste.echeance)}
            retard={ecartJours(aujourdHui, geste.echeance) < 0}
            dit={`Échéance : ${ecrireJour(geste.echeance)}`}
          />
        </span>
      ) : (
        <span className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-[var(--radius-admin-md)] bg-[color:var(--cd-sable)]">
          <CalendarDays size={22} aria-hidden="true" />
        </span>
      )}
      <div className="flex-1 text-[15px] [overflow-wrap:anywhere]">
        <p className="text-[16px] font-bold">{geste.nom}</p>
        <p>{geste.phrase}</p>
        <p className="doux">{mot}</p>
        <LienExterne href={geste.lien} suite={`de ${geste.nom}`}>
          {geste.surCompte ? "Mon compte" : "Ouvrir le site"}
        </LienExterne>
      </div>
    </li>
  );
}

function Colonne({
  titre,
  lisere,
  gestes,
  vide,
  aujourdHui,
}: {
  titre: string;
  lisere: "brique" | "ambre";
  gestes: Geste[];
  vide: string;
  aujourdHui: string;
}) {
  const lignes = (liste: Geste[]) => (
    <ul>
      {liste.map((geste) => (
        <Ligne key={geste.cle} geste={geste} aujourdHui={aujourdHui} />
      ))}
    </ul>
  );
  const autres = gestes.slice(VISIBLES);
  return (
    <Carte comme="div" lisere={lisere}>
      <h3 className="mb-2 flex justify-between gap-3 text-[18px] font-bold">
        <span>{titre}</span>
        <span>{gestes.length}</span>
      </h3>
      {gestes.length === 0 ? <p className="doux">{vide}</p> : lignes(gestes.slice(0, VISIBLES))}
      {autres.length > 0 ? (
        <details>
          <summary className="py-[11px] text-[15px] leading-[22px] font-semibold">
            {accorder(autres.length, "Voir l'autre", `Voir les ${autres.length} autres`)}
          </summary>
          {lignes(autres)}
        </details>
      ) : null}
    </Carte>
  );
}

export function AFaire({
  williams,
  site,
  equipe,
  aujourdHui,
}: {
  williams: Geste[];
  site: Geste[];
  equipe: number;
  aujourdHui: string;
}): React.ReactElement {
  return (
    <section aria-labelledby="bl-a-faire" className="flex flex-col gap-3">
      <h2 id="bl-a-faire">À faire</h2>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Colonne
          titre="C'est à vous"
          lisere="brique"
          gestes={williams}
          vide="Rien à faire de votre côté."
          aujourdHui={aujourdHui}
        />
        <Colonne
          titre="On attend le site"
          lisere="ambre"
          gestes={site}
          vide="Aucune réponse attendue."
          aujourdHui={aujourdHui}
        />
      </div>
      {equipe > 0 ? (
        <p className="doux">
          {`${equipe} ${accorder(equipe, "geste est fait", "gestes sont faits")} par l'équipe.`}
        </p>
      ) : null}
    </section>
  );
}
