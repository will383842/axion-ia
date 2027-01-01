// Fiche d'une campagne : Server Component. Tout geste est un formulaire ou un lien, sans JavaScript
// propre. Ce qui dépense passe d'abord par un écran de coût, puis l'action relit et recalcule tout.

import { SubmitButton } from "@/components/admin/content-gen/SubmitButton";
import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import type { CampaignDetail } from "@/server/actions/content-gen/coverage";
import { TERMINAL_CAMPAIGN_STATUSES } from "@/server/actions/content-gen/coverage-status-groups";
import type { PlanAjout } from "@/server/content-gen/campaigns/ajout";
import type { AvertissementDepense } from "@/server/content-gen/campaigns/confirmation-depense";
import { contentTypeLabelFr } from "@/server/content-gen/shared/admin-labels";
import { perimetreCampagneAvecVillesLabelFr } from "@/server/content-gen/shared/campaign-labels";
import { mettreEnPause } from "../campagnes/actions";
import { ConfirmationDepense } from "../campagnes/ConfirmationDepense";
import type { PlanLancement } from "../campagnes/lancer-pure";
import type { StatsCampagne } from "../campagnes/lire-stats";
import { ajouteJours, aujourdhuiParis } from "../dates-paris";
import { lienCampagne, lienConsole, lienFiche } from "../liens";
import {
  ajouterArticles,
  archiverCampagne,
  arreterCampagne,
  changerDateDebut,
  desarchiverCampagne,
  supprimerCampagne,
  toutAnnulerCampagne,
} from "./actions";
import { libelleIntention, libellePublic, repartition } from "./libelles";
import type { PageArticles } from "./lire-articles";
import "../campagnes/campagnes.css";
import "./campagne.css";

const ETATS: Readonly<Record<string, string>> = {
  draft: "Brouillon",
  queued: "En file",
  scheduled: "Programmée",
  running: "En cours",
  paused: "En pause",
  completed: "Terminée",
  failed: "En échec",
  cancelled: "Annulée",
};

const FR_JOUR = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Paris",
});
const jour = (d: Date | null): string => (d === null ? "—" : FR_JOUR.format(d));
const dollars = (v: number): string =>
  `${new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)} $`;

/** Aperçu avant de changer la date d'une campagne programmée. */
export type ApercuDate =
  | { readonly ok: false; readonly message: string }
  | {
      readonly ok: true;
      readonly jour: string;
      readonly avertissement: AvertissementDepense | null;
      readonly lancement: PlanLancement;
    };

export interface PropsFiche {
  readonly adminPrefix: string;
  readonly campagne: CampaignDetail;
  /** `null` : lecture en panne. */
  readonly stats: StatsCampagne | null;
  /** `null` : lecture en panne. */
  readonly articles: PageArticles | null;
  readonly ajout: PlanAjout | null;
  readonly date: ApercuDate | null;
  /** Supprimer est réservé aux administrateurs. */
  readonly peutSupprimer: boolean;
  readonly erreur?: string | undefined;
  readonly fait?: string | undefined;
  readonly ajoutes?: number | null;
  readonly maintenant: Date;
}

function Titre({ nom }: { nom: string }) {
  const mots = nom.trim().split(/\s+/);
  const dernier = mots.pop() ?? nom;
  return (
    <h1>
      {mots.length > 0 ? `${mots.join(" ")} ` : ""}
      <em>{dernier}</em>
    </h1>
  );
}

function Cache({ id }: { id: string }) {
  return <input type="hidden" name="id" value={id} />;
}

function Entete({ adminPrefix, campagne: c, stats }: PropsFiche) {
  const pct =
    c.totalTargetCount > 0
      ? Math.min(100, Math.round((c.publishedCount / c.totalTargetCount) * 100))
      : 0;
  const inconnu = <span className="cc-fc-inconnu">indisponible</span>;
  return (
    <>
      <div className="cc-tete">
        <Titre nom={c.name} />
        <span className="cc-tag cc-sable">
          {c.archivedAt ? "Archivée" : (ETATS[c.status] ?? c.status)}
        </span>
      </div>
      <p className="cc-date">
        Créée le {jour(c.createdAt)}.{" "}
        <a href={lienConsole(adminPrefix, "campagnes")}>Toutes vos campagnes</a>
      </p>
      <div
        className="cc-barre cc-fc-barre"
        role="progressbar"
        aria-label={`Avancement de ${c.name}`}
        aria-valuemin={0}
        aria-valuemax={Math.max(c.totalTargetCount, 0)}
        aria-valuenow={Math.min(c.publishedCount, Math.max(c.totalTargetCount, 0))}
      >
        <i style={{ width: `${pct}%`, background: "var(--cc-vert)" }} />
      </div>
      <dl className="cc-fc-chiffres">
        <div className="cc-carte">
          <dt>Publiés / prévus</dt>
          <dd>
            {c.publishedCount} / {c.totalTargetCount}
          </dd>
        </div>
        <div className="cc-carte">
          <dt>À relire</dt>
          <dd>
            {stats === null ? (
              inconnu
            ) : stats.aRelire > 0 ? (
              <a href={lienConsole(adminPrefix, "relire")}>{stats.aRelire}</a>
            ) : (
              0
            )}
          </dd>
        </div>
        <div className="cc-carte">
          <dt>En panne</dt>
          <dd>
            {stats === null ? (
              inconnu
            ) : stats.echecs + stats.bloques > 0 ? (
              <a href={lienConsole(adminPrefix, "relire", { campagne: c.id }, "en-panne")}>
                {stats.echecs + stats.bloques}
              </a>
            ) : (
              0
            )}
          </dd>
        </div>
        <div className="cc-carte">
          <dt>Dépensé</dt>
          <dd>{stats === null ? inconnu : dollars(stats.depenseUsd)}</dd>
        </div>
      </dl>
    </>
  );
}

/** UNE action principale selon l'état. Lancer et reprendre ne sont que des liens vers le coût. */
function ActionPrincipale({ adminPrefix, campagne: c }: PropsFiche) {
  if (c.archivedAt) return null;
  const cout = lienConsole(adminPrefix, "campagnes", { lancer: c.id }, "lancer");
  const libelle =
    c.status === "draft"
      ? "Lancer"
      : c.status === "paused"
        ? "Reprendre"
        : c.status === "scheduled"
          ? "Démarrer maintenant"
          : null;
  if (libelle) {
    return (
      <p className="cc-camp-actions cc-fc-principale">
        <a className="cc-btn cc-btn-p" href={cout}>
          {libelle}
        </a>
        <span className="cc-camp-note">Le coût s&apos;affiche avant de confirmer.</span>
      </p>
    );
  }
  if (c.status !== "running") return null;
  return (
    <form action={mettreEnPause} className="cc-fc-principale">
      <Cache id={c.id} />
      <input type="hidden" name="retour" value="fiche" />
      <SubmitButton className="cc-btn cc-btn-p" pendingLabel="Mise en pause…">
        Mettre en pause
      </SubmitButton>
    </form>
  );
}

function Articles({ adminPrefix, campagne: c, articles }: PropsFiche) {
  return (
    <section aria-labelledby="fc-articles">
      <h2 id="fc-articles">
        Ses <em>articles</em>
      </h2>
      {articles === null ? (
        <p role="alert" className="cc-camp-erreur">
          Liste indisponible pour le moment.
        </p>
      ) : articles.lignes.length === 0 ? (
        <div className="cc-vide-carte">
          <span className="cc-vide-txt">Aucun article pour le moment</span>
        </div>
      ) : (
        <>
          <ul className="cc-liste">
            {articles.lignes.map((a) => (
              <li key={a.cle} className="cc-ligne">
                <div>
                  {a.titre ? (
                    <a className="cc-une-ligne cc-fc-lien" href={lienFiche(adminPrefix, a.cle)}>
                      {a.titre}
                    </a>
                  ) : (
                    <span className="cc-une-ligne">{a.sorte} : pas encore écrit</span>
                  )}
                </div>
                <span className="cc-tag cc-sable">{a.etat}</span>
              </li>
            ))}
          </ul>
          {articles.pages > 1 ? (
            <p className="cc-camp-actions">
              {articles.page > 1 ? (
                <a
                  className="cc-btn cc-btn-s cc-sm"
                  href={lienCampagne(adminPrefix, c.id, { page: articles.page - 1 })}
                >
                  Précédents
                </a>
              ) : null}
              <span className="cc-camp-note">
                Page {articles.page} sur {articles.pages}
              </span>
              {articles.page < articles.pages ? (
                <a
                  className="cc-btn cc-btn-s cc-sm"
                  href={lienCampagne(adminPrefix, c.id, { page: articles.page + 1 })}
                >
                  Suivants
                </a>
              ) : null}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}

function Ajouter({ adminPrefix, campagne: c, ajout }: PropsFiche) {
  if (c.archivedAt || (c.status !== "running" && c.status !== "paused")) return null;
  return (
    <section aria-labelledby="fc-ajout" className="cc-nv-recap">
      <h2 id="fc-ajout">Ajouter des articles</h2>
      {/* Simple lecture : affiche les montants, n'écrit rien. */}
      <form method="get" action={lienCampagne(adminPrefix, c.id)} className="cc-camp-actions">
        <label className="cc-fc-saisie">
          Combien ?
          <input
            type="number"
            name="ajouter"
            defaultValue={ajout?.ok ? ajout.nombre : 10}
            min={1}
            max={1000}
            required
            className="cc-fc-champ"
          />
        </label>
        <button type="submit" className="cc-btn cc-btn-s">
          Voir le coût
        </button>
      </form>
      {ajout === null ? null : ajout.ok ? (
        <form action={ajouterArticles}>
          {ajout.depassement ? (
            <p role="alert" className="cc-nv-alerte">
              <strong>Cette dépense peut dépasser le budget restant.</strong>
            </p>
          ) : null}
          <ul className="cc-nv-liste">
            {ajout.avertissement.phrases.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <Cache id={c.id} />
          <input type="hidden" name="delta" value={ajout.nombre} />
          <input type="hidden" name="montantsAffiches" value={ajout.avertissement.montants} />
          {/* La clé décoche la case dès que les montants changent. */}
          <label key={ajout.avertissement.montants} className="cc-nv-choix">
            <input type="checkbox" name="confirmeDepense" value="oui" required />
            Je confirme cette dépense
          </label>
          <div className="cc-camp-actions">
            <SubmitButton className="cc-btn cc-btn-p" pendingLabel="Ajout…">
              {`Ajouter ${ajout.nombre} article${ajout.nombre > 1 ? "s" : ""}`}
            </SubmitButton>
            <a className="cc-btn cc-btn-s" href={lienCampagne(adminPrefix, c.id)}>
              Annuler
            </a>
          </div>
        </form>
      ) : (
        <p role="alert" className="cc-camp-erreur">
          {ajout.message}
        </p>
      )}
    </section>
  );
}

/** Programmée seulement : sur un brouillon, donner une date le programmerait. */
function DateDebut({ adminPrefix, campagne: c, date, maintenant }: PropsFiche) {
  if (c.archivedAt || c.status !== "scheduled") return null;
  const demain = ajouteJours(aujourdhuiParis(maintenant), 1);
  const actuelle = c.startDate ? aujourdhuiParis(c.startDate) : demain;
  const recap = date?.ok && date.lancement.ok ? date.lancement.recap : null;
  return (
    <section aria-labelledby="fc-date" className="cc-nv-recap">
      <h2 id="fc-date">Date de début</h2>
      <p>Prévue le {jour(c.startDate)}.</p>
      <form method="get" action={lienCampagne(adminPrefix, c.id)} className="cc-camp-actions">
        <label className="cc-fc-saisie">
          Nouveau jour
          <input
            type="date"
            name="date"
            min={demain}
            defaultValue={date?.ok ? date.jour : actuelle < demain ? demain : actuelle}
            required
            className="cc-fc-champ"
          />
        </label>
        <button type="submit" className="cc-btn cc-btn-s">
          Voir le coût
        </button>
      </form>
      {date === null ? null : date.ok ? (
        <form action={changerDateDebut}>
          {recap && recap.restant !== null ? (
            <p>
              {recap.restant} article{recap.restant > 1 ? "s" : ""} à écrire. Coût estimé :{" "}
              {dollars(recap.coutEstimeUsd ?? 0)}, maximum : {dollars(recap.coutMaxUsd ?? 0)}.
            </p>
          ) : null}
          <Cache id={c.id} />
          <input type="hidden" name="date" value={date.jour} />
          <div key={date.avertissement?.montants ?? ""}>
            <ConfirmationDepense avertissement={date.avertissement} />
          </div>
          <div className="cc-camp-actions">
            <SubmitButton className="cc-btn cc-btn-p" pendingLabel="Enregistrement…">
              Enregistrer la date
            </SubmitButton>
            <a className="cc-btn cc-btn-s" href={lienCampagne(adminPrefix, c.id)}>
              Annuler
            </a>
          </div>
        </form>
      ) : (
        <p role="alert" className="cc-camp-erreur">
          {date.message}
        </p>
      )}
    </section>
  );
}

/** Statuts d'une campagne qui écrit, ou va écrire : l'archiver l'arrête. */
const ACTIVES: ReadonlySet<string> = new Set(["queued", "running", "scheduled"]);

function AutresGestes({ campagne: c, peutSupprimer }: PropsFiche) {
  const vivante = !c.archivedAt && !TERMINAL_CAMPAIGN_STATUSES.some((s) => s === c.status);
  return (
    <details className="cc-fc-details">
      <summary>Autres gestes</summary>
      <div className="cc-camp-actions">
        {vivante ? (
          <>
            <form action={arreterCampagne}>
              <Cache id={c.id} />
              <ConfirmSubmitButton
                className="cc-btn cc-btn-s"
                confirmMessage={`Arrêter « ${c.name} » ? L'arrêt est définitif. Les textes déjà écrits restent.`}
              >
                Arrêter la campagne
              </ConfirmSubmitButton>
            </form>
            <form action={toutAnnulerCampagne}>
              <Cache id={c.id} />
              <ConfirmSubmitButton
                className="cc-btn cc-btn-s"
                confirmMessage={`Tout annuler sur « ${c.name} » ? Les contenus en file, en cours, en relecture ET approuvés seront annulés. Les articles déjà publiés sont conservés.`}
              >
                Tout annuler
              </ConfirmSubmitButton>
            </form>
          </>
        ) : null}
        <form action={c.archivedAt ? desarchiverCampagne : archiverCampagne}>
          <Cache id={c.id} />
          {!c.archivedAt && ACTIVES.has(c.status) ? (
            <ConfirmSubmitButton
              className="cc-btn cc-btn-s"
              confirmMessage={`Archiver « ${c.name} » ? La campagne s'arrête : elle n'écrit plus rien tant qu'elle est archivée. Les textes déjà écrits restent.`}
            >
              Archiver
            </ConfirmSubmitButton>
          ) : (
            <SubmitButton className="cc-btn cc-btn-s" pendingLabel="Un instant…">
              {c.archivedAt ? "Désarchiver" : "Archiver"}
            </SubmitButton>
          )}
        </form>
        {peutSupprimer ? (
          <form action={supprimerCampagne}>
            <Cache id={c.id} />
            <ConfirmSubmitButton
              className="cc-btn cc-btn-s"
              confirmMessage={`Supprimer DÉFINITIVEMENT « ${c.name} » ? Cette action est irréversible (la campagne ne pourra plus être réactivée). Ses jobs et articles publiés sont conservés. Pour la masquer temporairement, préférez « Archiver ».`}
            >
              Supprimer
            </ConfirmSubmitButton>
          </form>
        ) : null}
      </div>
      {c.archivedAt ? null : (
        <p className="cc-camp-note">
          Archiver range la campagne : elle n&apos;écrit plus rien. En cours ou programmée, elle
          passe en pause (à reprendre après l&apos;avoir désarchivée). Terminée, ses articles encore
          en file sont abandonnés.
        </p>
      )}
    </details>
  );
}

function Details({ campagne: c }: PropsFiche) {
  const lignes: ReadonlyArray<readonly [string, string | null]> = [
    [
      "Où",
      perimetreCampagneAvecVillesLabelFr({
        scope: c.scope,
        villeScopeMode: c.villeScopeMode,
        nbVillesChoisies: c.nbVillesChoisies,
        nbVillesAncrees: c.nbVillesAncrees,
      }),
    ],
    ["Villes", c.anchorVilleSlugs.join(", ") || null],
    ["Départements", c.anchorDepartementCodes.join(", ") || null],
    ["Régions", c.anchorRegionSlugs.join(", ") || null],
    ["Sortes d'articles", repartition(c.typeDistribution, contentTypeLabelFr)],
    ["Publics", repartition(c.audienceMix, libellePublic)],
    ["Intentions de recherche", repartition(c.searchIntentMix, libelleIntention)],
    [
      "Durée",
      c.durationMode === "unlimited" ? "Sans limite, jusqu'à votre arrêt" : "Jusqu'à l'objectif",
    ],
    ["Début prévu", c.startDate ? jour(c.startDate) : null],
    ["Démarrée le", c.startedAt ? jour(c.startedAt) : null],
    ["Fin prévue", c.endDate ? jour(c.endDate) : null],
    ["Terminée le", c.completedAt ? jour(c.completedAt) : null],
  ];
  return (
    <details className="cc-fc-details">
      <summary>Détails</summary>
      <dl className="cc-nv-couts">
        {lignes.map(([nom, valeur]) =>
          valeur === null ? null : (
            <div key={nom} className="cc-fc-paire">
              <dt>{nom}</dt>
              <dd>{valeur}</dd>
            </div>
          ),
        )}
      </dl>
    </details>
  );
}

export function FicheCampagne(props: PropsFiche) {
  const { erreur, fait, ajoutes } = props;
  return (
    <div className="cc-fc">
      <Entete {...props} />
      {erreur ? (
        <p role="alert" className="cc-camp-erreur">
          <strong>Action non faite.</strong> {erreur}
        </p>
      ) : null}
      {fait ? (
        <p role="status" className="cc-camp-ok">
          <strong>Fait.</strong> {fait}
        </p>
      ) : null}
      {ajoutes ? (
        <p role="status" className="cc-camp-ok">
          {ajoutes} article{ajoutes > 1 ? "s" : ""} ajouté{ajoutes > 1 ? "s" : ""}.
        </p>
      ) : null}
      <ActionPrincipale {...props} />
      <DateDebut {...props} />
      <Articles {...props} />
      <Ajouter {...props} />
      <AutresGestes {...props} />
      <Details {...props} />
    </div>
  );
}
