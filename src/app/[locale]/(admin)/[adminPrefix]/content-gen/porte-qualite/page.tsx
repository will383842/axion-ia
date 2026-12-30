/**
 * Content Generator — Écran « Porte qualité » (Q8 onglets 1 et 2 en lecture ; Q14 onglet 4 :
 * réglages, journal, dérogations, interdits en lecture seule). Aucun JavaScript client : les onglets et le filtre sont des liens.
 * L'écran n'a pas de vérité propre (conception § 12.1) : critères = registre, verdicts =
 * lignes de la table, rendus sans recalcul ; `null` s'affiche « indisponible », jamais 0.
 */

import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";
import { LienVisibilite } from "@/components/admin/LienVisibilite";
import {
  choisirPlafondDepartAction,
  enregistrerActionManuelleAction,
  enregistrerReglagesPorte,
  getVueCohortes,
  getVueCoupeCircuit,
  getVuePorteQualite,
  getVueReglagesJournal,
  rearmerCoupeCircuitAction,
  releverPlafondSecuriteAction,
} from "@/server/actions/content-gen/porte-qualite";
import type { VueReglagesJournal } from "@/server/content-gen/porte-qualite-io";
import {
  BORNES_PLAFOND_DEPART,
  LIBELLES_MOTIFS,
  type VueCohortes,
  type VueCoupeCircuit,
  type VuePorte,
} from "@/server/content-gen/porte-qualite";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
  searchParams: Promise<{ onglet?: string; verdict?: string; etat?: string; erreur?: string }>;
}

const LIBELLE_VERDICT: Record<string, string> = {
  publiable: "Publiable",
  a_corriger: "À corriger",
  bloque: "Bloqué",
};
const LIBELLE_STATUT: Record<string, string> = {
  ok: "Conforme",
  echec: "En échec",
  non_evalue: "Non évalué",
};
const LIBELLE_CLASSE: Record<string, string> = {
  dur: "Refus définitif",
  corrigeable: "Corrigeable",
  derogeable: "Dérogation possible",
};
const LIBELLE_STATUT_REGLE: Record<string, string> = {
  ok: "Conforme",
  sous_le_seuil: "Sous le seuil",
  indisponible: "Indisponible",
};

const nombre = (n: number | null): string => (n === null ? "indisponible" : String(n));

function dateLisible(d: Date): string {
  return new Date(d).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function CoupeCircuitEtPlafond({
  coupe,
  etat,
  erreur,
}: {
  coupe: VueCoupeCircuit;
  etat: string | null;
  erreur: string | null;
}): React.ReactElement {
  const circuitActif = coupe.etat.etat === "ok" && coupe.etat.valeur.actif;
  const peutRelever =
    coupe.interrupteurActif && !circuitActif && coupe.relevement?.propose === true;
  return (
    <>
      <AdminCard>
        <h2 className="admin-h2">Coupe-circuit</h2>
        {etat === "ok" ? <p role="status">Action enregistrée.</p> : null}
        {erreur && erreur.length <= 300 && !/[<>]/.test(erreur) ? (
          <p role="alert">Refusé : {erreur}</p>
        ) : null}
        {!coupe.interrupteurActif ? (
          <p className="admin-meta-block">
            La porte est éteinte (interrupteur <code>CONTENT_PORTE_QUALITE</code>). Le coupe-circuit
            et le relèvement du plafond ne s’appliquent pas tant qu’il n’est pas allumé.
          </p>
        ) : null}
        {coupe.etat.etat === "indisponible" ? (
          <p className="admin-meta-block">Indisponible : {coupe.etat.raison}</p>
        ) : coupe.etat.valeur.actif ? (
          <>
            <p role="alert">
              Coupe-circuit déclenché
              {coupe.etat.valeur.depuis
                ? ` depuis le ${dateLisible(new Date(coupe.etat.valeur.depuis))}`
                : ""}
              {" : "}publications en pause, contenus en attente (jamais refusés).
            </p>
            <ul className="admin-meta-block">
              {coupe.etat.valeur.motifs.map((code) => (
                <li key={code}>{LIBELLES_MOTIFS[code] ?? code}</li>
              ))}
            </ul>
            <form action={rearmerCoupeCircuitAction}>
              <p>
                <label>
                  <input type="checkbox" name="aucuneActionManuelle" value="oui" /> Aucune action
                  manuelle (à cocher pour réarmer malgré un signalement)
                </label>
              </p>
              <button type="submit" className="admin-button" disabled={!coupe.interrupteurActif}>
                Réarmer le coupe-circuit (Will)
              </button>
            </form>
          </>
        ) : (
          <p className="admin-meta-block">Non déclenché.</p>
        )}
      </AdminCard>
      <AdminCard>
        <h2 className="admin-h2">Plafond de sécurité et relèvement</h2>
        <p className="admin-meta-block">
          Plafond configuré : <strong>{nombre(coupe.plafondActuel)}</strong> par jour (une limite,
          pas un objectif).
          {coupe.relevement?.propose ? (
            <>
              {" "}
              Proposition : <strong>{coupe.relevement.plafondPropose}</strong>.
            </>
          ) : null}
        </p>
        <form action={choisirPlafondDepartAction} className="admin-meta-block">
          <p>
            <label htmlFor="plafond-depart">
              Combien d’articles au plus peuvent être mis en ligne chaque jour, pour commencer (
              {BORNES_PLAFOND_DEPART.min} à {BORNES_PLAFOND_DEPART.max}) ?
            </label>{" "}
            <input
              id="plafond-depart"
              name="plafondDepart"
              type="number"
              min={BORNES_PLAFOND_DEPART.min}
              max={BORNES_PLAFOND_DEPART.max}
              step="1"
              defaultValue={coupe.plafondActuel ?? ""}
              className="admin-input"
              required
            />{" "}
            <button type="submit" className="admin-button">
              Enregistrer
            </button>
          </p>
          <p>
            Rien ne change tant que vous n’enregistrez pas. Ce nombre compte aussi les articles que
            vous approuvez vous-même. Trois par jour se vérifient facilement à la main.
          </p>
        </form>
        <p className="admin-meta-block">
          Ensuite, le relèvement n’est possible que si tous les indicateurs de la dernière cohorte
          arrivée à 28 jours sont disponibles et au-dessus de leur seuil. Will valide d’un clic ;
          rien n’est automatique. Un indicateur indisponible ne vaut pas conforme.
        </p>
        {coupe.relevement === null ? (
          <p className="admin-meta-block">
            Données indisponibles : aucune proposition de relèvement.
          </p>
        ) : (
          <>
            <div
              className="admin-table-wrapper"
              tabIndex={0}
              role="region"
              aria-label="Indicateurs du relèvement"
            >
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Indicateur</th>
                    <th>Attendu</th>
                    <th>Observé</th>
                    <th>État</th>
                  </tr>
                </thead>
                <tbody>
                  {coupe.relevement.regles.map((r) => (
                    <tr key={r.code}>
                      <td>{r.libelle}</td>
                      <td>{r.attendu}</td>
                      <td>{r.observe}</td>
                      <td>{LIBELLE_STATUT_REGLE[r.statut] ?? r.statut}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <form action={releverPlafondSecuriteAction}>
              <input
                type="hidden"
                name="plafondAttendu"
                value={coupe.plafondActuel ?? ""}
                readOnly
              />
              <button type="submit" className="admin-button" disabled={!peutRelever}>
                {coupe.relevement.propose
                  ? `Relever le plafond à ${coupe.relevement.plafondPropose}`
                  : "Relever le plafond (conditions non réunies)"}
              </button>
            </form>
          </>
        )}
      </AdminCard>
      <AdminCard>
        <h2 className="admin-h2">Action manuelle Google (vérification hebdomadaire)</h2>
        <p className="admin-meta-block">
          {coupe.actionManuelle.etat === "indisponible"
            ? `Indisponible : ${coupe.actionManuelle.raison}`
            : coupe.actionManuelle.valeur.verifieLe
              ? `Dernière vérification : ${dateLisible(new Date(coupe.actionManuelle.valeur.verifieLe))} — ${
                  coupe.actionManuelle.valeur.signalee === true
                    ? "une action manuelle est signalée"
                    : "aucune action manuelle signalée"
                }.`
              : "Aucune vérification enregistrée. Tant que Will n’a rien saisi, le plafond ne peut pas être relevé."}
        </p>
        <form action={enregistrerActionManuelleAction}>
          <p>
            <label htmlFor="action-manuelle-note">Note (facultative)</label>{" "}
            <input id="action-manuelle-note" name="note" type="text" maxLength={300} />
          </p>
          <button
            type="submit"
            name="action"
            value="aucune"
            className="admin-button"
            disabled={!coupe.interrupteurActif}
          >
            Je confirme : aucune action manuelle
          </button>{" "}
          <button
            type="submit"
            name="action"
            value="signalee"
            className="admin-button"
            disabled={!coupe.interrupteurActif}
          >
            Signaler une action manuelle
          </button>
        </form>
      </AdminCard>
    </>
  );
}

function VueEnsemble({
  vue,
  coupe,
  coupeIndisponible,
  etat,
  erreur,
}: {
  vue: VuePorte;
  coupe: VueCoupeCircuit | null;
  coupeIndisponible: boolean;
  etat: string | null;
  erreur: string | null;
}): React.ReactElement {
  return (
    <>
      <AdminCard>
        <h2 className="admin-h2">État de la porte</h2>
        <ul className="admin-meta-block">
          <li>
            Dernier verdict écrit :{" "}
            <strong>
              {vue.dernierVerdictLe ? dateLisible(vue.dernierVerdictLe) : "aucun (indisponible)"}
            </strong>
            . Interrupteur lu côté application : {vue.interrupteurActif ? "allumé" : "éteint"} (le
            worker a le sien ; seule la date ci-dessus prouve qu’il écrit).
          </li>
          <li>
            Phase : <strong>{vue.phase ?? "indisponible"}</strong> · mode :{" "}
            <strong>{vue.mode ?? "indisponible"}</strong> · version de la porte :{" "}
            <strong>{vue.versionPorte}</strong>
          </li>
          <li>
            Plafond de sécurité : <strong>{nombre(vue.plafondSecuriteParJour)}</strong> par jour
            (une limite, pas un objectif).
          </li>
          <li>
            Tant que les critères de faits, de doublons et d’intention ne sont pas branchés (PR
            suivantes), tout critère prévu mais absent est « non évalué » et les verdicts sortent «
            Bloqué » par construction : lisez le détail des critères, pas le compteur.
          </li>
          <li>
            En observation, la porte note chaque contenu et ne bloque rien : le fonctionnement
            actuel de la publication ne change pas.
          </li>
        </ul>
      </AdminCard>
      {coupe ? (
        <CoupeCircuitEtPlafond coupe={coupe} etat={etat} erreur={erreur} />
      ) : coupeIndisponible ? (
        <AdminCard>
          <h2 className="admin-h2">Coupe-circuit</h2>
          <p className="admin-meta-block" role="alert">
            Coupe-circuit indisponible.
          </p>
        </AdminCard>
      ) : null}
      <AdminCard>
        <h2 className="admin-h2">Verdicts enregistrés</h2>
        {vue.verdicts.etat === "indisponible" ? (
          <p className="admin-meta-block">Indisponible : {vue.verdicts.raison}</p>
        ) : (
          <>
            <p className="admin-meta-block">
              {vue.verdicts.valeur.total} verdict(s) récents :{" "}
              {Object.entries(LIBELLE_VERDICT)
                .map(
                  ([k, l]) =>
                    `${l} ${vue.verdicts.etat === "ok" ? (vue.verdicts.valeur.parVerdict[k] ?? 0) : 0}`,
                )
                .join(" · ")}
            </p>
            <h3 className="admin-h3">Raisons les plus fréquentes</h3>
            {vue.verdicts.valeur.raisons.length === 0 ? (
              <p className="admin-meta-block">Aucune raison de refus enregistrée.</p>
            ) : (
              <ol className="admin-meta-block">
                {vue.verdicts.valeur.raisons.slice(0, 10).map((r) => (
                  <li key={r.id}>
                    {r.id} — {r.libelle} : {r.nombre}
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </AdminCard>
      <AdminCard>
        <h2 className="admin-h2">Critères et seuils (registre)</h2>
        <div
          className="admin-table-wrapper"
          tabIndex={0}
          role="region"
          aria-label="Critères et seuils"
        >
          <table className="admin-table">
            <thead>
              <tr>
                <th>Critère</th>
                <th>Règle</th>
                <th>Famille</th>
                <th>Gravité</th>
                <th>Seuil</th>
              </tr>
            </thead>
            <tbody>
              {vue.criteres.map((c) => (
                <tr key={c.id}>
                  <td>{c.id}</td>
                  <td>{c.libelle}</td>
                  <td>{c.famille}</td>
                  <td>{LIBELLE_CLASSE[c.classe] ?? c.classe}</td>
                  <td>{c.seuil}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </AdminCard>
    </>
  );
}

function Contenus({
  vue,
  adminPrefix,
  filtre,
}: {
  vue: VuePorte;
  adminPrefix: string;
  filtre: string | null;
}): React.ReactElement {
  const base = `/fr/${adminPrefix}/content-gen/porte-qualite?onglet=contenus`;
  if (vue.verdicts.etat === "indisponible") {
    return (
      <AdminCard>
        <p className="admin-meta-block">Indisponible : {vue.verdicts.raison}</p>
      </AdminCard>
    );
  }
  const lignes = vue.verdicts.valeur.lignes.filter((l) => !filtre || l.verdict === filtre);
  return (
    <AdminCard>
      <h2 className="admin-h2">Contenus notés</h2>
      <p className="admin-meta-block">
        Filtre :{" "}
        <Link href={base} className="admin-link">
          Tous
        </Link>
        {Object.entries(LIBELLE_VERDICT).map(([k, l]) => (
          <span key={k}>
            {" · "}
            <Link href={`${base}&verdict=${k}`} className="admin-link">
              {l}
            </Link>
          </span>
        ))}
      </p>
      {lignes.length === 0 ? (
        <p className="admin-meta-block">Aucun verdict pour ce filtre.</p>
      ) : (
        <div className="admin-table-wrapper" tabIndex={0} role="region" aria-label="Contenus notés">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Contenu</th>
                <th>Type</th>
                <th>Note</th>
                <th>Verdict</th>
                <th>Critères non satisfaits</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.id}>
                  <td>{dateLisible(l.creeLe)}</td>
                  <td>
                    {l.jobId ? (
                      <Link
                        href={`/fr/${adminPrefix}/content-gen/jobs/${l.jobId}`}
                        className="admin-link"
                      >
                        {l.titre ?? l.jobId}
                      </Link>
                    ) : (
                      (l.titre ?? "indisponible")
                    )}
                  </td>
                  <td>{l.type}</td>
                  <td>{nombre(l.note)}</td>
                  <td>{LIBELLE_VERDICT[l.verdict] ?? l.verdict}</td>
                  <td>
                    <ul>
                      {l.criteres
                        .filter((c) => c.statut !== "ok")
                        .map((c) => (
                          <li key={c.id}>
                            {c.id} ({LIBELLE_STATUT[c.statut] ?? c.statut}) : {c.raison ?? "—"}
                            {c.preuves.length > 0 ? ` — ${c.preuves.slice(0, 3).join(" ; ")}` : ""}
                          </li>
                        ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminCard>
  );
}

function dateJour(d: Date): string {
  return new Date(d).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
}

function Cohortes({ vue }: { vue: VueCohortes }): React.ReactElement {
  if (vue.lignes.etat === "indisponible") {
    return (
      <AdminCard>
        <p className="admin-meta-block">Indisponible : {vue.lignes.raison}</p>
      </AdminCard>
    );
  }
  return (
    <AdminCard>
      <h2 className="admin-h2">Cohortes hebdomadaires</h2>
      <p className="admin-meta-block">
        Une cohorte = les contenus publiés la même semaine (lundi → dimanche, UTC). Les durées se
        lisent sur les 28 premiers jours de chaque contenu. « indisponible » signifie que
        l’ingestion Search Console du pilotage ne couvre pas encore la fenêtre : ce n’est jamais
        zéro.
      </p>
      {vue.lignes.valeur.length === 0 ? (
        <p className="admin-meta-block">
          Indisponible : aucun instantané de cohorte enregistré (le worker est éteint par défaut).
        </p>
      ) : (
        <div
          className="admin-table-wrapper"
          tabIndex={0}
          role="region"
          aria-label="Cohortes hebdomadaires"
        >
          <table className="admin-table">
            <thead>
              <tr>
                <th>Semaine du</th>
                <th>Publiés</th>
                <th>Indexés à 7 j</th>
                <th>Indexés à 14 j</th>
                <th>Indexés à 28 j</th>
                <th>Impressions (28 j)</th>
                <th>Dérogations</th>
                <th>Note moyenne</th>
              </tr>
            </thead>
            <tbody>
              {vue.lignes.valeur.map((l) => (
                <tr key={l.id}>
                  <td>{dateJour(l.semaine)}</td>
                  <td>{nombre(l.publies)}</td>
                  <td>{nombre(l.indexes7j)}</td>
                  <td>{nombre(l.indexes14j)}</td>
                  <td>{nombre(l.indexes28j)}</td>
                  <td>{nombre(l.impressions)}</td>
                  <td>{nombre(l.derogations)}</td>
                  <td>{nombre(l.noteMoyenne)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminCard>
  );
}

function ReglagesJournal({
  vue,
  extra,
  etat,
  erreur,
}: {
  vue: VuePorte;
  extra: VueReglagesJournal;
  etat: string | null;
  erreur: string | null;
}): React.ReactElement {
  return (
    <>
      <AdminCard>
        <h2 className="admin-h2">Réglages</h2>
        <p className="admin-meta-block">
          Version de la porte : <strong>{vue.versionPorte}</strong>. Ces seuils sont validés par le
          schéma du back-end ; tant que le point final n’est pas allumé, ils n’agissent que sur la
          notation en observation. Chaque changement est inscrit au journal ci-dessous.
        </p>
        {etat === "ok" ? <p role="status">Réglages enregistrés.</p> : null}
        {erreur && /^[A-Za-z0-9]+ : [^<>]{1,200}$/.test(erreur) ? (
          <p role="alert">Refusé : {erreur}</p>
        ) : null}
        {!vue.reglagesFiables ? (
          <p role="alert">
            Les réglages stockés sont illisibles ou invalides : les valeurs ci-dessous sont les
            défauts du back-end. Enregistrement désactivé pour ne pas écraser les vrais seuils ;
            corrigez la clé <code>porte_qualite</code> ou réessayez plus tard.
          </p>
        ) : null}
        <form action={enregistrerReglagesPorte}>
          <div
            className="admin-table-wrapper"
            tabIndex={0}
            role="region"
            aria-label="Réglages de la porte"
          >
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Réglage</th>
                  <th>Valeur</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(vue.reglagesPorte).map(([cle, valeur]) => (
                  <tr key={cle}>
                    <td>
                      <label htmlFor={`reglage-${cle}`}>{cle}</label>
                    </td>
                    <td>
                      <input
                        id={`reglage-${cle}`}
                        name={cle}
                        type="number"
                        step={1}
                        required
                        defaultValue={valeur}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="submit" className="admin-button" disabled={!vue.reglagesFiables}>
            Enregistrer les réglages
          </button>
        </form>
      </AdminCard>
      <AdminCard>
        <h2 className="admin-h2">Journal des changements</h2>
        {extra.journal.etat === "indisponible" ? (
          <p className="admin-meta-block">Indisponible : {extra.journal.raison}</p>
        ) : extra.journal.valeur.length === 0 ? (
          <p className="admin-meta-block">Aucun changement enregistré.</p>
        ) : (
          <div
            className="admin-table-wrapper"
            tabIndex={0}
            role="region"
            aria-label="Journal des changements"
          >
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Quand</th>
                  <th>Qui</th>
                  <th>Avant → après</th>
                </tr>
              </thead>
              <tbody>
                {extra.journal.valeur.map((e) => (
                  <tr key={e.id}>
                    <td>{dateLisible(e.quand)}</td>
                    <td>{e.qui}</td>
                    <td>
                      <ul>
                        {e.changements.map((c) => (
                          <li key={c.cle}>
                            {c.cle} : {c.avant} → {c.apres}
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>
      <AdminCard>
        <h2 className="admin-h2">Dérogations</h2>
        {extra.derogations.etat === "indisponible" ? (
          <p className="admin-meta-block">Indisponible : {extra.derogations.raison}</p>
        ) : extra.derogations.valeur.length === 0 ? (
          <p className="admin-meta-block">Aucune dérogation enregistrée.</p>
        ) : (
          <div className="admin-table-wrapper" tabIndex={0} role="region" aria-label="Dérogations">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Note</th>
                  <th>Décidée par</th>
                  <th>Motif</th>
                </tr>
              </thead>
              <tbody>
                {extra.derogations.valeur.map((d) => (
                  <tr key={d.id}>
                    <td>{dateLisible(d.quand)}</td>
                    <td>{d.type}</td>
                    <td>{nombre(d.note)}</td>
                    <td>{d.decidePar}</td>
                    <td>{d.motif}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>
      <AdminCard>
        <h2 className="admin-h2">Liste des interdits (lecture seule)</h2>
        <p className="admin-meta-block">
          Importée de <code>interdits-publication.ts</code>. Aucune modification depuis l’écran :
          toute évolution passe par une PR sur ce fichier.
        </p>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Raison affichée au rédacteur</th>
              <th>Exception</th>
            </tr>
          </thead>
          <tbody>
            {extra.interdits.map((i) => (
              <tr key={i.code}>
                <td>{i.code}</td>
                <td>{i.raison}</td>
                <td>{i.sauf ?? "aucune"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </AdminCard>
    </>
  );
}

export default async function PorteQualitePage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const { onglet, verdict, etat, erreur } = await searchParams;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);

  let vue: VuePorte;
  try {
    vue = await getVuePorteQualite();
  } catch {
    // Non administrateur (ex. lecteur) : même repli que les autres pages console.
    redirect(`/fr/${adminPrefix}`);
  }

  const surReglages = onglet === "reglages";
  const surContenus = onglet === "contenus";
  let extra: VueReglagesJournal | null = null;
  if (surReglages) {
    try {
      extra = await getVueReglagesJournal();
    } catch {
      redirect(`/fr/${adminPrefix}`);
    }
  }
  let coupe: VueCoupeCircuit | null = null;
  let coupeIndisponible = false;
  if (!surReglages && !surContenus) {
    try {
      coupe = await getVueCoupeCircuit();
    } catch {
      // Une panne de lecture du coupe-circuit ne doit pas masquer le reste de
      // l'écran : on affiche « indisponible » et on garde la page.
      coupeIndisponible = true;
    }
  }

  const surCohortes = onglet === "cohortes";
  let cohortes: VueCohortes | null = null;
  if (surCohortes) {
    try {
      cohortes = await getVueCohortes();
    } catch {
      redirect(`/fr/${adminPrefix}`);
    }
  }

  const base = `/fr/${adminPrefix}/content-gen/porte-qualite`;
  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Porte qualité"
        description="La porte note les contenus générés. En observation, elle n’en bloque aucun."
      />
      <LienVisibilite
        adminPrefix={adminPrefix}
        onglet="ia-bing"
        texte="Note de citabilité des pages :"
      />
      <nav aria-label="Onglets">
        <Link
          href={base}
          className="admin-link"
          aria-current={surContenus || surCohortes || surReglages ? undefined : "page"}
        >
          Vue d’ensemble
        </Link>
        {" · "}
        <Link
          href={`${base}?onglet=contenus`}
          className="admin-link"
          aria-current={surContenus ? "page" : undefined}
        >
          Contenus
        </Link>
        {" · "}
        <Link
          href={`${base}?onglet=cohortes`}
          className="admin-link"
          aria-current={surCohortes ? "page" : undefined}
        >
          Cohortes
        </Link>
        {" · "}
        <Link
          href={`${base}?onglet=reglages`}
          className="admin-link"
          aria-current={surReglages ? "page" : undefined}
        >
          Réglages et journal
        </Link>
      </nav>
      {surReglages && extra ? (
        <ReglagesJournal vue={vue} extra={extra} etat={etat ?? null} erreur={erreur ?? null} />
      ) : surCohortes && cohortes ? (
        <Cohortes vue={cohortes} />
      ) : surContenus ? (
        <Contenus
          vue={vue}
          adminPrefix={adminPrefix}
          filtre={verdict && verdict in LIBELLE_VERDICT ? verdict : null}
        />
      ) : (
        <VueEnsemble
          vue={vue}
          coupe={coupe}
          coupeIndisponible={coupeIndisponible}
          etat={etat ?? null}
          erreur={erreur ?? null}
        />
      )}
    </AdminPageShell>
  );
}
