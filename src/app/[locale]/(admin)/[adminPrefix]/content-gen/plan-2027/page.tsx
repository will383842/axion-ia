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
import { GENERATION_JOUR_DEFAUT } from "@/server/content-gen/plafonds-console";
import {
  BORNES_BUDGET_JOUR_USD,
  BORNES_PLAFOND_GENERAL,
  PLAN_PAR_JOUR,
} from "@/server/content-gen/plan-365/reglages-console";
import {
  BoutonArticleTest,
  BoutonSuspensionPlan,
  ChaineConsole,
  InterrupteurPlan,
  PlafondsPlan,
} from "./ReglagesPlan2027";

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
          serveur : {!e.serveur.connu ? "inconnu" : e.coupeCircuitEnvAllume ? "armé" : "non armé"}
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
        <h2>Dernier passage et budget</h2>
        <ul>
          <li>
            Dernière issue :{" "}
            {e.derniereIssue
              ? `${e.derniereIssue.issue}${e.derniereIssue.id ? ` (${e.derniereIssue.id})` : ""} le ${e.derniereIssue.heure}${e.derniereIssue.detail ? ` — ${e.derniereIssue.detail}` : ""}`
              : "aucun passage enregistré"}
          </li>
          <li>Reportés par la chaîne : {e.reportes}</li>
          <li>Suspendus à la main : {e.suspendus}</li>
          <li>
            Budget restant :{" "}
            {e.budgetRestant === null
              ? "illisible"
              : e.budgetRestant === "non_applicable"
                ? "ne s'applique pas (hors Claude)"
                : `${e.budgetRestant.resteJourUsd} $ aujourd'hui, ${e.budgetRestant.resteMoisUsd} $ ce mois`}
          </li>
        </ul>
      </AdminCard>

      <AdminCard>
        <h2>Plafonds</h2>
        <PlafondsPlan
          parJour={e.plafonds.planParJour.valeur}
          generation={e.plafonds.generation.saisie ?? GENERATION_JOUR_DEFAUT}
          budgetUsd={e.plafonds.budgetUsd.saisie ?? e.plafonds.budgetUsd.applique}
          bornes={{
            parJour: PLAN_PAR_JOUR,
            generation: BORNES_PLAFOND_GENERAL,
            budgetUsd: BORNES_BUDGET_JOUR_USD,
          }}
          peutEcrire={peutEcrire}
        />
        <h3>Plafond effectif du plan : {e.plafondEffectif.effectif} par jour</h3>
        <p role="status">
          {e.plafondEffectif.bridePar.length > 0
            ? `Bridé par : ${e.plafondEffectif.bridePar.join(", ")}.`
            : "Aucune limite ne bride le plan."}
        </p>
        <ul>
          {e.plafondEffectif.limites.map((l) => (
            <li key={l.nom}>
              {l.nom} : {l.valeur === null ? "ne s'applique pas" : l.valeur}
              {l.bride ? " ← BRIDE" : ""} — {l.detail}
            </li>
          ))}
        </ul>
        <p className="admin-meta-block">
          Nombre par jour du plan : {e.plafonds.planParJour.valeur} (origine :{" "}
          {e.origineParJour === "console"
            ? "console, lu en base"
            : e.origineParJour === "environnement"
              ? "variable d'environnement CONTENT_PLAN_365_PAR_JOUR, en repli"
              : "défaut"}
          ; 20 au plus, imposé par le code).
        </p>
        {e.parJourEnvIgnore !== null ? (
          <p role="alert" className="text-[color:var(--color-admin-destructive)]">
            CONTENT_PLAN_365_PAR_JOUR vaut « {e.parJourEnvIgnore} » : hors bornes (
            {PLAN_PAR_JOUR.min} à {PLAN_PAR_JOUR.max}), la valeur est ignorée.
          </p>
        ) : null}
        <ul>
          <li>
            Plafond général de génération, valeur saisie :{" "}
            {e.plafonds.generation.saisie ?? `non réglée (défaut ${GENERATION_JOUR_DEFAUT})`} ;
            appliquée aux campagnes : {e.plafonds.generation.appliquee ?? "—"} par jour, bridé par{" "}
            {e.plafonds.generation.brideur}.
          </li>
          <li>
            Budget par jour, valeur saisie :{" "}
            {e.plafonds.budgetUsd.saisie === null
              ? "non réglée"
              : `${e.plafonds.budgetUsd.saisie} $`}{" "}
            ; appliqué : {e.plafonds.budgetUsd.applique} $, d&apos;après{" "}
            {e.plafonds.budgetUsd.brideur}.
          </li>
        </ul>
        <h3>Lecture seule (non modifiable ici)</h3>
        <ul>
          <li>
            Relecture obligatoire : {e.lectureSeule.relectureObligatoire ? "active" : "levée"}
            {e.lectureSeule.relectureObligatoire
              ? ` — au plus ${e.lectureSeule.articlesMaxJourSousRelecture} articles par jour pour les campagnes${
                  e.lectureSeule.publicationAutoAllumee
                    ? " ; ne bride pas le plan (publication automatique du plan allumée)"
                    : ""
                }. Aucun titre ne part sans l'accord d'une personne.`
              : "."}
          </li>
          <li>
            {e.lectureSeule.drapeauPublicationAuto} :{" "}
            {!e.serveur.connu
              ? "inconnu"
              : e.lectureSeule.publicationAutoAllumee
                ? "allumé"
                : "éteint"}{" "}
            (réglage du serveur).
          </li>
        </ul>
      </AdminCard>

      <AdminCard>
        <h2>Chaîne éditoriale</h2>
        <p role="status">
          Voie suivie : {e.voie.voie === "chaine" ? "chaîne" : "ancien générateur"}.{" "}
          {e.voie.message}
        </p>
        <p className="admin-meta-block">
          Interrupteur de la chaîne dans la console : {e.chaine.reglage.actif ? "allumé" : "éteint"}{" "}
          · voie API : {e.chaine.contenusApiParJour} contenu(x) par jour.
        </p>
        <ChaineConsole
          actif={e.chaine.reglage.actif}
          contenusApiParJour={e.chaine.contenusApiParJour}
          bornes={e.chaine.bornes}
          peutEcrire={peutEcrire}
        />
      </AdminCard>

      <AdminCard>
        <h2>Retour arrière</h2>
        <p>
          Retire de la file les jobs du plan 2027 qui n&apos;ont pas encore démarré. Les jobs hors
          plan et ceux déjà en cours ne sont pas touchés. Une confirmation est demandée ; rien ne
          s&apos;exécute au chargement de la page. La suspension n&apos;éteint pas le plan :
          éteignez aussi le plan (interrupteur plus haut), sinon il remet de nouveaux jobs en file.
          Réservé au super administrateur.
        </p>
        <BoutonSuspensionPlan peutEcrire={peutEcrire} />
      </AdminCard>

      <AdminCard>
        <h2>Article test</h2>
        <p>
          Un seul titre (le premier titre prioritaire encore sans job), jamais publié : il reste en
          brouillon pour relecture. Il ne prend ni place du plan ni place de la voie API. Réservé au
          super administrateur. Tant que l&apos;essai est en attente de relecture, son titre est
          retiré du plan (il n&apos;y sera pas écrit une seconde fois). L&apos;essai passe par la
          chaîne éditoriale 2027 quand elle est allumée (interrupteurs du serveur et de la console),
          sinon par l&apos;ancien générateur ; dans les deux cas il reste un brouillon et n&apos;est
          jamais publié. Un essai échoué ou annulé peut être relancé.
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
        <div
          className="admin-table-wrapper overflow-x-auto"
          role="region"
          aria-label="File des titres"
          tabIndex={0}
        >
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
        </div>
      </AdminCard>
    </AdminPageShell>
  );
}
