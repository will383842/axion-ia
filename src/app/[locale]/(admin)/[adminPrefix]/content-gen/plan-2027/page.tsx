/**
 * Content Generator — Écran « Plan 2027 » : allumer/éteindre le plan, régler les trois plafonds,
 * voir la file des titres (lecture seule) et lancer UN article test en brouillon.
 * Éteint par défaut ; CONTENT_PLAN_365 reste le coupe-circuit du serveur (affiché ci-dessous).
 */

import { gardePage } from "@/server/auth/garde-page";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import { getEcranPlan2027 } from "@/server/actions/content-gen/plan-2027-console";
import { LIBELLE_ETAT_TITRE } from "@/server/content-gen/plan-365/file-titres";
import {
  BORNES_BUDGET_JOUR_USD,
  BORNES_PLAFOND_GENERAL,
  ID_ARTICLE_TEST_2027,
  PLAN_PAR_JOUR,
} from "@/server/content-gen/plan-365/reglages-console";
import { BoutonArticleTest, InterrupteurPlan, PlafondsPlan } from "./ReglagesPlan2027";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
}

export default async function Plan2027Page({ params }: PageProps): Promise<React.ReactElement> {
  const { adminPrefix } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  }
  const peutEcrire = acces.role === "super_admin";
  const e = await getEcranPlan2027();

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Plan 2027"
        description="Pilotage du plan de titres 2027 : interrupteur, plafonds, file des titres et article test. Éteint par défaut."
      />

      <AdminCard>
        <h2>État du plan</h2>
        <p role={e.etat.allume ? "status" : "alert"}>
          {e.etat.allume
            ? "ALLUMÉ : la console est allumée et le coupe-circuit du serveur (CONTENT_PLAN_365) est armé."
            : e.etat.message}
        </p>
        <p className="admin-meta-block">
          Interrupteur de la console : {e.reglages.allume ? "allumé" : "éteint"} · coupe-circuit du
          serveur : {e.coupeCircuitEnvAllume ? "armé" : "non armé"}
        </p>
        <InterrupteurPlan allume={e.reglages.allume} peutEcrire={peutEcrire} />
        {e.reglages.journal.length > 0 ? (
          <>
            <h3>Journal des changements</h3>
            <ul>
              {e.reglages.journal.map((j) => (
                <li key={`${j.quand}-${j.action}`}>
                  {j.quand} · {j.qui} · {j.detail}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </AdminCard>

      <AdminCard>
        <h2>Plafonds</h2>
        <PlafondsPlan
          parJour={e.plafonds.planParJour.valeur}
          generation={e.plafonds.generation.appliquee ?? e.plafonds.generation.saisie ?? 20}
          budgetUsd={e.plafonds.budgetUsd.applique}
          bornes={{
            parJour: PLAN_PAR_JOUR,
            generation: BORNES_PLAFOND_GENERAL,
            budgetUsd: BORNES_BUDGET_JOUR_USD,
          }}
          peutEcrire={peutEcrire}
        />
        <ul>
          <li>
            Sujets du plan par jour : {e.plafonds.planParJour.valeur} (plafond de 20 imposé par le
            code).
          </li>
          <li>
            Plafond général de génération : {e.plafonds.generation.appliquee ?? "—"} par jour, bridé
            par {e.plafonds.generation.brideur}.
          </li>
          <li>
            Budget par jour : {e.plafonds.budgetUsd.applique} $, d&apos;après{" "}
            {e.plafonds.budgetUsd.brideur}.
          </li>
        </ul>
        <h3>Lecture seule (non modifiable ici)</h3>
        <ul>
          <li>
            Relecture obligatoire : {e.lectureSeule.relectureObligatoire ? "active" : "levée"}
            {e.lectureSeule.relectureObligatoire
              ? ` — au plus ${e.lectureSeule.articlesMaxJourSousRelecture} articles par jour.`
              : "."}
          </li>
          <li>
            {e.lectureSeule.drapeauPublicationAuto} :{" "}
            {e.lectureSeule.publicationAutoAllumee ? "allumé" : "éteint"} (réglage du serveur).
          </li>
        </ul>
      </AdminCard>

      <AdminCard>
        <h2>Article test</h2>
        <p>
          Un seul titre ({ID_ARTICLE_TEST_2027}), jamais publié : il reste en brouillon pour
          relecture. Réservé au super administrateur.
          {e.essai.statut ? ` Dernier état : ${e.essai.statut}.` : ""}
        </p>
        <BoutonArticleTest peutEcrire={peutEcrire} enCours={e.essai.enCours} />
      </AdminCard>

      <AdminCard>
        <h2>{`File des titres (${e.file.length})`}</h2>
        <p className="admin-meta-block">
          {Object.entries(e.comptes)
            .map(([k, v]) => `${LIBELLE_ETAT_TITRE[k as keyof typeof LIBELLE_ETAT_TITRE]} : ${v}`)
            .join(" · ")}
        </p>
        <table>
          <thead>
            <tr>
              <th scope="col">N°</th>
              <th scope="col">Jour cible</th>
              <th scope="col">Type</th>
              <th scope="col">Titre</th>
              <th scope="col">État</th>
            </tr>
          </thead>
          <tbody>
            {e.file.map((l) => (
              <tr key={l.id}>
                <td>{l.id}</td>
                <td>{l.jourCible}</td>
                <td>{l.modele}</td>
                <td>{l.question}</td>
                <td>
                  {LIBELLE_ETAT_TITRE[l.etat]}
                  {l.detail ? ` — ${l.detail}` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </AdminPageShell>
  );
}
