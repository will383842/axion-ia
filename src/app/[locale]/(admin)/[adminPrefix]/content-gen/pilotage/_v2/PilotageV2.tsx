// Écran « Pilotage SEO & IA » (P8) — LECTURE SEULE, mode observation.
// Composants serveur. Une valeur inconnue s'écrit « indisponible », jamais 0.

import Link from "next/link";
import {
  AdminBadge,
  AdminCard,
  AdminEmptyState,
  AdminPageHeader,
  AdminPageShell,
  AdminTable,
} from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { TYPES_PAGE } from "@/server/seo-pilotage/donnees/types-page";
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
import { MajArticles } from "./MajArticles";
import { Propositions } from "./Propositions";
import type { PropositionMaj } from "@/server/content-gen/quality/source-opportunites";
import { Indexation, SitemapsSante } from "./Indexation";
import { EquipeSeo } from "./EquipeSeo";
import { Aujourdhui } from "./Aujourdhui";
import type { VueAujourdhui } from "@/server/seo-pilotage/ecran/aujourdhui";
import type { IndexationEcran, SitemapsEcran } from "@/server/seo-pilotage/ecran/indexation";

export const ONGLETS = [
  { cle: "aujourdhui", libelle: "Aujourd'hui" },
  { cle: "ensemble", libelle: "Résultats par type de page" },
  { cle: "pages", libelle: "Pages du site" },
  { cle: "requetes", libelle: "Recherches des internautes" },
  { cle: "opportunites", libelle: "Pistes d'amélioration" },
  { cle: "propositions", libelle: "À valider" },
  { cle: "en_mesure", libelle: "Changements publiés" },
  { cle: "indexation", libelle: "Pages présentes dans Google" },
  { cle: "moteurs_ia", libelle: "Citations par les IA" },
  { cle: "sante", libelle: "Fiabilité des chiffres" },
  { cle: "equipe", libelle: "Rapports de l'équipe" },
] as const;
type CleOnglet = (typeof ONGLETS)[number]["cle"];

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

function Pages({
  lignes,
  base,
  type,
}: {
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
      cell: () => <span className="admin-meta-block">pas encore mesurée</span>,
    },
  ];
  return (
    <div className="space-y-3">
      <nav aria-label="Filtrer par type de page" className="flex flex-wrap gap-2 text-sm">
        <Link
          href={`${base}?onglet=pages`}
          aria-current={type === undefined || type === "" ? "true" : undefined}
          className={type === undefined || type === "" ? "font-bold underline" : undefined}
        >
          Tous
        </Link>
        {TYPES_PAGE.map((t) => (
          <Link
            key={t}
            href={`${base}?onglet=pages&type=${encodeURIComponent(t)}`}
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
    </div>
  );
}

function Requetes({ lignes }: { readonly lignes: LigneRequeteEcran[] | null }) {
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

function Opportunites({ lignes }: { readonly lignes: OpportuniteEcran[] | null }) {
  if (lignes === null) return <Indisponible quoi="Les opportunités" />;
  if (lignes.length === 0) {
    return (
      <AdminEmptyState
        title="Aucune opportunité pour l'instant"
        description="Le calcul de la semaine n'a rien enregistré. En mode observation, rien n'est modifié sur le site."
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
    { key: "prio", header: "Priorité", align: "right", cell: (l) => decimal(l.priorite) },
  ];
  const aTraiter = lignes.filter((l) => !l.signalement);
  const signalements = lignes.filter((l) => l.signalement);
  return (
    <div className="space-y-6">
      <section aria-labelledby="opp-pistes" className="space-y-2">
        <h2 id="opp-pistes" className="text-base font-semibold">
          Pistes classées par priorité
        </h2>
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
    { key: "e", header: "Erreur", cell: (l) => l.erreurCode ?? "—" },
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
  lecture_refusee:
    "Lecture refusée, rien n'a été écrit : une note est obligatoire pour « À signaler » et les 10 réponses Copilot sont exigées.",
  lecture_indisponible: "Lecture non déposée : le stockage est indisponible, réessayer.",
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
  maj_eteint: "La source « opportunités » est éteinte : rien n'a été écrit.",
  maj_file_indisponible: "La file de mise à jour est indisponible : rien n'a été écrit.",
};

interface Props {
  readonly modele: ModelePilotage;
  /** Chargé seulement pour les onglets « Propositions » et « En mesure » (`null` = indisponible). */
  readonly decisions?: DecisionsEcran | null | undefined;
  readonly indexation?: IndexationEcran | null | undefined;
  /** Lot 22 : mises à jour d'articles à valider (onglet Propositions). */
  readonly majArticles?:
    { readonly actif: boolean; readonly lignes: ReadonlyArray<PropositionMaj> } | null | undefined;
  readonly sitemaps?: SitemapsEcran | null | undefined;
  /** Onglet « Aujourd'hui » : vue déjà construite (`null` = illisible). */
  readonly aujourdhui?: VueAujourdhui | null | undefined;
  readonly resultat?: string | undefined;
  readonly adminPrefix: string;
  readonly onglet?: string | undefined;
  /** Filtre de l'onglet « Pages du site ». */
  readonly type?: string | undefined;
}

export function PilotageV2({
  modele,
  decisions = null,
  majArticles = null,
  indexation = null,
  sitemaps = null,
  aujourdhui = null,
  resultat,
  adminPrefix,
  onglet,
  type,
}: Props) {
  const base = `/fr/${adminPrefix}/content-gen/pilotage`;
  if (modele.etat === "eteint") {
    return (
      <AdminPageShell>
        <AdminPageHeader title="Pilotage SEO & IA" />
        <AdminEmptyState
          title="Pilotage éteint"
          description="Le suivi des résultats dans Google n'est pas activé sur ce serveur. Rien n'est collecté, rien n'est modifié."
        />
      </AdminPageShell>
    );
  }
  const actif: CleOnglet = ONGLETS.some((o) => o.cle === onglet)
    ? (onglet as CleOnglet)
    : "aujourdhui";
  const etat = ETATS_SOURCE[modele.source.etat];
  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Pilotage SEO & IA"
        description="Comment le site se comporte dans Google. Seuls les onglets « À valider » et « Changements publiés » permettent d'agir, et tout changement du site demande une confirmation."
        meta={
          <span className="flex flex-wrap items-center gap-2">
            <AdminBadge tone="info">{MODES[modele.mode]}</AdminBadge>
            <span>
              Chiffres de Google : <AdminBadge tone={etat.tone}>{etat.texte}</AdminBadge>
            </span>
            {modele.donneesJusquAu ? (
              <span>Données jusqu&apos;au {jourCourt(modele.donneesJusquAu)}</span>
            ) : null}
          </span>
        }
      />
      <nav aria-label="Sections du pilotage" className="mb-4 flex flex-wrap gap-2 text-sm">
        {ONGLETS.map((o) => (
          <Link
            key={o.cle}
            href={`${base}?onglet=${o.cle}`}
            aria-current={o.cle === actif ? "page" : undefined}
            className={
              o.cle === actif
                ? "rounded bg-[color:var(--color-admin-accent)] px-3 py-1 font-semibold text-white"
                : "rounded border border-[color:var(--color-admin-accent)] px-3 py-1 text-[color:var(--color-admin-accent)]"
            }
          >
            {o.libelle}
          </Link>
        ))}
      </nav>
      {resultat && RESULTATS[resultat] ? (
        <p role="status" className="mb-3 text-sm font-semibold">
          {RESULTATS[resultat]}
        </p>
      ) : null}
      {actif === "aujourdhui" ? (
        aujourdhui === null ? (
          <Indisponible quoi="Le résumé du jour" />
        ) : (
          <Aujourdhui vue={aujourdhui} base={base} />
        )
      ) : null}
      {actif === "ensemble" ? <VueEnsemble modele={modele} /> : null}
      {actif === "pages" ? <Pages lignes={modele.pages} base={base} type={type} /> : null}
      {actif === "requetes" ? <Requetes lignes={modele.requetes} /> : null}
      {actif === "opportunites" ? <Opportunites lignes={modele.opportunites} /> : null}
      {actif === "propositions" ? <Propositions lignes={decisions?.propositions ?? null} /> : null}
      {actif === "propositions" ? <MajArticles donnees={majArticles} /> : null}
      {actif === "en_mesure" ? <EnMesure lignes={decisions?.enMesure ?? null} /> : null}
      {actif === "indexation" ? <Indexation donnees={indexation} /> : null}
      {actif === "moteurs_ia" ? <MoteursIa /> : null}
      {actif === "equipe" ? <EquipeSeo /> : null}
      {actif === "sante" ? <Sante modele={modele} sitemaps={sitemaps} /> : null}
    </AdminPageShell>
  );
}
