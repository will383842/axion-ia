/**
 * Content Generator — Écran « Chaîne éditoriale » (C14) et propositions de l'analyse
 * hebdomadaire (C15). Les vues restent en lecture seule ; seules les décisions sur les
 * propositions (appliquer / refuser / reporter / retour arrière) écrivent, sur validation humaine.
 * Un chiffre = un compte sur une table ; une source vide ou illisible = « indisponible ».
 */

import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import { LienVisibilite } from "@/components/admin/LienVisibilite";
import {
  deciderPropositionAction,
  getPropositionsSemaine,
  getSuiviChaine,
  getVueChaineEditoriale,
} from "@/server/actions/content-gen/chaine-editoriale";
import type { Source, VueChaine } from "@/server/content-gen/chaine/vue-console";
import type { SuiviChaine } from "@/server/content-gen/chaine/vue-job-io";
import type { PropositionVue } from "@/server/content-gen/chaine/analyse-hebdo/application-prisma";
import { montantUsd } from "@/lib/montant-usd";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
  searchParams: Promise<{
    onglet?: string;
    jours?: string;
    decision?: string;
    erreur?: string;
  }>;
}

const ONGLETS = [
  ["entonnoir", "Entonnoir"],
  ["en-cours", "En cours"],
  ["refus", "Raisons de refus"],
  ["cout", "Coût"],
  ["resultats", "Résultats"],
  ["propositions", "Propositions"],
] as const;
const PERIODES = [7, 30, 90] as const;

const pct = (x: number | null): string =>
  x === null ? "indisponible" : `${Math.round(x * 100)} %`;
const usd = (x: number | null): string => (x === null ? "indisponible" : montantUsd(x));

function Indispo({ s }: { s: Extract<Source<unknown>, { etat: "indisponible" }> }) {
  return <p className="admin-meta-block">Indisponible : {s.raison}</p>;
}

const LIBELLE_STATUT: Readonly<Record<string, string>> = {
  a_relire: "à relire",
  appliquee: "appliquée",
  refusee: "refusée",
  reportee: "reportée",
};

function BoutonDecision({
  proposition,
  decision,
  libelle,
  retour,
  variante,
}: {
  proposition: PropositionVue;
  decision: string;
  libelle: string;
  retour: string;
  variante?: string;
}): React.ReactElement {
  return (
    <form action={deciderPropositionAction} className="admin-inline-form">
      <input type="hidden" name="id" value={proposition.id} />
      <input type="hidden" name="decision" value={decision} />
      <input type="hidden" name="retour" value={retour} />
      <button type="submit" className={variante ?? "admin-button-ghost"}>
        {libelle}
      </button>
    </form>
  );
}

function Propositions({
  propositions,
  retour,
}: {
  propositions: ReadonlyArray<PropositionVue>;
  retour: string;
}): React.ReactElement {
  if (propositions.length === 0) {
    return (
      <p className="admin-meta-block">
        Aucune proposition : l&apos;analyse hebdomadaire n&apos;a pas encore tourné, ou la semaine
        ne contenait aucune matière.
      </p>
    );
  }
  return (
    <div
      className="admin-table-wrapper"
      tabIndex={0}
      role="region"
      aria-label="Tableau de la chaîne éditoriale 1"
    >
      <table className="admin-table">
        <thead>
          <tr>
            <th>Semaine</th>
            <th>Type</th>
            <th>Rôle / gabarit</th>
            <th>État</th>
            <th>Constat</th>
            <th>Changement exact</th>
            <th>Décision</th>
          </tr>
        </thead>
        <tbody>
          {propositions.map((p) => {
            const active = p.statut === "a_relire";
            const annulable = p.statut === "appliquee" && p.type === "prompt" && !p.retourArriere;
            return (
              <tr key={p.id}>
                <td>{p.semaine}</td>
                <td>{p.type}</td>
                <td>
                  {p.role ?? "—"}
                  {p.gabaritSlug ? ` · ${p.gabaritSlug}` : ""}
                </td>
                <td>{LIBELLE_STATUT[p.statut] ?? p.statut}</td>
                <td>
                  <p>{p.constat}</p>
                  <p className="admin-meta-block">Hypothèse : {p.hypothese}</p>
                  {p.effetAttendu ? (
                    <p className="admin-meta-block">Effet attendu : {p.effetAttendu}</p>
                  ) : null}
                  {p.risque ? <p className="admin-meta-block">Risque : {p.risque}</p> : null}
                  {p.critereEvaluation ? (
                    <p className="admin-meta-block">Critère : {p.critereEvaluation}</p>
                  ) : null}
                </td>
                <td>
                  <details>
                    <summary>Voir le changement</summary>
                    <pre className="admin-meta-block">{p.changement}</pre>
                  </details>
                </td>
                <td>
                  <div className="admin-actions-row">
                    {active ? (
                      <>
                        <BoutonDecision
                          proposition={p}
                          decision="appliquer"
                          libelle="Appliquer"
                          retour={retour}
                          variante="admin-button"
                        />
                        <BoutonDecision
                          proposition={p}
                          decision="refuser"
                          libelle="Refuser"
                          retour={retour}
                        />
                        <BoutonDecision
                          proposition={p}
                          decision="reporter"
                          libelle="Reporter"
                          retour={retour}
                        />
                      </>
                    ) : null}
                    {annulable ? (
                      <BoutonDecision
                        proposition={p}
                        decision="retour-arriere"
                        libelle="Retour arrière"
                        retour={retour}
                        variante="admin-button-secondary"
                      />
                    ) : null}
                    {!active && !annulable ? (
                      <span className="admin-meta-block">
                        {p.decidePar ? `Décidé par ${p.decidePar}` : "Aucune action"}
                      </span>
                    ) : null}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Alarme({ a }: { a: SuiviChaine["alarme"] }): React.ReactElement {
  if (a.niveau === "indisponible")
    return <p className="admin-meta-block">Taux de refus à la porte indisponible : {a.raison}</p>;
  if (a.niveau === "echantillon_faible") {
    return (
      <p className="admin-meta-block">
        Taux de refus à la porte : pas assez de contenus arrivés à la porte pour le calculer (
        {a.arrives}).
      </p>
    );
  }
  return (
    <p className="admin-meta-block" role={a.niveau === "alarme" ? "alert" : "status"}>
      {a.niveau === "alarme"
        ? "⚠ Taux de refus à la porte élevé : "
        : "Taux de refus à la porte : "}
      <strong>{pct(a.taux)}</strong> ({a.refuses} refusé(s) sur {a.arrives} contenu(s) arrivé(s) à
      la porte).
    </p>
  );
}

function EnCours({ suivi }: { suivi: SuiviChaine }): React.ReactElement {
  const s = suivi.enCours;
  return (
    <>
      <Alarme a={suivi.alarme} />
      {s.etat === "indisponible" ? (
        <Indispo s={s} />
      ) : s.valeur.length === 0 ? (
        <p className="admin-meta-block">Aucun contenu en cours dans la chaîne.</p>
      ) : (
        <div
          className="admin-table-wrapper"
          tabIndex={0}
          role="region"
          aria-label="Tableau de la chaîne éditoriale 2"
        >
          <table className="admin-table">
            <thead>
              <tr>
                <th>Contenu</th>
                <th>Voie</th>
                <th>État</th>
                <th>Depuis (min)</th>
              </tr>
            </thead>
            <tbody>
              {s.valeur.map((l) => (
                <tr key={l.id}>
                  <td>{l.titre}</td>
                  <td>{l.voie === "depot" ? "dépôt" : "API"}</td>
                  <td>{l.etat}</td>
                  <td>{l.depuisMinutes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function Contenu({
  vue,
  suivi,
  onglet,
  propositions,
  retour,
}: {
  vue: VueChaine;
  suivi: SuiviChaine | null;
  onglet: string;
  propositions: ReadonlyArray<PropositionVue>;
  retour: string;
}): React.ReactElement {
  if (onglet === "en-cours") {
    return suivi ? (
      <EnCours suivi={suivi} />
    ) : (
      <p className="admin-meta-block">Indisponible : lecture impossible.</p>
    );
  }
  if (onglet === "refus") {
    const s = vue.refus;
    if (s.etat === "indisponible") return <Indispo s={s} />;
    const r = s.valeur;
    return (
      <>
        <p className="admin-meta-block">
          {r.total} refus sur les 8 dernières semaines (machine et humains confondus).
        </p>
        <div
          className="admin-table-wrapper"
          tabIndex={0}
          role="region"
          aria-label="Tableau de la chaîne éditoriale 3"
        >
          <table className="admin-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Nombre</th>
              </tr>
            </thead>
            <tbody>
              {r.parCode.map((c) => (
                <tr key={c.code}>
                  <td>{c.code}</td>
                  <td>{c.nombre}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3 className="admin-h3">Par rôle</h3>
        <ul className="admin-meta-block">
          {r.parRole.map((x) => (
            <li key={x.role}>
              {x.role} : {x.nombre}
            </li>
          ))}
        </ul>
        <h3 className="admin-h3">Tendance (semaine commençant le)</h3>
        <ul className="admin-meta-block">
          {r.tendance.map((t) => (
            <li key={t.semaineDebut.toISOString()}>
              {t.semaineDebut.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })} :{" "}
              {t.nombre}
            </li>
          ))}
        </ul>
        <h3 className="admin-h3">Derniers refus</h3>
        <ul className="admin-meta-block">
          {r.exemples.map((x, i) => (
            <li key={i}>
              {x.createdAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })} · {x.role} ·{" "}
              {x.code}
              {x.jobId ? ` · job ${x.jobId}` : ""}
            </li>
          ))}
        </ul>
      </>
    );
  }
  if (onglet === "cout") {
    const s = vue.cout;
    if (s.etat === "indisponible") return <Indispo s={s} />;
    const c = s.valeur;
    return (
      <>
        <ul className="admin-meta-block">
          <li>
            Dépense attribuée à un rôle : <strong>{usd(c.totalUsd)}</strong>
          </li>
          <li>
            Par contenu publié : <strong>{usd(c.parPublieUsd)}</strong>
          </li>
          <li>
            Par contenu abandonné : <strong>{usd(c.parAbandonneUsd)}</strong>
          </li>
          <li>
            Plafonds jour et mois, réserve : réglage existant dans <em>Réglages › Fournisseurs</em>{" "}
            (aucun second réglage ici).
          </li>
        </ul>
        <div
          className="admin-table-wrapper"
          tabIndex={0}
          role="region"
          aria-label="Tableau de la chaîne éditoriale 4"
        >
          <table className="admin-table">
            <thead>
              <tr>
                <th>Rôle</th>
                <th>Dépense</th>
              </tr>
            </thead>
            <tbody>
              {c.parRole.map((x) => (
                <tr key={x.role}>
                  <td>{x.role}</td>
                  <td>{usd(x.usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  }
  if (onglet === "propositions") {
    return (
      <>
        <p className="admin-meta-block">
          Rien ne s&apos;applique seul : chaque proposition attend une décision humaine. Au plus un
          changement de prompt par rôle et deux au total par semaine ; un changement de prompt est
          versionné et peut être annulé.
        </p>
        <Propositions propositions={propositions} retour={retour} />
      </>
    );
  }
  if (onglet === "resultats") {
    const s = vue.resultats;
    if (s.etat === "indisponible") return <Indispo s={s} />;
    return (
      <p className="admin-meta-block">
        {s.valeur.mesures} ligne(s) enregistrée(s). Sous les planchers statistiques du pilotage,
        aucune décision n&apos;est tirée.
      </p>
    );
  }
  const s = vue.entonnoir;
  if (s.etat === "indisponible") return <Indispo s={s} />;
  const e = s.valeur;
  return (
    <>
      <div
        className="admin-table-wrapper"
        tabIndex={0}
        role="region"
        aria-label="Tableau de la chaîne éditoriale 5"
      >
        <table className="admin-table">
          <thead>
            <tr>
              <th>Étape</th>
              <th>Nombre</th>
              <th>Part de l’étape précédente</th>
            </tr>
          </thead>
          <tbody>
            {e.etapes.map((x) => (
              <tr key={x.cle}>
                <td>{x.libelle}</td>
                <td>{x.nombre}</td>
                <td>{pct(x.tauxEtapePrecedente)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="admin-meta-block">
        Abandonnés (briefs sans angle ou sans matière, jobs en échec ou annulés) :{" "}
        <strong>{e.abandonnes}</strong> · réussite globale (publiés / besoins) :{" "}
        <strong>{pct(e.tauxGlobal)}</strong>
      </p>
    </>
  );
}

export default async function ChaineEditorialePage({ params, searchParams }: PageProps) {
  const { locale, adminPrefix } = await params;
  const sp = await searchParams;
  const session = await auth();
  if (!session?.user) redirect(`/${locale}/${adminPrefix}/login`);

  const onglet = ONGLETS.some(([k]) => k === sp.onglet) ? (sp.onglet as string) : "entonnoir";
  const jours = PERIODES.find((p) => String(p) === sp.jours) ?? 30;
  let vue: VueChaine;
  try {
    vue = await getVueChaineEditoriale(jours);
  } catch {
    // Non administrateur (ex. lecteur) : même repli que les autres pages console.
    redirect(`/${locale}/${adminPrefix}`);
  }
  const base = `/${locale}/${adminPrefix}/content-gen/chaine-editoriale`;
  const retour = `${base}?onglet=propositions&jours=${jours}`;
  let suivi: SuiviChaine | null = null;
  if (onglet === "en-cours") {
    suivi = await getSuiviChaine(jours).catch(() => null);
  }
  let propositions: ReadonlyArray<PropositionVue> = [];
  if (onglet === "propositions") {
    try {
      propositions = await getPropositionsSemaine();
    } catch {
      // Lecture impossible : l'écran dit « aucune proposition », jamais un faux chiffre.
      propositions = [];
    }
  }

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Chaîne éditoriale"
        description="Entonnoir, refus, coût, résultats et propositions de la chaîne IA. Seules les propositions peuvent être appliquées, sur décision humaine ; rien ne part en production depuis cet écran."
      />
      <LienVisibilite
        adminPrefix={adminPrefix}
        onglet="equipe"
        texte="Pistes, propositions et changements publiés :"
      />
      <AdminCard>
        <nav className="admin-meta-block" aria-label="Vues">
          {ONGLETS.map(([k, l]) => (
            <Link
              key={k}
              href={`${base}?onglet=${k}&jours=${jours}`}
              aria-current={k === onglet ? "page" : undefined}
            >
              {k === onglet ? <strong>{l}</strong> : l}{" "}
            </Link>
          ))}
        </nav>
        <p className="admin-meta-block">
          Période :{" "}
          {PERIODES.map((p) => (
            <Link key={p} href={`${base}?onglet=${onglet}&jours=${p}`}>
              {p === jours ? <strong>{p} j</strong> : `${p} j`}{" "}
            </Link>
          ))}
        </p>
      </AdminCard>
      {sp.erreur ? (
        <AdminCard>
          <p className="admin-meta-block" role="alert">
            Décision non appliquée : {sp.erreur}
          </p>
        </AdminCard>
      ) : null}
      {sp.decision ? (
        <AdminCard>
          <p className="admin-meta-block" role="status">
            Décision enregistrée : {sp.decision}.
          </p>
        </AdminCard>
      ) : null}
      <AdminCard>
        <Contenu
          vue={vue}
          suivi={suivi}
          onglet={onglet}
          propositions={propositions}
          retour={retour}
        />
      </AdminCard>
    </AdminPageShell>
  );
}
