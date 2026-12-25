// Onglet « IA et Bing » : visites des robots d'IA, Bing par page et par semaine, envois IndexNow
// par jour. Composants serveur, courbes SVG rendues côté serveur (AdminCourbe) : +0 Ko de
// JavaScript client. Une source illisible s'écrit « indisponible », une série sans relevé « pas
// encore de relevé », un relevé trop ancien « périmé » : jamais un zéro ni un faux vert.

import { AdminCard, AdminEmptyState, AdminTable } from "@/components/admin/ui";
import type { AdminTableColumn } from "@/components/admin/ui";
import { AdminFeu } from "@/components/admin/ui/AdminFeu";
import { AdminCourbe } from "@/components/admin/ui/charts";
import type {
  BingSemaines,
  IndexNowJours,
  MoteurPanelIa,
  PanelIaEcran,
  ReleveBingEcran,
  RobotsIa,
} from "@/server/seo-pilotage/lecture-unique/ia-bing";
import type { EnvoiBing } from "@/server/seo-pilotage/lecture-unique/envois-bing";
import type { ResumeSuiviBing } from "@/server/seo-pilotage/bing/temoin";
import type { SourcesEcran } from "@/server/seo-pilotage/sources-trafic/historique";

const nf = new Intl.NumberFormat("fr-FR");
const nombre = (n: number): string => nf.format(n);
const decimal = (n: number): string =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(n);
const jourCourt = (iso: string): string => {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
};

const FAMILLES: Readonly<Record<string, string>> = {
  entrainement: "Apprentissage",
  recherche: "Recherche",
  utilisateur: "À la demande d'une personne",
};

function Indisponible({ titre }: { readonly titre: string }) {
  return (
    <AdminCard>
      <h3 className="text-base font-semibold">{titre}</h3>
      <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
        <AdminFeu etat="indisponible" /> La donnée n&apos;a pas pu être lue pour l&apos;instant. Ce
        n&apos;est pas un zéro.
      </p>
    </AdminCard>
  );
}

function NoteTronque() {
  return (
    <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
      Relevé tronqué : la limite de lignes lues est atteinte, les chiffres les plus anciens peuvent
      être sous-comptés.
    </p>
  );
}

export function RobotsIaBloc({ donnees }: { readonly donnees: RobotsIa | null }) {
  const titre = "Visites des robots d'IA";
  if (donnees === null) return <Indisponible titre={titre} />;
  const colonnes: AdminTableColumn<RobotsIa["parRobot"][number]>[] = [
    { key: "robot", header: "Robot", cell: (l) => <strong>{l.robot}</strong> },
    { key: "fam", header: "Rôle", cell: (l) => FAMILLES[l.famille] ?? l.famille },
    { key: "n", header: "Passages", align: "right", cell: (l) => nombre(l.total) },
  ];
  return (
    <AdminCard>
      <div className="space-y-3">
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="admin-meta-block">
          Passages des robots des IA sur le site, par jour, sur les {donnees.jours.length} derniers
          jours finis. Source : relevé Cloudflare.
        </p>
        {donnees.etat === "vide" ? (
          <AdminFeu etat="indisponible" libelle="Pas encore de relevé" />
        ) : donnees.perime ? (
          <AdminFeu etat="perime" />
        ) : (
          <AdminFeu etat="ok" />
        )}
        {donnees.dernierReleve !== null ? (
          <p className="admin-meta-block">Dernier relevé : {jourCourt(donnees.dernierReleve)}</p>
        ) : null}
        {donnees.tronque ? <NoteTronque /> : null}
        <AdminCourbe
          titre="Passages des robots d'IA par jour"
          series={[{ nom: "Passages", valeurs: donnees.parJour }]}
          etiquettes={donnees.jours.map(jourCourt)}
          vide="Pas encore de relevé des robots d'IA."
        />
        {donnees.parRobot.length > 0 ? (
          <AdminTable
            columns={colonnes}
            rows={[...donnees.parRobot]}
            getRowId={(l) => l.robot}
            caption={`Passages par robot sur ${donnees.jours.length} jours`}
          />
        ) : null}
      </div>
    </AdminCard>
  );
}

export function BingBloc({ donnees }: { readonly donnees: BingSemaines | null }) {
  const titre = "Bing, page par page";
  if (donnees === null) return <Indisponible titre={titre} />;
  const colonnes: AdminTableColumn<BingSemaines["pages"][number]>[] = [
    { key: "page", header: "Page", cell: (l) => <span className="break-all">{l.page}</span> },
    { key: "c", header: "Clics", align: "right", cell: (l) => nombre(l.clics) },
    { key: "i", header: "Affichages", align: "right", cell: (l) => nombre(l.impressions) },
    {
      key: "p",
      header: "Position moyenne",
      align: "right",
      cell: (l) => (l.position === null ? "indisponible" : decimal(l.position)),
    },
  ];
  return (
    <AdminCard>
      <div className="space-y-3">
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="admin-meta-block">
          Clics et affichages dans Bing, semaine par semaine
          {donnees.semaines.length > 0
            ? ` (${donnees.semaines.length} dernières semaines relevées)`
            : ""}
          .
        </p>
        {donnees.etat === "vide" ? (
          <AdminFeu etat="indisponible" libelle="Pas encore de relevé" />
        ) : donnees.perime ? (
          <AdminFeu etat="perime" />
        ) : (
          <AdminFeu etat="ok" />
        )}
        {donnees.derniereSemaine !== null ? (
          <p className="admin-meta-block">
            Dernière semaine relevée : celle du {jourCourt(donnees.derniereSemaine)}
          </p>
        ) : null}
        {donnees.tronque ? <NoteTronque /> : null}
        <AdminCourbe
          titre="Bing : clics et affichages par semaine"
          series={[
            { nom: "Clics", valeurs: donnees.clics },
            { nom: "Affichages", valeurs: donnees.impressions },
          ]}
          axeSecondaire
          etiquettes={donnees.semaines.map(jourCourt)}
          vide="Pas encore de relevé Bing."
        />
        {donnees.etat === "ok" ? (
          <AdminTable
            columns={colonnes}
            rows={[...donnees.pages]}
            getRowId={(l) => l.page}
            caption="Pages les plus cliquées dans Bing, dernière semaine relevée"
            emptyState={<AdminEmptyState title="Aucune page" description="Rien à afficher ici." />}
          />
        ) : null}
      </div>
    </AdminCard>
  );
}

export function IndexNowJoursBloc({ donnees }: { readonly donnees: IndexNowJours | null }) {
  const titre = "Envois IndexNow par jour";
  if (donnees === null) return <Indisponible titre={titre} />;
  return (
    <AdminCard>
      <div className="space-y-3">
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="admin-meta-block">
          Pages signalées aux moteurs à la publication, sur les {donnees.jours.length} derniers
          jours. Un jour sans envoi vaut 0 ; un envoi non parti (clé absente, file indisponible) est
          compté à part.
        </p>
        {donnees.etat === "vide" ? (
          <AdminFeu etat="indisponible" libelle="Pas encore de relevé" />
        ) : donnees.totalEchecs > 0 ? (
          <AdminFeu
            etat="attention"
            libelle={`${donnees.totalEchecs} envoi${donnees.totalEchecs > 1 ? "s" : ""} non parti${donnees.totalEchecs > 1 ? "s" : ""}`}
          />
        ) : (
          // IndexNow est événementiel (un envoi par publication) : pas de péremption, mais le feu
          // dit quand est parti le dernier envoi, pour qu'un vert ne cache pas trois semaines de silence.
          <AdminFeu
            etat="ok"
            libelle={
              donnees.dernierEnvoi
                ? `Dernier envoi le ${jourCourt(donnees.dernierEnvoi)}`
                : "Aucun envoi parti sur la période"
            }
          />
        )}
        {donnees.tronque ? <NoteTronque /> : null}
        <AdminCourbe
          titre="Envois IndexNow par jour"
          series={[
            { nom: "Envois", valeurs: donnees.envois },
            { nom: "Non partis", valeurs: donnees.echecs },
          ]}
          etiquettes={donnees.jours.map(jourCourt)}
          vide="Pas encore d'envoi IndexNow dans le journal."
        />
        {donnees.etat === "ok" ? (
          <p className="admin-meta-block">
            Total sur la période : {nombre(donnees.totalEnvois)} envoi
            {donnees.totalEnvois > 1 ? "s" : ""}, {nombre(donnees.totalEchecs)} non parti
            {donnees.totalEchecs > 1 ? "s" : ""}.
          </p>
        ) : null}
      </div>
    </AdminCard>
  );
}

const ERREURS_BING: ReadonlyArray<readonly [string, string]> = [
  ["pages_en_erreur", "Pages en erreur"],
  ["pages_issue_4xx", "Erreurs 4xx"],
  ["pages_issue_5xx", "Erreurs 5xx"],
  ["pages_issue_301", "Redirections 301"],
  ["pages_issue_302", "Redirections 302"],
  ["pages_issue_robots", "Bloquées par robots.txt"],
  ["pages_issue_robots_importante", "Importantes et bloquées"],
  ["pages_issue_malware", "Logiciel malveillant"],
];
const PLANS_BING: ReadonlyArray<readonly [string, string]> = [
  ["plans_total", "Plans connus"],
  ["plans_en_erreur", "Plans en erreur"],
];
const QUOTA_BING: ReadonlyArray<readonly [string, string]> = [
  ["quota_soumission_jour", "Restant aujourd'hui"],
  ["quota_soumission_mois", "Restant ce mois"],
];

function CompteursBing({
  titre,
  donnees,
  lignes,
}: {
  readonly titre: string;
  readonly donnees: ReleveBingEcran;
  readonly lignes: ReadonlyArray<readonly [string, string]>;
}) {
  // Quota : 0 restant. Sinon tout compteur d'erreur au-dessus de zéro (les plans connus n'en sont pas).
  const quota = lignes.some(([cle]) => cle.startsWith("quota_"));
  const signale = lignes.some(([cle]) => {
    const n = donnees.dernier[cle];
    return quota ? n === 0 : cle !== "plans_total" && (n ?? 0) > 0;
  });
  return (
    <AdminCard>
      <h3 className="text-base font-semibold">{titre}</h3>
      {donnees.dernier["cle_refusee"] === 1 ? (
        <AdminFeu etat="alerte" libelle="Clé Bing refusée" />
      ) : donnees.etat === "vide" ? (
        <AdminFeu etat="indisponible" libelle="Pas encore de relevé" />
      ) : donnees.perime ? (
        <AdminFeu etat="perime" />
      ) : !lignes.some(([cle]) => cle in donnees.dernier) ? (
        <AdminFeu etat="indisponible" />
      ) : signale ? (
        <AdminFeu
          etat="attention"
          libelle={quota ? "Quota épuisé" : "Erreurs signalées par Bing"}
        />
      ) : (
        <AdminFeu etat="ok" />
      )}
      {donnees.dernierReleve !== null ? (
        <p className="admin-meta-block">Relevé du {jourCourt(donnees.dernierReleve)}</p>
      ) : null}
      <dl className="text-sm">
        {lignes.map(([cle, libelle]) => (
          <div key={cle} className="flex justify-between gap-4">
            <dt>{libelle}</dt>
            <dd>{cle in donnees.dernier ? nombre(donnees.dernier[cle]!) : "non lu"}</dd>
          </div>
        ))}
      </dl>
    </AdminCard>
  );
}

export function ReleveBingBlocs({ donnees }: { readonly donnees: ReleveBingEcran | null }) {
  if (donnees === null) return <Indisponible titre="Relevé Bing quotidien" />;
  return (
    <>
      <CompteursBing titre="Erreurs d'exploration Bing" donnees={donnees} lignes={ERREURS_BING} />
      <CompteursBing titre="Sitemaps chez Bing" donnees={donnees} lignes={PLANS_BING} />
      <CompteursBing titre="Quota de soumission Bing" donnees={donnees} lignes={QUOTA_BING} />
      {donnees.liens.length > 0 ? (
        <AdminCard>
          <h3 className="text-base font-semibold">Liens entrants vus par Bing</h3>
          {donnees.liensPerimes ? <AdminFeu etat="perime" /> : null}
          <AdminCourbe
            titre="Liens entrants par jour"
            series={[{ nom: "Liens", valeurs: donnees.liens.map((l) => l.nombre) }]}
            etiquettes={donnees.liens.map((l) => jourCourt(l.jour))}
            vide="Pas encore de relevé des liens."
          />
        </AdminCard>
      ) : null}
    </>
  );
}

/** Précision d'un expéditeur (`content-indexnow/cron`) : ce qui a déclenché l'envoi. */
const EXPEDITEURS_BING: Readonly<Record<string, string>> = {
  "content-indexnow": "Contenus (origine non précisée)",
  "content-indexnow/content-gen": "Contenus : publication d'un article",
  "content-indexnow/manual": "Contenus : action dans la console",
  "content-indexnow/cron": "Contenus : tâche automatique (actualités archivées)",
  "content-indexnow/tier-promote": "Contenus : tâche automatique (articles reclassés)",
  "admin-blog": "Blog, depuis la console",
  "admin-case-studies": "Cas concrets, depuis la console",
  "admin-help": "Centre d'aide, depuis la console",
  equipe: "Pages d'équipe",
  faq: "FAQ, depuis la console",
  joboffer: "Offres d'emploi, depuis la console",
  "visibilite-ping": "Bouton de cette page",
};

/** Qui a consommé le quota Bing : un nombre par jour et par expéditeur, jamais une adresse. */
export function EnvoisBingBloc({ donnees }: { readonly donnees: ReadonlyArray<EnvoiBing> | null }) {
  const titre = "Envois à Bing, par expéditeur";
  if (donnees === null) return <Indisponible titre={titre} />;
  const colonnes: AdminTableColumn<EnvoiBing>[] = [
    { key: "jour", header: "Jour", cell: (l) => jourCourt(l.jour) },
    {
      key: "qui",
      header: "Expéditeur",
      cell: (l) => EXPEDITEURS_BING[l.expediteur] ?? l.expediteur,
    },
    { key: "ok", header: "Acceptées", align: "right", cell: (l) => nombre(l.acceptees) },
    { key: "non", header: "Refusées", align: "right", cell: (l) => nombre(l.refusees) },
  ];
  return (
    <AdminCard>
      <div className="space-y-3">
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="admin-meta-block">
          Adresses envoyées à Bing par le site et ses tâches, sur 7 jours. Le jour de Bing commence
          à minuit UTC. L&apos;envoi quotidien, lancé sur GitHub, n&apos;est pas compté ici.
        </p>
        {donnees.length === 0 ? (
          <AdminFeu etat="indisponible" libelle="Aucun envoi compté" />
        ) : (
          <AdminTable
            columns={colonnes}
            rows={[...donnees]}
            getRowId={(l) => `${l.jour}-${l.expediteur}`}
            caption="Adresses envoyées à Bing par jour et par expéditeur"
          />
        )}
      </div>
    </AdminCard>
  );
}

/** Actualités de plus de 90 jours encore en ligne : un nombre, aucune action. */
export function ActualitesAnciennesBloc({ nombre: n }: { readonly nombre: number | null }) {
  const titre = "Actualités de plus de 90 jours encore en ligne";
  if (n === null) return <Indisponible titre={titre} />;
  return (
    <AdminCard>
      <h3 className="text-base font-semibold">{titre}</h3>
      <p className="text-2xl font-semibold">{nombre(n)}</p>
      <p className="admin-meta-block">
        Une tâche les retire du site chaque jour à 05:00 UTC et en examine 200 au plus.
        Quelques-unes en attente, c&apos;est normal. Un nombre qui reste haut plusieurs jours :
        certaines peuvent ne jamais être retirées.
      </p>
    </AdminCard>
  );
}

const compte = (c: { readonly oui: number; readonly mesurees: number } | null): string =>
  c === null ? "Pas encore mesuré" : `${nombre(c.oui)} sur ${nombre(c.mesurees)}`;

/** P-bing-6 : ce que sont devenues les demandes d'exploration, face au témoin non demandé. */
export function SuiviDemandesBingBloc({ donnees }: { readonly donnees: ResumeSuiviBing | null }) {
  const titre = "Après une demande d'exploration à Bing";
  if (donnees === null) return <Indisponible titre={titre} />;
  const colonnes: AdminTableColumn<ResumeSuiviBing["lignes"][number]>[] = [
    { key: "jour", header: "Échéance", cell: (l) => `J+${l.jour}` },
    {
      key: "groupe",
      header: "Adresses",
      cell: (l) => (l.groupe === "temoin" ? "Témoin (non demandées)" : "Demandées"),
    },
    { key: "connues", header: "Connues de Bing", cell: (l) => compte(l.connues) },
    { key: "affichees", header: "Affichées par Bing", cell: (l) => compte(l.affichees) },
  ];
  return (
    <AdminCard>
      <div className="space-y-3">
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="admin-meta-block">
          Adresses suivies : {nombre(donnees.demandees)} demandées, {nombre(donnees.temoins)} en
          témoin. Le témoin regroupe des pages inconnues de Bing le même jour, mises de côté sans
          demande. Comparaison indicative : une demande ne s&apos;annule pas.
        </p>
        <AdminTable
          columns={colonnes}
          rows={[...donnees.lignes]}
          getRowId={(l) => `${l.jour}-${l.groupe}`}
          caption="Adresses connues et affichées par Bing à J+7, J+14 et J+28"
        />
      </div>
    </AdminCard>
  );
}

const NOMS_MOTEURS_IA: Readonly<Record<string, string>> = {
  "claude-web-search": "Claude",
  openai: "OpenAI",
  perplexity: "Perplexity",
  gemini: "Gemini",
};
const pct = (x: number): string =>
  new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 0 }).format(x);
const tauxEtIntervalle = (t: MoteurPanelIa["citation"]): string =>
  t === "indisponible"
    ? "indisponible"
    : `${pct(t.taux)} (entre ${pct(t.bas)} et ${pct(t.haut)}, ${nombre(t.n)} réponse${t.n > 1 ? "s" : ""})`;

/** P-ia-5 : part des réponses d'IA qui nous citent, par moteur, avec son intervalle à 95 %. */
export function PanelIaBloc({ donnees }: { readonly donnees: PanelIaEcran | null }) {
  const titre = "Sommes-nous cités par les IA ?";
  if (donnees === null) return <Indisponible titre={titre} />;
  const colonnes: AdminTableColumn<MoteurPanelIa>[] = [
    {
      key: "m",
      header: "IA",
      cell: (l) => <strong>{NOMS_MOTEURS_IA[l.moteur] ?? l.moteur}</strong>,
    },
    { key: "c", header: "Cite une page du site", cell: (l) => tauxEtIntervalle(l.citation) },
    { key: "n", header: "Nomme Axion-IA.com", cell: (l) => tauxEtIntervalle(l.mention) },
    {
      key: "s",
      header: "Dont sans lien",
      align: "right",
      cell: (l) => (l.mention === "indisponible" ? "indisponible" : nombre(l.sansLien)),
    },
    {
      key: "f",
      header: "Faits vérifiés",
      cell: (l) =>
        l.mention === "indisponible"
          ? "indisponible"
          : l.faitsVrais + l.faitsFaux === 0
            ? "aucun"
            : `${nombre(l.faitsVrais)} juste${l.faitsVrais > 1 ? "s" : ""}, ${nombre(l.faitsFaux)} faux`,
    },
  ];
  return (
    <AdminCard>
      <div className="space-y-3">
        <h3 className="text-base font-semibold">{titre}</h3>
        <p className="admin-meta-block">
          Indicateur approché : les questions passent par l&apos;accès technique de chaque IA, pas
          par son application grand public. Sur les 90 derniers jours, pour la liste de questions en
          cours. La même question revient jusqu&apos;à trois fois par mois : l&apos;intervalle réel
          est un peu plus large que celui affiché. Comparer d&apos;un trimestre à l&apos;autre, pas
          d&apos;une semaine à l&apos;autre.
        </p>
        {donnees.etat === "vide" ? (
          <AdminFeu etat="indisponible" libelle="Pas encore de relevé" />
        ) : donnees.perime ? (
          <AdminFeu etat="perime" />
        ) : (
          <AdminFeu etat="ok" />
        )}
        {donnees.dernierReleve !== null ? (
          <p className="admin-meta-block">Dernier relevé : {jourCourt(donnees.dernierReleve)}</p>
        ) : null}
        {donnees.tronque ? <NoteTronque /> : null}
        {donnees.etat === "ok" ? (
          <AdminTable
            columns={colonnes}
            rows={[...donnees.moteurs]}
            getRowId={(l) => l.moteur}
            caption="Part des réponses qui nous citent, par IA, avec intervalle à 95 %"
          />
        ) : null}
      </div>
    </AdminCard>
  );
}

const NOMS_SOURCES: Readonly<Record<string, string>> = {
  bing: "Bing",
  ddg: "DuckDuckGo",
  qwant: "Qwant",
  ecosia: "Ecosia",
  yahoo: "Yahoo",
  apple: "Apple",
};
const nomSource = (s: string): string =>
  s.startsWith("ia:") ? `IA : ${s.slice(3)}` : (NOMS_SOURCES[s] ?? s);

export function SourcesTraficBloc({ donnees }: { readonly donnees: SourcesEcran | null }) {
  const titre = "Autres moteurs et IA";
  if (donnees === null) return <Indisponible titre={titre} />;
  // Une courbe par famille : les moteurs d'un côté, les IA de l'autre.
  const groupes = [
    {
      nom: "Visites par moteur",
      series: donnees.series.filter((s) => !s.source.startsWith("ia:")),
    },
    { nom: "Visites par IA", series: donnees.series.filter((s) => s.source.startsWith("ia:")) },
  ];
  const derniere = donnees.semaines.length - 1;
  return (
    <AdminCard>
      <div className="space-y-3">
        <h3 className="text-base font-semibold">{titre}</h3>
        {donnees.semaines.length === 0 ? (
          <AdminFeu etat="indisponible" libelle="Pas encore de relevé" />
        ) : (
          [
            donnees.perime ? <AdminFeu key="perime" etat="perime" /> : null,
            ...groupes.map((g) =>
              g.series.length > 0 ? (
                <div key={g.nom}>
                  <AdminCourbe
                    titre={g.nom}
                    series={g.series.map((s) => ({ nom: nomSource(s.source), valeurs: s.visites }))}
                    etiquettes={donnees.semaines.map(jourCourt)}
                    vide="Pas encore de relevé."
                  />
                  <p className="admin-meta-block">
                    Dernière semaine :{" "}
                    {g.series
                      .map((s) => `${nomSource(s.source)} ${nombre(s.visites[derniere] ?? 0)}`)
                      .join(", ")}
                  </p>
                </div>
              ) : null,
            ),
          ]
        )}
        <p className="admin-meta-block">
          Apple : passages du robot Applebot sur 7 jours :{" "}
          {donnees.robotsApple === null ? "non lu" : nombre(donnees.robotsApple)}. Les visites de
          Safari et Spotlight sans référent restent comptées « direct ».
        </p>
      </div>
    </AdminCard>
  );
}
