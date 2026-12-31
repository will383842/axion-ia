// Écran « Visibilité » (ex-« Pilotage SEO & IA », P8) — 7 onglets, lecture seule sauf « Équipe ».
// Composants serveur. Une valeur inconnue s'écrit « indisponible », jamais 0.

import { ArticlesVille } from "./ArticlesVille";
import type { ReleveArticlesVille } from "@/server/seo-pilotage/articles-ville/releve";
import Link from "next/link";
import {
  AdminBadge,
  AdminBreadcrumbs,
  AdminCard,
  AdminEmptyState,
  AdminFilterTabs,
  AdminPageHeader,
  AdminPageShell,
  AdminTable,
} from "@/components/admin/ui";
import type { EnvoiBing } from "@/server/seo-pilotage/lecture-unique/envois-bing";
import type { AdminTableColumn } from "@/components/admin/ui";
import { TYPES_PAGE } from "@/server/seo-pilotage/donnees/types-page";
import { libellePriorite } from "@/server/seo-pilotage/opportunites/score";
import type {
  ImportEcran,
  LignePageEcran,
  ModeleActif,
  ModelePilotage,
  OpportuniteEcran,
} from "@/server/seo-pilotage/ecran/modele";
import type { LigneRequeteEcran } from "@/server/seo-pilotage/ecran/requetes";
import type { LigneVue } from "@/server/seo-pilotage/ecran/vue";
import type { DecisionsEcran } from "@/server/seo-pilotage/ecran/decisions";
import { EnMesure } from "./EnMesure";
import { MoteursIa } from "./MoteursIa";
import { ArticlesExplores, type DonneesExplorees } from "./ArticlesExplores";
import { MajArticles } from "./MajArticles";
import { Propositions } from "./Propositions";
import type { PropositionMaj } from "@/server/content-gen/quality/source-opportunites";
import { Indexation, QuotaIndexationOffres, SitemapsSante } from "./Indexation";
import { Ameliorations } from "./Ameliorations";
import type { AmeliorationsEcran } from "@/server/seo-pilotage/ameliorations/rapports";
import { EquipeSeo } from "./EquipeSeo";
import { ImportGsc } from "./ImportGsc";
import { MotifsGoogle } from "./MotifsGoogle";
import { ImagesVideos } from "./ImagesVideos";
import type { VueImagesVideos } from "@/server/seo-pilotage/images-videos/lecture";
import { CorrectionsIndexationVue } from "./CorrectionsIndexation";
import { Aujourdhui } from "./Aujourdhui";
import { AlertesSeoEtats, type LigneAlerteSeo } from "./AlertesSeoEtats";
import { Exploration } from "./Exploration";
import { PassagesRobots } from "./PassagesRobots";
import { Robots404 } from "./Robots404";
import type { VueRobots404 } from "@/server/seo-pilotage/lecture-unique/robots-404";
import type { VueRobots } from "@/server/seo-pilotage/lecture-unique/exploration-robots";
import type { NotesParPage } from "@/server/seo-pilotage/citabilite/tache";
import { AnalytiqueHoraire } from "./AnalytiqueHoraire";
import { PlansDuSite } from "./PlansDuSite";
import type { VuePlans } from "@/server/seo-pilotage/lecture-unique/plans-du-site";
import type { VueHoraire } from "@/server/seo-pilotage/lecture-unique/analytique-horaire";
import { SousDomaines } from "./SousDomaines";
import type { ReleveSousDomaines } from "@/server/seo-pilotage/hote/sous-domaines";
import type { VueSortiesPlan } from "@/server/seo-pilotage/lecture-unique/sorties-plan";
import type { VueInventaire } from "@/server/seo-pilotage/lecture-unique/inventaire";
import type { JournalEquipe } from "@/server/seo-pilotage/lecture-unique/depenses";
import { SanteFeux } from "./SanteFeux";
import { RedirectionsEtRendu } from "./ReleveSondes";
import type { PsiBureau, ReleveSondesEcran } from "@/server/seo-pilotage/lecture-unique/sondes";
import { ControlesCi } from "./ControlesCi";
import type { LigneControle } from "@/server/seo-pilotage/ci-releve/lecture";
import { ProspectsObjectifsBloc } from "./ProspectsObjectifs";
import type { ProspectsObjectifs } from "@/server/seo-pilotage/lecture-unique/prospects-objectifs";
import { GeoConcurrentsBloc } from "./GeoConcurrents";
import { IaGenerativeBloc } from "./IaGenerative";
import { IaGoogleApiBloc } from "./IaGoogleApi";
import { ObjectifsTendance } from "./ObjectifsTendance";
import type { VueObjectifs } from "@/server/seo-pilotage/lecture-unique/objectifs";
import {
  BingBloc,
  IndexNowJoursBloc,
  PanelIaBloc,
  ActualitesAnciennesBloc,
  EnvoisBingBloc,
  ReleveBingBlocs,
  RobotsIaBloc,
  SourcesTraficBloc,
  SuiviDemandesBingBloc,
} from "./IaBing";
import type { DonneesIaBing } from "@/server/actions/content-gen/pilotage";
import { AudienceSite, type DonneesAudience } from "./AudienceSite";
import { ClarityBloc } from "./ClarityBloc";
import type { ClarityEcran } from "@/server/seo-pilotage/clarity/tache";
import { Prospects } from "./Prospects";
import type { ProspectsEcran } from "@/server/seo-pilotage/ecran/prospects";
import { IndexNowBloc } from "./IndexNowBloc";
import { VerificationsMoteurs, type VerificationMoteur } from "./VerificationsMoteurs";
import { JournalMisesEnLigne } from "./JournalMisesEnLigne";
import type { ReleveControle } from "@/server/seo-pilotage/controles-mise-en-ligne/lecture";
import { VisitesIA } from "./VisitesIA";
import { CalendrierGoogleBloc } from "./CalendrierGoogle";
import { ResultatsEnrichis } from "./ResultatsEnrichis";
import { ControleImages } from "./ControleImages";
import { libelleErreurImport } from "./libelles-erreurs";
import { EtatInterrupteurs } from "./EtatInterrupteurs";
import type { VueInterrupteurs } from "@/server/seo-pilotage/interrupteurs/releve";
import { PagesTemoins } from "./PagesTemoins";
import type { VuePagesTemoins } from "@/server/seo-pilotage/lecture-unique/pages-temoins";
import { EnrichisInspection } from "./EnrichisInspection";
import type { SerieEnrichis } from "@/server/seo-pilotage/lecture-unique/enrichis";
import type { VueApparences } from "@/server/seo-pilotage/lecture-unique/apparences";
import type { CalendrierGoogle } from "@/server/seo-pilotage/lecture-unique/calendrier-google";
import { RequeteProspect } from "./RequeteProspect";
import type { EstimationRequeteProspect } from "@/server/seo-pilotage/lecture-unique/requete-prospect";
import { Depenses, type DonneesDepenses } from "./Depenses";
import type { OpportunitePageValeur } from "@/server/seo-pilotage/lecture-unique/opportunites-valeur";
import { ONGLETS, resoudreOnglet } from "./onglets";
import type { VueAujourdhui } from "@/server/seo-pilotage/ecran/aujourdhui";
import type { VueCorrections } from "@/server/seo-pilotage/propositions-motifs/lecture";
import type { VueMotifs } from "@/server/seo-pilotage/lecture-unique/motifs";
import type { IndexationEcran, SitemapsEcran } from "@/server/seo-pilotage/ecran/indexation";

export { ONGLETS, ANCIENS_ONGLETS, resoudreOnglet } from "./onglets";
export type { CleOnglet } from "./onglets";

const TYPES: Readonly<Record<string, string>> = {
  article: "Articles",
  actualite: "Actualités",
  guide: "Guides",
  ville: "Pages de villes",
  offre: "Offres",
  faq: "Questions fréquentes",
  institutionnel: "Pages de présentation",
  conversion: "Contact et réservation",
  galerie: "Galerie",
  tour_france: "Tour de France de l'IA",
  apporteur: "Apporteurs d'affaires",
  emploi: "Carrières et offres d'emploi",
  avis: "Avis",
  equipe: "Équipe",
  legal: "Pages légales",
  accueil: "Accueil",
  journee_ia: "Journée IA",
  video: "Vidéos",
  outil: "Outils",
  autre: "Autres pages",
  total: "Ensemble du site",
};
const INTENTIONS: Readonly<Record<string, string>> = {
  navigationnelle: "Cherche la marque",
  transactionnelle: "Veut acheter",
  locale: "Locale",
  commerciale: "Compare des offres",
  informationnelle: "Veut comprendre",
  inconnue: "Non classée",
};
const DETECTEURS: Readonly<Record<string, string>> = {
  a: "Presque en première page",
  b: "Peu de clics pour sa position",
  c: "Requête sans page adaptée",
  d: "Pages en concurrence",
  e: "Page en baisse",
  f: "Jamais affichée",
};

const MODES = {
  observation: "Mode observation",
  proposition: "Mode proposition",
  auto_borne: "Mode automatique borné",
} as const;

const libelleType = (t: string): string => TYPES[t] ?? t;

const nombre = (n: number): string => new Intl.NumberFormat("fr-FR").format(n);
const decimal = (n: number): string =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n);
const pourcent = (n: number): string =>
  `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n * 100)} %`;
const jourFr = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const jourCourt = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function Indisponible({ quoi }: { readonly quoi: string }) {
  return (
    <AdminCard>
      <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
        {quoi} : <strong>indisponible</strong> pour l&apos;instant. Ce n&apos;est pas un zéro : la
        donnée n&apos;a pas pu être lue.
      </p>
    </AdminCard>
  );
}

function Evolution({
  valeur,
  suffixe = " %",
}: {
  readonly valeur: number | null;
  suffixe?: string;
}) {
  if (valeur === null) return <span className="admin-meta-block">—</span>;
  const signe = valeur > 0 ? "+" : "";
  return (
    <span>
      {signe}
      {decimal(valeur)}
      {suffixe}
    </span>
  );
}

function VueEnsemble({ modele }: { readonly modele: ModeleActif }) {
  if (modele.vue === null) return <Indisponible quoi="Les chiffres par type de page" />;
  if (modele.vue.length === 0) {
    return (
      <AdminEmptyState
        title="Pas encore de chiffres"
        description="Aucune donnée de Google sur les 28 derniers jours."
      />
    );
  }
  const colonnes: AdminTableColumn<LigneVue>[] = [
    {
      key: "type",
      header: "Type de page",
      cell: (l) => <strong>{libelleType(l.typePage)}</strong>,
    },
    { key: "clics", header: "Clics", align: "right", cell: (l) => nombre(l.clics) },
    {
      key: "dclics",
      header: "Évolution des clics",
      align: "right",
      cell: (l) => <Evolution valeur={l.variationClics} />,
    },
    { key: "imp", header: "Affichages", align: "right", cell: (l) => nombre(l.impressions) },
    {
      key: "dimp",
      header: "Évolution des affichages",
      align: "right",
      cell: (l) => <Evolution valeur={l.variationImpressions} />,
    },
    {
      key: "pos",
      header: "Position moyenne dans Google",
      align: "right",
      cell: (l) => (l.position === null ? "indisponible" : decimal(l.position)),
    },
    {
      key: "ctr",
      header: "Part des personnes qui cliquent",
      align: "right",
      cell: (l) => (l.ctr === null ? "indisponible" : pourcent(l.ctr)),
    },
  ];
  return (
    <div className="space-y-2">
      {!modele.fenetreCouranteComplete ? (
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          Attention : certains jours des 28 derniers jours n&apos;ont pas encore été reçus de
          Google. Les chiffres sont partiels.
        </p>
      ) : null}
      {!modele.comparaisonPossible ? (
        <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
          Évolution indisponible : les 28 jours d&apos;avant ne sont pas tous reçus.
        </p>
      ) : null}
      <p className="admin-meta-block">
        28 derniers jours, comparés aux 28 jours d&apos;avant. Une position plus basse en chiffre
        est meilleure (1 = tout en haut).
      </p>
      <AdminTable
        columns={colonnes}
        rows={modele.vue}
        getRowId={(l) => l.typePage}
        caption="Résultats dans Google par type de page"
      />
    </div>
  );
}

/** Note de la page ; « pas encore mesurée » seulement si elle manque vraiment. */
function NoteIa({
  chemin,
  notes,
}: {
  readonly chemin: string;
  readonly notes: NotesParPage | "illisible" | null;
}) {
  if (notes === "illisible") return <span className="admin-meta-block">indisponible</span>;
  const note = notes?.notes.get(chemin);
  return note === undefined ? (
    <span className="admin-meta-block">pas encore mesurée</span>
  ) : (
    <>{note} sur 100</>
  );
}

function Pages({
  lignes,
  base,
  type,
  notes,
}: {
  readonly notes: NotesParPage | "illisible" | null;
  readonly lignes: LignePageEcran[] | null;
  readonly base: string;
  readonly type?: string | undefined;
}) {
  if (lignes === null) return <Indisponible quoi="La liste des pages" />;
  const filtrees = lignes;
  const colonnes: AdminTableColumn<LignePageEcran>[] = [
    { key: "chemin", header: "Page", cell: (l) => l.chemin },
    { key: "type", header: "Type", cell: (l) => libelleType(l.typePage) },
    { key: "clics", header: "Clics", align: "right", cell: (l) => nombre(l.clics) },
    { key: "imp", header: "Affichages", align: "right", cell: (l) => nombre(l.impressions) },
    {
      key: "pos",
      header: "Position moyenne",
      align: "right",
      cell: (l) => (l.position === null ? "indisponible" : decimal(l.position)),
    },
    {
      key: "cit",
      header: "Facilité à être citée par une IA",
      cell: (l) => <NoteIa chemin={l.chemin} notes={notes} />,
    },
  ];
  return (
    <div className="space-y-3">
      <nav aria-label="Filtrer par type de page" className="flex flex-wrap gap-2 text-sm">
        <Link
          href={`${base}?onglet=google`}
          aria-current={type === undefined || type === "" ? "true" : undefined}
          className={type === undefined || type === "" ? "font-bold underline" : undefined}
        >
          Tous
        </Link>
        {TYPES_PAGE.map((t) => (
          <Link
            key={t}
            href={`${base}?onglet=google&type=${encodeURIComponent(t)}`}
            aria-current={type === t ? "true" : undefined}
            className={type === t ? "font-bold underline" : undefined}
          >
            {libelleType(t)}
          </Link>
        ))}
      </nav>
      <AdminTable
        columns={colonnes}
        rows={filtrees}
        getRowId={(l) => `${l.chemin}|${l.typePage}`}
        caption="Pages les plus affichées sur 28 jours"
        emptyState={<AdminEmptyState title="Aucune page" description="Rien à afficher ici." />}
      />
      {notes !== null && notes !== "illisible" && notes.calculeLe !== null ? (
        <p className="admin-meta-block">
          Facilité à être citée par une IA : calcul du {notes.calculeLe.slice(8, 10)}/
          {notes.calculeLe.slice(5, 7)}/{notes.calculeLe.slice(0, 4)}.
        </p>
      ) : null}
    </div>
  );
}

function Requetes({
  lignes,
  marqueLibelle,
}: {
  readonly lignes: LigneRequeteEcran[] | null;
  readonly marqueLibelle?: string | undefined;
}) {
  if (lignes === null) return <Indisponible quoi="La liste des requêtes" />;
  const colonnes: AdminTableColumn<LigneRequeteEcran>[] = [
    { key: "req", header: "Ce que les gens tapent", cell: (l) => <strong>{l.requete}</strong> },
    {
      key: "int",
      header: "Ce qu'ils cherchent",
      cell: (l) => INTENTIONS[l.intention] ?? l.intention,
    },
    { key: "imp", header: "Affichages", align: "right", cell: (l) => nombre(l.impressions) },
    { key: "clics", header: "Clics", align: "right", cell: (l) => nombre(l.clics) },
    {
      key: "pos",
      header: "Position moyenne",
      align: "right",
      cell: (l) => (l.position === null ? "indisponible" : decimal(l.position)),
    },
    { key: "page", header: "Page qui répond", cell: (l) => l.pageProprietaire },
    {
      key: "cann",
      header: "Concurrence entre pages",
      cell: (l) =>
        l.cannibalisation ? (
          <AdminBadge tone="warning">Plusieurs pages ({l.nbPages})</AdminBadge>
        ) : (
          "—"
        ),
    },
  ];
  return (
    <div className="space-y-2">
      {marqueLibelle ? <p className="admin-meta-block">{marqueLibelle}</p> : null}
      <p className="admin-meta-block">
        Les requêtes rares (moins de 3 affichages) ne sont pas montrées, par prudence sur les
        données personnelles.
      </p>
      <AdminTable
        columns={colonnes}
        rows={lignes}
        getRowId={(l) => l.requete}
        caption="Requêtes des 28 derniers jours"
        emptyState={<AdminEmptyState title="Aucune requête" description="Rien à afficher ici." />}
      />
    </div>
  );
}

/** Liste coupée : le dire, avec le nombre total. */
function Coupe({ montrees, total }: { readonly montrees: number; readonly total: number }) {
  if (total <= montrees) return null;
  return (
    <p className="admin-meta-block">
      Lignes montrées : {nombre(montrees)} sur {nombre(total)}, par ordre de priorité.
    </p>
  );
}

function Opportunites({
  lignes,
  total,
}: {
  readonly lignes: OpportuniteEcran[] | null;
  readonly total: ModeleActif["opportunitesTotal"];
}) {
  if (lignes === null) return <Indisponible quoi="Les opportunités" />;
  if (lignes.length === 0) {
    return (
      <AdminEmptyState
        title="Aucune opportunité pour l'instant"
        description="Aucune piste ouverte au dernier calcul. En mode observation, rien n'est modifié sur le site."
      />
    );
  }
  const colonnes: AdminTableColumn<OpportuniteEcran>[] = [
    {
      key: "det",
      header: "Piste",
      cell: (l) => <strong>{DETECTEURS[l.detecteur] ?? l.detecteur}</strong>,
    },
    { key: "cible", header: "Page ou requête", cell: (l) => l.cible },
    { key: "motif", header: "Pourquoi", cell: (l) => l.motif ?? "—" },
    {
      key: "prio",
      header: "Priorité",
      align: "right",
      cell: (l) => libellePriorite(l.detecteur, decimal(l.priorite)),
    },
  ];
  const aTraiter = lignes.filter((l) => !l.signalement);
  const signalements = lignes.filter((l) => l.signalement);
  return (
    <div className="space-y-6">
      <section aria-labelledby="opp-pistes" className="space-y-2">
        <h2 id="opp-pistes" className="text-base font-semibold">
          Pistes classées par priorité
        </h2>
        <Coupe montrees={aTraiter.length} total={total?.pistes ?? 0} />
        <AdminTable
          columns={colonnes}
          rows={aTraiter}
          getRowId={(l) => l.id}
          emptyState={<AdminEmptyState title="Aucune piste" description="Rien à classer." />}
        />
      </section>
      <section aria-labelledby="opp-signalements" className="space-y-2">
        <h2 id="opp-signalements" className="text-base font-semibold">
          À décider par une personne
        </h2>
        <p className="admin-meta-block">
          Fusionner deux pages, retirer une page de Google : le système ne le fait jamais seul.
        </p>
        <Coupe montrees={signalements.length} total={total?.signalements ?? 0} />
        <AdminTable
          columns={colonnes}
          rows={signalements}
          getRowId={(l) => l.id}
          emptyState={<AdminEmptyState title="Aucun signalement" description="Rien à décider." />}
        />
      </section>
    </div>
  );
}

/** Pour un import en échec ou en cours, les compteurs valent 0 par défaut sans rien mesurer. */
function comptesMesures(statut: string): boolean {
  return statut === "reussi" || statut === "partiel";
}

function Sante({
  modele,
  sitemaps,
}: {
  readonly modele: ModeleActif;
  readonly sitemaps: SitemapsEcran | null;
}) {
  if (modele.imports === null)
    return <Indisponible quoi="L'historique des chargements de chiffres" />;
  const colonnes: AdminTableColumn<ImportEcran>[] = [
    { key: "jour", header: "Jour des chiffres", cell: (l) => jourFr(l.jour) },
    {
      key: "statut",
      header: "Résultat",
      cell: (l) =>
        l.statut === "reussi" ? (
          <AdminBadge tone="success">Réussi</AdminBadge>
        ) : l.statut === "en_cours" ? (
          <AdminBadge tone="info">En cours</AdminBadge>
        ) : l.statut === "partiel" ? (
          <AdminBadge tone="warning">Partiel</AdminBadge>
        ) : (
          <AdminBadge tone="destructive">Échec</AdminBadge>
        ),
    },
    {
      key: "p",
      header: "Pages reçues",
      align: "right",
      cell: (l) => (comptesMesures(l.statut) ? nombre(l.nbLignesPage) : "—"),
    },
    {
      key: "r",
      header: "Recherches reçues",
      align: "right",
      cell: (l) => (comptesMesures(l.statut) ? nombre(l.nbLignesRequete) : "—"),
    },
    { key: "t", header: "Essais", align: "right", cell: (l) => nombre(l.tentatives) },
    { key: "e", header: "Erreur", cell: (l) => libelleErreurImport(l.erreurCode) },
  ];
  return (
    <div className="space-y-2">
      <p className="admin-meta-block">{modele.source.explication}</p>
      <AdminTable
        columns={colonnes}
        rows={modele.imports}
        getRowId={(l) => l.jour}
        caption="Derniers chargements des chiffres de Google"
        emptyState={
          <AdminEmptyState title="Aucun chargement" description="Rien n'a encore été reçu." />
        }
      />
      <SitemapsSante donnees={sitemaps} />
    </div>
  );
}

const ETATS_SOURCE = {
  disponible: { tone: "success", texte: "disponible" },
  en_retard: { tone: "warning", texte: "en retard" },
  indisponible: { tone: "destructive", texte: "indisponible" },
} as const;

/** Messages de retour après un clic. Une valeur inconnue de l'adresse n'affiche rien. */
const RESULTATS: Readonly<Record<string, string>> = {
  valide: "Proposition validée : le texte est publié.",
  refuse: "Proposition refusée : rien n'a changé sur le site.",
  annule: "Modification annulée : l'ancien texte est remis.",
  introuvable: "Proposition introuvable.",
  lecture_deposee: "Lecture mensuelle déposée.",
  correction_validee:
    "Correction validée : un chantier est ouvert pour l'équipe, rien n'a changé sur le site.",
  correction_ecartee: "Correction écartée : rien n'a changé sur le site.",
  correction_remise: "Adresse remise au plan du site.",
  correction_introuvable: "Correction introuvable ou déjà traitée.",
  redirection_creee: "Redirection créée : l'ancienne adresse mène à la nouvelle sous une heure.",
  redirection_annulee:
    "Redirection annulée : l'ancienne adresse répond comme avant sous dix minutes.",
  fusion_annulee_article_archive:
    "Redirection annulée, mais l'article N'EST PAS revenu en ligne : il a été modifié depuis la fusion. Pour le remettre, l'ouvrir dans « Publications ».",
  o8_demarre:
    "Essai démarré : la liste est figée et les témoins sont tirés au sort. Rien n'a changé sur le site.",
  o8_deja_en_cours: "Un essai est déjà en cours : rien n'a changé.",
  o8_trop_peu: "Essai refusé : moins de deux articles à traiter dans ce thème.",
  o8_releve_indisponible: "Essai non démarré : le relevé n'a pas pu être lu, réessayer plus tard.",
  o8_enrichi: "Noté : article enrichi.",
  o8_texte_inchange: "Refusé : le texte de l'article est le même qu'au départ de l'essai.",
  o8_ecarte: "Article écarté de l'essai : rien n'a changé sur le site.",
  o8_fusionne:
    "Articles fusionnés : l'ancienne adresse mène à l'autre article sous une heure. Annulable dans « Redirections en place ».",
  o8_ia_demandee:
    "Réécriture demandée : elle peut ne rien publier. Cliquer « C'est enrichi » une fois le texte changé.",
  o8_ia_eteinte: "La réécriture par l'IA est éteinte : rien n'a été demandé.",
  o8_arrete: "Essai arrêté : les gestes sont fermés, l'historique est gardé.",
  o8_eteint: "L'essai est éteint : rien n'a été fait.",
  o8_redirections_eteintes: "Fusion refusée : l'interrupteur des redirections est éteint.",
  o8_aucun_essai: "Aucun essai en cours : rien n'a changé.",
  o8_gestes_fermes: "Refusé : la période des gestes est terminée.",
  o8_refuse: "Refusé : ce geste n'est pas prévu pour cet article (témoin, ou hors essai).",
  o8_deja_decide: "Cet article a déjà été décidé : rien n'a changé.",
  o8_illisible: "Rien n'a été écrit : l'état de l'essai est illisible.",
  o8_indisponible:
    "Geste peut-être non enregistré : le stockage a répondu en erreur. Vérifier l'état de l'article avant de réessayer.",
  o8_fusion_source_absente: "Fusion refusée : l'article n'est plus en ligne à cette adresse.",
  o8_fusion_deja_renomme:
    "Fusion refusée : cet article a déjà changé d'adresse, ses anciennes adresses se perdraient.",
  o8_fusion_non_permise: "Fusion refusée : seuls des articles du blog peuvent être fusionnés.",
  o8_fusion_cible_invalide:
    "Fusion refusée : la page d'arrivée ne répond pas, est redirigée ou n'est pas indexable.",
  o8_fusion_deja_faite: "Cette adresse est déjà redirigée : rien n'a changé.",
  o8_fusion_deja_annulee: "Fusion refusée : elle a déjà été annulée une fois pour cette adresse.",
  o8_fusion_chaine: "Fusion refusée : elle formerait une chaîne avec une autre redirection.",
  o8_fusion_plafond: "Fusion refusée : 20 redirections par jour au plus, réessayer demain.",
  o8_fusion_eteint: "Fusion refusée : l'interrupteur des redirections est éteint.",
  redirection_introuvable: "Redirection introuvable ou déjà traitée.",
  redirection_non_permise:
    "Redirection refusée : seules les adresses d'articles du blog peuvent être redirigées ici.",
  redirection_boucle:
    "Redirection refusée : l'ancienne et la nouvelle adresse sont les mêmes, elle tournerait en boucle.",
  redirection_source_vivante:
    "Redirection refusée : l'ancienne adresse ne répond plus « introuvable ».",
  redirection_injoignable:
    "Redirection non créée : le site n'a pas répondu à la vérification, réessayer plus tard.",
  redirection_cible_invalide:
    "Redirection refusée : la page d'arrivée ne répond pas, est redirigée ou n'est pas indexable.",
  redirection_deja_faite: "Cette redirection est déjà en place.",
  redirection_deja_annulee:
    "Redirection refusée : elle a déjà été annulée à la main pour cette adresse.",
  redirection_chaine: "Redirection refusée : elle formerait une chaîne avec une autre redirection.",
  redirection_plafond: "Redirection refusée : 20 par jour au plus, réessayer demain.",
  correction_indisponible:
    "Correction non enregistrée : le stockage est indisponible, réessayer plus tard.",
  import_fait: "Export importé.",
  import_deja: "Cet export a déjà été importé : rien n'a changé.",
  import_refuse:
    "Export refusé, rien n'a été écrit : fichier .zip ou .csv de 2 Mo au plus, aperçu ou motif de la Search Console, 1 000 adresses au plus.",
  import_indisponible: "Export non importé : le stockage est indisponible, réessayer plus tard.",
  import_eteint: "Le dépôt d'exports est éteint : rien n'a été écrit.",
  ia_deposee: "Fichier déposé : les chiffres sont à jour.",
  ia_deja_deposee: "Ce fichier est identique au dernier dépôt : rien n'a changé.",
  ia_interdit: "Le dépôt est réservé aux administrateurs : rien n'a été écrit.",
  ia_type_inconnu: "Type de fichier inconnu : rien n'a été écrit.",
  ia_fichier_vide: "Fichier vide ou absent : rien n'a été écrit.",
  ia_fichier_trop_gros: "Fichier trop gros (2 Mo au plus) : rien n'a été écrit.",
  ia_pas_csv:
    "Format non reconnu : ce fichier n'est pas un CSV (classeur Excel, archive, PDF ou page web). Télécharger le fichier CSV depuis l'outil, puis le déposer : rien n'a été écrit.",
  ia_colonnes_google:
    "Colonnes non reconnues : il faut une colonne « Clics » ou « Impressions », et une colonne « Date » ou « Page ». Vérifier que le fichier est bien un export Google et que le type choisi est le bon : rien n'a été écrit.",
  ia_colonnes_bing:
    "Colonnes non reconnues : il faut une colonne « Citations », et une colonne « Date » ou « Page ». Vérifier que le fichier est bien un export Bing et que le type choisi est le bon : rien n'a été écrit.",
  ia_aucune_ligne: "Aucune ligne lisible dans ce fichier : rien n'a été écrit.",
  ia_indisponible: "Fichier non déposé : le stockage est indisponible, réessayer.",
  geo_enregistre:
    "Liste enregistrée : les réponses du panel sont gardées et les mentions comptées.",
  geo_desactive: "Liste enregistrée, collecte désactivée : plus aucune réponse n'est gardée.",
  geo_interdit: "La liste est réservée aux administrateurs : rien n'a été écrit.",
  geo_refuse:
    "Liste refusée, rien n'a été écrit : dix concurrents au plus, un nom par ligne, des domaines valides (jamais celui d'Axion-IA.com).",
  geo_indisponible: "Liste non enregistrée : le stockage est indisponible, réessayer.",
  decision_indisponible:
    "Geste peut-être non enregistré : le stockage a répondu en erreur. Vérifier la liste ci-dessous avant de réessayer.",
  deja_traitee: "Cette proposition a déjà été traitée.",
  eteint: "Le pilotage est éteint : rien n'a été écrit.",
  mode_non_proposition: "Le mode « proposition » n'est pas actif : rien n'a été écrit.",
  arret_urgence: "L'arrêt d'urgence est actif : rien n'a été écrit.",
  expiree: "Cette proposition a expiré.",
  champ_non_autorise: "Ce champ ne peut pas être modifié depuis cet écran.",
  texte_refuse: "Le texte proposé ne passe pas les contrôles : rien n'a été écrit.",
  conflit: "Le texte de la page a changé depuis : rien n'a été écrit.",
  verrou: "Cette page a déjà été modifiée ou annulée récemment (28 jours) : rien n'a été écrit.",
  quota_atteint: "Le quota du jour est atteint.",
  slug_modifie: "L'adresse de la page a changé : rien n'a été écrit.",
  champ_non_gere: "Ce type de modification ne peut pas être annulé ici.",
  avant_absent: "L'ancien texte n'est pas conservé : annulation impossible.",
  maj_validee: "Mise à jour programmée : l'article passera les contrôles avant toute publication.",
  maj_refusee: "Mise à jour refusée : rien ne sera réécrit.",
  maj_introuvable: "Mise à jour introuvable.",
  maj_deja_traitee: "Cette mise à jour a déjà été traitée.",
  maj_interdit: "La réécriture payante est réservée aux administrateurs : rien n'a été écrit.",
  maj_eteint: "La source « opportunités » est éteinte : rien n'a été écrit.",
  maj_file_indisponible: "La file de mise à jour est indisponible : rien n'a été écrit.",
};

interface Props {
  /** Dépenses réservées aux administrateurs : faux pour un éditeur. */
  readonly voitLArgent?: boolean;
  readonly modele: ModelePilotage;
  /** Chargé seulement pour l'onglet « Équipe » (`null` = indisponible). */
  readonly decisions?: DecisionsEcran | null | undefined;
  readonly indexation?: IndexationEcran | null | undefined;
  /** O9-r : rapports « Améliorations » ; absent ou éteint : rien à l'écran. */
  readonly ameliorations?: AmeliorationsEcran | null | undefined;
  /** K5 : motifs d'exclusion par jour (onglet Google) ; `null` = indisponible. */
  readonly motifs?: VueMotifs | null | undefined;
  /** K10 : corrections d'indexation proposées (onglet Équipe) ; `null` = indisponible. */
  readonly corrections?: VueCorrections | null | undefined;
  /** Onglet « Google » : quota du jour de l'API d'indexation des offres (`null` = non chargé). */
  readonly quotaOffres?:
    | { readonly envoyees: number | null; readonly quota: number; readonly allume: boolean }
    | null
    | undefined;
  /** Lot 22 : mises à jour d'articles à valider (onglet Équipe). */
  readonly majArticles?:
    { readonly actif: boolean; readonly lignes: ReadonlyArray<PropositionMaj> } | null | undefined;
  readonly sitemaps?: SitemapsEcran | null | undefined;
  /** Onglet « Santé » : vue du jour déjà construite (`null` = illisible). */
  readonly aujourdhui?: VueAujourdhui | null | undefined;
  /** Onglet « Santé » : alertes envoyées et leur état (`null` = illisible, `undefined` = non chargé). */
  readonly alertesSeo?: ReadonlyArray<LigneAlerteSeo> | null | undefined;
  /** Onglet « Santé » : site réclamé chez Google et Bing. */
  readonly verifications?: ReadonlyArray<VerificationMoteur> | undefined;
  /** Onglet « Santé » : contrôles après mise en ligne (`null` = illisible, absent = non chargé). */
  readonly journalControles?: ReadonlyArray<ReleveControle> | null | undefined;
  /** Onglet « Prospects » : cadre d'audience. */
  readonly audience?: DonneesAudience | undefined;
  /** Onglet « Prospects » : gêne par page (Clarity) ; `undefined` = éteint, `null` = illisible. */
  readonly clarity?: ClarityEcran | null | undefined;
  /** Onglet « Google » : calendrier des mises à jour et baisses expliquées (`null` = illisible ou non chargé). */
  readonly calendrier?: CalendrierGoogle | null | undefined;
  /** Onglet « Google » : résultats enrichis ; `undefined` = bloc éteint, `null` = illisible. */
  readonly apparences?: VueApparences | null | undefined;
  /** Onglet « Google » : contrôle des images ; `undefined` = bloc éteint. */
  readonly controleImages?: Parameters<typeof ControleImages>[0] | undefined;
  /** Onglet « Santé » : pages témoins (G6) ; `null` = illisible, absent = jamais passée. */
  readonly pagesTemoins?: VuePagesTemoins | null | undefined;
  /** Onglet « Google » : résultats lus à l'inspection ; `undefined` = éteint, `null` = illisible. */
  readonly enrichisInspection?: SerieEnrichis | null | undefined;
  /** Onglet « Google » : estimation requête → prospect (`null` = illisible ou non chargée). */
  readonly requeteProspect?: EstimationRequeteProspect | null | undefined;
  /** Onglet « Google » : part marque officielle / heuristique, ou « Classement officiel indisponible ». */
  readonly marqueLibelle?: string | undefined;
  /** Onglet « Prospects » : chiffres déjà lus (`null` = illisible ou rôle sans accès). */
  readonly prospects?: ProspectsEcran | null | undefined;
  /** Onglet « Prospects » : le rôle peut-il voir les demandes ? (administrateurs seulement) */
  readonly prospectsAutorise?: boolean | undefined;
  /** Onglet « Dépenses » : lecture déjà faite, ou `"reserve"` pour un éditeur. */
  readonly depenses?: DonneesDepenses | undefined;
  /** Onglet « Santé » : journal des dépenses de l'équipe pour son feu (`null` = illisible, absent = non chargé ou rôle sans accès). */
  readonly depensesEquipeSante?: JournalEquipe | null | undefined;
  /** Onglet « Santé », administrateurs : état des interrupteurs (absent = non chargé ou rôle sans accès). */
  readonly interrupteurs?: VueInterrupteurs | undefined;
  /** Onglet « Dépenses » : instant de la lecture (ISO). */
  readonly depensesLueLe?: string | undefined;
  /** Onglet « Prospects » : conversions par page d'arrivée × objectif (`null` = illisible, absent = non chargé). */
  readonly prospectsObjectifs?: ProspectsObjectifs | null | undefined;
  /** Onglet « Santé » : pages à pistes classées par valeur prospects (`null` = illisible, absent = non chargé). */
  readonly opportunitesValeur?: ReadonlyArray<OpportunitePageValeur> | null | undefined;
  /** Onglet « Santé » : objectifs chiffrés et tendance (G14) ; `null` = illisible, absent = non chargé. */
  readonly objectifs?: VueObjectifs | null | undefined;
  /** Onglets « Exploration » et « Santé » : inventaire des adresses (`null` = illisible, absent = non chargé). */
  readonly inventaire?: VueInventaire | null | undefined;
  /** Onglet « Exploration », administrateurs : passages des robots (`null` = pas encore de relevé). */
  readonly passagesRobots?: VueRobots | "illisible" | null | undefined;
  /** 404 par robot d'IA : mêmes règles d'accès et mêmes absences que `passagesRobots`. */
  readonly robots404?: VueRobots404 | "illisible" | null | undefined;
  /** Onglet « Google » : notes « citable par une IA », lues une fois (`null` = jamais calculées). */
  readonly notesIa?: NotesParPage | "illisible" | null | undefined;
  /** Onglet « Exploration », administrateurs : sous-domaines relevés (`null` = pas encore). */
  readonly sousDomaines?: ReleveSousDomaines | null | undefined;
  /** Onglet « Exploration » : liste « Sorties du plan » (`null` = illisible, absent = non chargée). */
  readonly sortiesPlan?: VueSortiesPlan | null | undefined;
  /** R12, onglets « Exploration » et « Santé » : contrôles de la CI (`null` = illisible, absent = non chargé). */
  readonly controlesCi?: ReadonlyArray<LigneControle> | null | undefined;
  /** Onglet « Exploration » : relevés des sondes (`null` = pas encore mesuré, absent = non chargé). */
  readonly releveSondes?: ReleveSondesEcran | null | undefined;
  /** Onglet « Santé » : PageSpeed bureau (`null` = pas encore mesuré, absent = non chargé). */
  readonly psiBureau?: PsiBureau | null | undefined;
  /** Onglet « Exploration » : relevé horaire Cloudflare (`null` = illisible, absent = non chargé). */
  readonly horaire?: VueHoraire | null | undefined;
  /** Onglet « Exploration » : bloc « Plans du site » (`null` = illisible, absent = non chargé). */
  readonly plansDuSite?: VuePlans | null | undefined;
  /** Onglet « IA et Bing » : la clé IndexNow est-elle en place ? */
  readonly indexNowConfigure?: boolean | undefined;
  /** Onglet « IA et Bing » : robots d'IA, Bing par page, envois IndexNow (`null` = non chargé). */
  readonly iaBing?: DonneesIaBing | null | undefined;
  /** Onglet « IA et Bing », administrateurs : envois à Bing par expéditeur (`null` = illisible). */
  readonly envoisBing?: ReadonlyArray<EnvoiBing> | null | undefined;
  /** Même onglet, administrateurs : actualités de plus de 90 jours en ligne (`null` = illisible). */
  readonly actualitesAnciennes?: number | null | undefined;
  readonly resultat?: string | undefined;
  readonly adminPrefix: string;
  readonly onglet?: string | undefined;
  /** P-images-1 : `undefined` = éteint (bloc absent), `null` = illisible. */
  readonly imagesVideos?: VueImagesVideos | null | undefined;
  /** P-dc-5 : `undefined` éteint (bloc absent). */
  readonly articlesVille?: ReleveArticlesVille | "a-calculer" | null | undefined;
  /** O8 : essai « articles explorés » (onglet Équipe) ; `undefined` = éteint, bloc absent. */
  readonly explorees?: DonneesExplorees | undefined;
  /** Filtre de la liste des pages (onglet « Google »). */
  readonly type?: string | undefined;
}

function Section({
  id,
  titre,
  children,
}: {
  readonly id: string;
  readonly titre: string;
  readonly children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="text-lg font-semibold">
        {titre}
      </h2>
      {children}
    </section>
  );
}

function SuiviEteint() {
  return (
    <AdminEmptyState
      title="Suivi éteint"
      description="Le suivi des résultats dans Google n'est pas activé sur ce serveur. Rien n'est collecté, rien n'est modifié."
    />
  );
}

export function PilotageV2({
  modele,
  decisions = null,
  majArticles = null,
  indexation = null,
  ameliorations = { etat: "eteint" },
  motifs = null,
  corrections = null,
  quotaOffres = null,
  sitemaps = null,
  aujourdhui = null,
  verifications = [],
  journalControles,
  audience,
  clarity,
  prospects = null,
  prospectsAutorise = false,
  depenses,
  depensesLueLe,
  depensesEquipeSante,
  interrupteurs,
  indexNowConfigure = false,
  iaBing = null,
  envoisBing,
  actualitesAnciennes,
  passagesRobots,
  robots404,
  notesIa = null,
  prospectsObjectifs,
  calendrier = null,
  apparences,
  controleImages,
  pagesTemoins,
  enrichisInspection,
  requeteProspect = null,
  marqueLibelle,
  opportunitesValeur,
  objectifs,
  inventaire,
  sousDomaines,
  sortiesPlan,
  controlesCi,
  horaire,
  releveSondes,
  psiBureau,
  imagesVideos,
  plansDuSite,
  articlesVille,
  explorees,
  voitLArgent = false,
  alertesSeo,
  resultat,
  adminPrefix,
  onglet,
  type,
}: Props) {
  const base = `/fr/${adminPrefix}/content-gen/pilotage`;
  const filAriane = (
    <AdminBreadcrumbs
      items={[{ label: "Console", href: `/fr/${adminPrefix}` }, { label: "Visibilité" }]}
    />
  );
  const actif = resoudreOnglet(onglet);
  // L'interrupteur ne coupe que ce que nourrit la Search Console ; l'audience, les vérifications,
  // les visites d'IA et IndexNow n'en dépendent pas et restent visibles s'il est éteint.
  const m = modele.etat === "actif" ? modele : null;
  const etat = m ? ETATS_SOURCE[m.source.etat] : null;
  // `new Date()` au rendu : sûr tant que `page.tsx` reste `force-dynamic` (il l'est). Si la page devenait
  // mise en cache, passer l'heure en prop depuis le serveur, sinon les périmés seraient figés.
  const maintenantIso = new Date().toISOString();
  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Visibilité"
        breadcrumbs={filAriane}
        description="Comment le site se comporte dans Google, Bing et les IA. Seul l'onglet « Équipe » permet d'agir, et tout changement du site demande une confirmation."
        meta={
          <span className="flex flex-wrap items-center gap-2">
            {m && etat ? (
              <>
                <AdminBadge tone="info">{MODES[m.mode]}</AdminBadge>
                <span>
                  Chiffres de Google : <AdminBadge tone={etat.tone}>{etat.texte}</AdminBadge>
                </span>
                {m.donneesJusquAu ? (
                  <span>Données jusqu&apos;au {jourCourt(m.donneesJusquAu)}</span>
                ) : null}
              </>
            ) : (
              <AdminBadge tone="warning">Suivi Google éteint</AdminBadge>
            )}
          </span>
        }
      />
      <AdminFilterTabs
        label="Sections de la visibilité"
        className="mb-4"
        current={actif}
        options={ONGLETS.map((o) => ({
          value: o.cle,
          label: o.libelle,
          href: `${base}?onglet=${o.cle}`,
        }))}
      />
      {resultat && RESULTATS[resultat] ? (
        <p role="status" className="mb-3 text-sm font-semibold">
          {RESULTATS[resultat]}
        </p>
      ) : null}
      {actif === "sante" ? (
        <div className="space-y-8">
          <Section id="sec-aujourdhui" titre="Aujourd'hui">
            {aujourdhui === null ? (
              <Indisponible quoi="Le résumé du jour" />
            ) : (
              <>
                <SanteFeux
                  vue={aujourdhui}
                  base={base}
                  maintenant={maintenantIso}
                  opportunites={opportunitesValeur}
                  inventaire={inventaire}
                  depensesEquipe={depensesEquipeSante}
                  controlesCi={controlesCi}
                  psiBureau={psiBureau}
                />
                <Aujourdhui vue={aujourdhui} base={base} listes={false} />
              </>
            )}
          </Section>
          {alertesSeo !== undefined ? (
            <Section id="sec-alertes-seo" titre="Alertes envoyées">
              {alertesSeo === null ? (
                <Indisponible quoi="La liste des alertes" />
              ) : (
                <AlertesSeoEtats lignes={alertesSeo} />
              )}
            </Section>
          ) : null}
          {objectifs !== undefined ? <ObjectifsTendance vue={objectifs} base={base} /> : null}
          <VerificationsMoteurs verifications={verifications} />
          {pagesTemoins !== undefined ? (
            <Section id="sec-temoins" titre="Pages témoins après chaque mise en ligne">
              <PagesTemoins vue={pagesTemoins} />
            </Section>
          ) : null}
          <JournalMisesEnLigne journal={journalControles} />
          <Section id="sec-fiabilite" titre="Fiabilité des chiffres">
            {m ? <Sante modele={m} sitemaps={sitemaps} /> : <SuiviEteint />}
          </Section>
          {interrupteurs !== undefined ? (
            <Section id="sec-interrupteurs" titre="Interrupteurs du suivi">
              <EtatInterrupteurs vue={interrupteurs} />
            </Section>
          ) : null}
        </div>
      ) : null}
      {actif === "prospects" ? (
        <div className="space-y-8">
          {prospectsObjectifs !== undefined ? (
            <ProspectsObjectifsBloc donnees={prospectsObjectifs} />
          ) : null}
          {clarity !== undefined ? <ClarityBloc donnees={clarity} /> : null}
          {audience ? <AudienceSite audience={audience} /> : null}
          <div id="bloc-prospects">
            {prospectsAutorise ? (
              <Prospects donnees={prospects} />
            ) : (
              <AdminEmptyState
                title="Réservé aux administrateurs"
                description="Les prospects et les demandes de contact ne sont visibles que par les administrateurs."
              />
            )}
          </div>
        </div>
      ) : null}
      {actif === "google" && !m ? <SuiviEteint /> : null}
      {actif === "google" && m ? (
        <div className="space-y-8">
          <Section id="sec-resultats" titre="Résultats par type de page">
            <VueEnsemble modele={m} />
          </Section>
          <Section id="sec-calendrier" titre="Mises à jour de Google et baisses">
            <CalendrierGoogleBloc donnees={calendrier} />
          </Section>
          {imagesVideos !== undefined ? (
            <Section id="sec-images" titre="Images et vidéos">
              <ImagesVideos donnees={imagesVideos} />
            </Section>
          ) : null}
          {/* Ancre à part : la section est absente quand l'archive est éteinte. */}
          <div id="bloc-enrichis">
            {apparences !== undefined || enrichisInspection !== undefined ? (
              <Section id="sec-enrichis" titre="Résultats enrichis">
                {apparences !== undefined ? <ResultatsEnrichis donnees={apparences} /> : null}
                {enrichisInspection !== undefined ? (
                  <EnrichisInspection donnees={enrichisInspection} />
                ) : null}
              </Section>
            ) : null}
          </div>
          {controleImages ? (
            <Section id="sec-controle-images" titre="Contrôle des images">
              <ControleImages {...controleImages} />
            </Section>
          ) : null}
          <Section id="sec-pages" titre="Pages du site">
            <Pages lignes={m.pages} base={base} type={type} notes={notesIa} />
          </Section>
          {articlesVille !== undefined ? (
            <Section id="sec-articles-ville" titre="Articles « mot-clé + ville »">
              <ArticlesVille
                releve={articlesVille}
                lienCalcul={`/fr/${adminPrefix}/content-gen/pilotage?onglet=google&releve=villes#sec-articles-ville`}
              />
            </Section>
          ) : null}
          <Section id="sec-recherches" titre="Recherches des internautes">
            <Requetes lignes={m.requetes} marqueLibelle={marqueLibelle} />
          </Section>
          <Section id="sec-prospects-requetes" titre="Recherches et prospects (estimé)">
            {prospectsAutorise ? (
              <RequeteProspect donnees={requeteProspect} />
            ) : (
              <AdminEmptyState
                title="Réservé aux administrateurs"
                description="Les recherches qui amènent des demandes de contact ne sont visibles que par les administrateurs."
              />
            )}
          </Section>
          <Section id="sec-trouvees" titre="Pages présentes dans Google">
            {quotaOffres ? <QuotaIndexationOffres {...quotaOffres} /> : null}
            <Indexation donnees={indexation} />
            <Ameliorations donnees={ameliorations} />
            <MotifsGoogle donnees={motifs} />
            {/* V2-5 : dépôt d'un export « Pages » ; le résultat s'affiche par `RESULTATS`. */}
            <ImportGsc autorise={prospectsAutorise} />
          </Section>
        </div>
      ) : null}
      {actif === "exploration" ? (
        <div className="space-y-6">
          <div id="expl-inventaire">
            <Exploration inventaire={inventaire} adminPrefix={adminPrefix} sorties={sortiesPlan} />
          </div>
          {/* Ancre à part : les passages des robots manquent à un éditeur, la section suivante non. */}
          <div id="expl-releves" className="space-y-6">
            {passagesRobots !== undefined ? <PassagesRobots vue={passagesRobots} /> : null}
            {robots404 !== undefined ? <Robots404 vue={robots404} /> : null}
            {releveSondes !== undefined ? <RedirectionsEtRendu releve={releveSondes} /> : null}
          </div>
          <ControlesCi lignes={controlesCi} />
          <AnalytiqueHoraire vue={horaire} />
          {sousDomaines !== undefined ? <SousDomaines releve={sousDomaines} /> : null}
          <PlansDuSite vue={plansDuSite} />
        </div>
      ) : null}
      {actif === "ia-bing" ? (
        <div className="space-y-8">
          <Section id="sec-citabilite" titre="Note de citabilité">
            <MoteursIa />
          </Section>
          <VisitesIA />
          <Section id="sec-robots" titre="Robots d'IA">
            <RobotsIaBloc donnees={iaBing?.robots ?? null} />
          </Section>
          <Section id="sec-bing" titre="Bing">
            <BingBloc donnees={iaBing?.bing ?? null} />
            {iaBing?.releveBing !== undefined ? (
              <ReleveBingBlocs donnees={iaBing.releveBing} />
            ) : null}
            {envoisBing !== undefined ? <EnvoisBingBloc donnees={envoisBing} /> : null}
            {actualitesAnciennes !== undefined ? (
              <ActualitesAnciennesBloc nombre={actualitesAnciennes} />
            ) : null}
            {iaBing?.temoinBing !== undefined ? (
              <SuiviDemandesBingBloc donnees={iaBing.temoinBing} />
            ) : null}
            {iaBing?.sources !== undefined ? <SourcesTraficBloc donnees={iaBing.sources} /> : null}
          </Section>
          <div id="bloc-citations-ia" className="space-y-8">
            {iaBing?.panelIa !== undefined ? (
              <Section id="sec-panel-ia" titre="Citations dans les réponses d'IA">
                <PanelIaBloc donnees={iaBing.panelIa} />
              </Section>
            ) : null}
            <Section id="sec-geo-concurrents" titre="Concurrents dans les réponses d'IA">
              <GeoConcurrentsBloc
                donnees={iaBing?.geoConcurrents ?? null}
                saisie={iaBing?.saisieConcurrents ?? null}
                peutModifier={voitLArgent}
              />
            </Section>
          </div>
          <Section id="sec-ia-generative" titre="Réponses d'IA : Google et Bing">
            <IaGoogleApiBloc donnees={iaBing?.iaGoogleApi ?? null} />
            <IaGenerativeBloc
              source="google"
              donnees={iaBing?.iaGenerative?.google ?? null}
              peutDeposer={voitLArgent}
            />
            <IaGenerativeBloc
              source="bing"
              donnees={iaBing?.iaGenerative?.bing ?? null}
              peutDeposer={voitLArgent}
            />
          </Section>
          <Section id="sec-indexnow" titre="IndexNow">
            <IndexNowJoursBloc donnees={iaBing?.indexNow ?? null} />
            <IndexNowBloc cleConfiguree={indexNowConfigure} />
          </Section>
        </div>
      ) : null}
      {actif === "equipe" && !m ? <SuiviEteint /> : null}
      {actif === "equipe" && m ? (
        <div className="space-y-8">
          <Section id="sec-pistes" titre="Pistes d'amélioration">
            <Opportunites lignes={m.opportunites} total={m.opportunitesTotal} />
          </Section>
          <Section id="sec-avalider" titre="À valider">
            <Propositions
              lignes={decisions?.propositions ?? null}
              observation={m.mode === "observation"}
            />
            <MajArticles donnees={majArticles} autorise={voitLArgent === true} />
            <CorrectionsIndexationVue donnees={corrections} autorise={prospectsAutorise} />
            {explorees ? (
              <ArticlesExplores
                donnees={explorees}
                autorise={prospectsAutorise}
                adminPrefix={adminPrefix}
                lienCalcul={`/fr/${adminPrefix}/content-gen/pilotage?onglet=equipe&releve=explorees#sec-avalider`}
              />
            ) : null}
          </Section>
          <Section id="sec-publies" titre="Changements publiés">
            <EnMesure lignes={decisions?.enMesure ?? null} />
          </Section>
          <Section id="sec-rapports" titre="Rapports de l'équipe">
            <EquipeSeo voitLArgent={voitLArgent} />
          </Section>
        </div>
      ) : null}
      {actif === "depenses" ? (
        depenses === undefined ? (
          <Indisponible quoi="Les dépenses" />
        ) : (
          <Depenses donnees={depenses} lueLe={depensesLueLe ?? new Date().toISOString()} />
        )
      ) : null}
    </AdminPageShell>
  );
}
