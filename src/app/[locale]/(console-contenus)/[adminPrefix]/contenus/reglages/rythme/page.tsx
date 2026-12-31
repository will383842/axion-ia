// Réglages › Rythme : articles par jour, budget, limites et sujets bloqués. Les interrupteurs, l'essai
// et la suspension ne sont PAS ici. Lecture en panne : « indisponible », jamais 0.

import { auth } from "@/auth";
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { lienConsole } from "@/features/console-contenus/liens";
import { Bloques } from "@/features/console-contenus/reglages/rythme/Bloques";
import { budgetDuMois } from "@/features/console-contenus/reglages/rythme/budget";
import { Limites } from "@/features/console-contenus/reglages/rythme/Limites";
import "@/features/console-contenus/reglages/rythme/rythme.css";
import { montantUsd } from "@/lib/montant-usd";
import { getCostsStats } from "@/server/actions/content-gen/geo";
import { getEcranPlan2027 } from "@/server/actions/content-gen/plan-2027-console";
import { getParJourPlan365, getVuePlan365 } from "@/server/actions/content-gen/plan-365";
import { GENERATION_JOUR_DEFAUT } from "@/server/content-gen/plafonds-console";
import {
  BORNES_BUDGET_JOUR_USD,
  BORNES_PLAFOND_GENERAL,
  PLAN_PAR_JOUR,
} from "@/server/content-gen/plan-365/reglages-console";

export const dynamic = "force-dynamic";

/** « Publication par jour (MAX_PUBLISH_PER_DAY) » → sans la parenthèse technique. */
const nomClair = (nom: string) => nom.replace(/\s*\([^)]*\)/g, "");

export default async function PageRythme({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams?: Promise<{ remis?: string | undefined; erreur?: string | undefined }>;
}) {
  const { adminPrefix } = await params;
  const sp = (await searchParams) ?? {};
  const session = (await auth().catch(() => null)) as { user?: { role?: string | null } } | null;
  const role = session?.user?.role ?? "";
  const voitArgent = role === "super_admin" || role === "admin";
  const equipe = voitArgent || role === "editor";

  const [parJour, couts, ecran, vue] = await Promise.all([
    getParJourPlan365().catch(() => null),
    voitArgent ? getCostsStats().catch(() => null) : Promise.resolve(null),
    getEcranPlan2027().catch(() => null),
    getVuePlan365().catch(() => null),
  ]);
  const budget = couts ? budgetDuMois(couts) : null;

  return (
    <Cadre adminPrefix={adminPrefix} actif="reglages">
      <a className="cc-ryt-retour" href={lienConsole(adminPrefix, "reglages")}>
        ← Réglages
      </a>
      <h1>
        Le <em>rythme</em>
      </h1>
      <p className="cc-date">Combien on écrit, et combien cela coûte.</p>
      {sp.remis ? (
        <p role="status" className="cc-tag cc-vert">
          Sujet remis en jeu : il sera repris bientôt.
        </p>
      ) : null}
      {sp.erreur ? (
        <p role="alert" className="cc-tag cc-framb">
          {sp.erreur.slice(0, 200)}
        </p>
      ) : null}

      <div className="cc-chiffres">
        <section className="cc-carte" aria-labelledby="ryt-jour-titre">
          <h2 id="ryt-jour-titre">Articles par jour</h2>
          <span className="cc-ryt-gros">{parJour ?? "indisponible"}</span>
        </section>
        {voitArgent ? (
          <section className="cc-carte" aria-labelledby="ryt-mois-titre">
            <h2 id="ryt-mois-titre">Budget du mois</h2>
            {budget === null ? (
              <span>indisponible</span>
            ) : (
              <>
                <span className="cc-ryt-gros">{montantUsd(budget.depense)}</span>
                <span className="cc-info">
                  {budget.plafond === null
                    ? "Aucun plafond mensuel réglé."
                    : `sur ${montantUsd(budget.plafond)} de plafond (${budget.pourcent} %)`}
                </span>
                {budget.pourcent !== null ? (
                  <span className="cc-barre cc-ryt-jauge" aria-hidden="true">
                    <i style={{ width: `${Math.min(100, budget.pourcent)}%` }} />
                  </span>
                ) : null}
              </>
            )}
          </section>
        ) : null}
      </div>

      <section className="cc-carte cc-ryt-bloc" aria-labelledby="ryt-limites-titre">
        <h2 id="ryt-limites-titre">Les limites du jour</h2>
        {ecran === null ? (
          <span>indisponible</span>
        ) : (
          <>
            <span>
              Aujourd’hui : <strong>{ecran.plafondEffectif.effectif}</strong> sujets du plan au plus
              {ecran.plafondEffectif.bridePar.length > 0
                ? ` (limité par : ${ecran.plafondEffectif.bridePar.map(nomClair).join(", ")})`
                : ""}
              .
            </span>
            {voitArgent ? (
              <span className="cc-info">
                Budget par jour appliqué : {montantUsd(ecran.plafonds.budgetUsd.applique)}
              </span>
            ) : null}
            {role === "super_admin" ? (
              <Limites
                valeurs={{
                  parJour: ecran.plafonds.planParJour.valeur,
                  generation: ecran.plafonds.generation.saisie ?? GENERATION_JOUR_DEFAUT,
                  budgetUsd: ecran.plafonds.budgetUsd.saisie ?? ecran.plafonds.budgetUsd.applique,
                  bornes: {
                    parJour: PLAN_PAR_JOUR,
                    generation: BORNES_PLAFOND_GENERAL,
                    budgetUsd: BORNES_BUDGET_JOUR_USD,
                  },
                }}
              />
            ) : (
              <span className="cc-info">
                Seul le super administrateur peut changer les limites.
              </span>
            )}
          </>
        )}
      </section>

      <section className="cc-ryt-bloc" aria-labelledby="ryt-bloques-titre">
        <h2 id="ryt-bloques-titre">
          Sujets <em>bloqués</em>
        </h2>
        {!equipe ? (
          <p>Réservé à l’équipe.</p>
        ) : vue === null ? (
          <p>indisponible</p>
        ) : (
          <Bloques lignes={vue.bloques} peutRemettre={equipe} />
        )}
      </section>
    </Cadre>
  );
}
