// Onglet « Équipe », section « À valider » : essai O8 sur les articles que Google a lus sans les garder.
// Composant serveur, +0 Ko de JavaScript. Le tableau et la mesure sont en lecture seule ; chaque geste passe
// par une confirmation. Les témoins n'ont aucun bouton : y toucher fausserait la comparaison.
import { AdminBadge, AdminCard, AdminTable } from "@/components/admin/ui";
import {
  arreterEssaiExplorees,
  demarrerEssaiExplorees,
  ecarterExploree,
  fusionnerExploree,
  marquerExploreeEnrichie,
  reecrireExploree,
} from "@/server/actions/content-gen/pilotage-explorees";
import type { EssaiVu } from "@/server/seo-pilotage/explorees/lecture";
import type { GroupeMesure, VerdictEssai } from "@/server/seo-pilotage/explorees/mesure";
import {
  A_TRAITER_MIN,
  ARTICLES_MAX,
  ENRICHIR_POUR_CONCLURE,
  JOURS_GESTES,
  type ArticleEssai,
} from "@/server/seo-pilotage/explorees/modele";
import type { ReleveExplorees } from "@/server/seo-pilotage/explorees/releve";
import { ConfirmerAction } from "./ConfirmerAction";
import { jourFr } from "./Propositions";

export interface DonneesExplorees {
  /** `null` : illisible. `"aucun"` : jamais d'essai. */
  readonly essai: EssaiVu | "aucun" | null;
  /** `"a-calculer"` : le calcul attend un clic ; `null` : lecture impossible. */
  readonly releve: ReleveExplorees | "a-calculer" | null;
  readonly redirectionsActives: boolean;
  readonly iaActive: boolean;
}

const VERDICTS: Readonly<Record<VerdictEssai, string>> = {
  gestes_en_cours:
    "La mesure commencera quand tous les articles seront décidés, ou à la fin des 14 jours.",
  sans_geste: "Aucun article n'a été enrichi ni fusionné : rien à mesurer.",
  en_attente: "Trop tôt : le résultat se lit 28 jours après le dernier geste.",
  perturbe:
    "Résultat perturbé : une mise à jour de Google a eu lieu pendant l'essai. Ne rien conclure.",
  trop_peu:
    "Trop peu d'articles pour conclure (il en faut 10 enrichis et 10 témoins). Les chiffres sont un constat.",
  trop_tot: "Trop tôt : Google n'a pas encore relu la moitié des articles enrichis.",
  mesure_impossible: "Mesure impossible : l'inspection quotidienne n'a rien écrit depuis 7 jours.",
  mieux: "Les articles enrichis entrent mieux dans Google que les témoins.",
  moins_bien: "Les articles enrichis entrent moins bien dans Google que les témoins.",
  pas_de_difference: "Pas de différence visible avec les témoins.",
};
const GESTES = { enrichi: "Enrichi", fusionne: "Fusionné", ecarte: "Écarté" } as const;

const jour = (d: Date | string): string =>
  jourFr((typeof d === "string" ? d : d.toISOString()).slice(0, 10));
const LIEN = "underline break-words";

function LienPage({ chemin, children }: { chemin: string; children: React.ReactNode }) {
  return (
    <a className={LIEN} href={chemin} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

function Tableau({
  d,
  autorise,
  lienCalcul,
}: {
  readonly d: DonneesExplorees;
  readonly autorise: boolean;
  readonly lienCalcul: string;
}) {
  const { releve } = d;
  if (releve === "a-calculer") {
    return (
      <p className="text-sm">
        <a className="underline" href={lienCalcul}>
          Calculer le relevé des articles explorés
        </a>{" "}
        (lecture seule, quelques secondes).
      </p>
    );
  }
  if (releve === null) {
    return (
      <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
        Relevé <strong>indisponible</strong> pour l&apos;instant (ce n&apos;est pas un zéro).
      </p>
    );
  }
  const depuis = releve.inspectionsDepuis;
  if (releve.themes.length === 0) {
    return (
      <p className="text-sm">
        Aucun article concerné
        {depuis
          ? ` : aucun n'est refusé par Google depuis 28 jours sans interruption (relevés depuis le ${jour(depuis)}).`
          : " : aucune inspection Google n'est encore enregistrée, on ne peut donc rien dire."}
        {releve.sansTheme > 0 ? ` ${releve.sansTheme} article(s) sans thème, laissés de côté.` : ""}
      </p>
    );
  }
  const conseille = releve.themes[0]!.id;
  return (
    <div className="space-y-3">
      <AdminTable
        columns={[
          {
            key: "t",
            header: "Thème",
            cell: (t) => (
              <>
                {t.nom} {t.id === conseille ? <AdminBadge tone="info">Conseillé</AdminBadge> : null}
              </>
            ),
          },
          { key: "c", header: "Concernés", cell: (t) => t.concernes },
          { key: "e", header: "À enrichir", cell: (t) => t.enrichir },
          { key: "f", header: "À fusionner", cell: (t) => t.fusionner },
          { key: "l", header: "À laisser", cell: (t) => t.laisser },
        ]}
        rows={[...releve.themes]}
        getRowId={(t) => t.id}
        caption="Articles lus par Google et non gardés, par thème"
      />
      <p className="text-sm">
        {releve.sansTheme > 0 ? `${releve.sansTheme} article(s) sans thème, laissés de côté. ` : ""}
        {depuis ? `Relevés Google conservés depuis le ${jour(depuis)}.` : ""}
      </p>
      {autorise ? (
        <ul className="space-y-3" aria-label="Démarrer un essai">
          {releve.themes
            .filter((t) => t.enrichir + t.fusionner >= A_TRAITER_MIN)
            .map((t) => (
              <li key={t.id} className="space-y-1 text-sm">
                <p>
                  <strong>{t.nom}</strong>
                  {t.enrichir < ENRICHIR_POUR_CONCLURE
                    ? ` : moins de ${ENRICHIR_POUR_CONCLURE} articles à enrichir, on pourra constater, pas conclure.`
                    : ""}
                </p>
                <ConfirmerAction
                  libelle="Démarrer l'essai sur ce thème"
                  question={`Démarrer l'essai sur « ${t.nom} » ? La liste est figée (${ARTICLES_MAX} articles au plus) et la moitié est tirée au sort comme témoin. Rien ne change sur le site.`}
                  confirmer="Démarrer"
                  action={demarrerEssaiExplorees}
                  champs={{ themeId: t.id }}
                  plein={t.id === conseille}
                />
              </li>
            ))}
        </ul>
      ) : null}
    </div>
  );
}

function Gestes({
  a,
  d,
  adminPrefix,
}: {
  readonly a: ArticleEssai;
  readonly d: DonneesExplorees;
  readonly adminPrefix: string;
}) {
  const champs = { articleId: a.articleId };
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {a.action === "enrichir" ? (
        <>
          <a
            className="inline-flex min-h-11 items-center text-sm underline"
            href={`/fr/${adminPrefix}/content-gen/publications/${a.articleId}/edit`}
          >
            Ouvrir l&apos;article
          </a>
          <ConfirmerAction
            libelle="C'est enrichi"
            question={`« ${a.titre} » est enrichi et publié ? Refusé si son texte n'a pas changé depuis le départ.`}
            confirmer="Oui, c'est enrichi"
            action={marquerExploreeEnrichie}
            champs={champs}
            plein
          />
          {d.iaActive ? (
            <ConfirmerAction
              libelle="Faire réécrire par l'IA (payant)"
              question={`Demander une réécriture PAYANTE de « ${a.titre} » ? Elle corrige surtout les sections déjà là, ajoute peu de matière et peut ne rien publier. Cliquer ensuite « C'est enrichi » si le texte a changé.`}
              confirmer="Oui, réécriture payante"
              action={reecrireExploree}
              champs={champs}
            />
          ) : null}
        </>
      ) : null}
      {a.fusionAnnulee ? (
        <p className="text-sm">
          Fusion déjà annulée pour cette adresse : plus possible d&apos;ici.
        </p>
      ) : null}
      {a.action === "fusionner" && a.cible && d.redirectionsActives && !a.fusionAnnulee ? (
        <ConfirmerAction
          libelle="Fusionner"
          question={`Retirer « ${a.titre} » et envoyer ses visiteurs vers « ${a.cible.titre} » ? Lire les deux pages et reprendre d'abord les bons passages. Effet sous une heure. Annulable une fois ; ensuite, cette adresse ne pourra plus être fusionnée d'ici.`}
          confirmer="Oui, fusionner"
          action={fusionnerExploree}
          champs={champs}
          plein
        />
      ) : null}
      <ConfirmerAction
        libelle="Écarter"
        question={`Ne rien faire pour « ${a.titre} » pendant cet essai ? Rien ne change sur le site.`}
        confirmer="Écarter"
        action={ecarterExploree}
        champs={champs}
      />
    </div>
  );
}

function Traite(p: {
  readonly a: ArticleEssai;
  readonly d: DonneesExplorees;
  readonly adminPrefix: string;
  readonly gestes: boolean;
}) {
  const { a } = p;
  return (
    <li className="rounded border border-[color:var(--color-admin-border)] p-3 text-sm">
      <p className="font-semibold">
        {a.action === "fusionner" ? "Fusionner" : "Enrichir"} :{" "}
        <LienPage chemin={a.chemin}>{a.titre}</LienPage>{" "}
        <AdminBadge tone={a.geste ? "success" : "neutral"}>
          {a.geste ? `${GESTES[a.geste.etat]} le ${jour(a.geste.le)}` : "Non traité"}
        </AdminBadge>
      </p>
      {a.cible ? (
        <p>
          vers <LienPage chemin={a.cible.chemin}>{a.cible.titre}</LienPage>
        </p>
      ) : null}
      <p className="break-words">
        Pourquoi : {a.raisons.join(" ; ")}. Refusé par Google depuis le {jour(a.depuis)}.
      </p>
      {p.gestes && !a.geste ? <Gestes a={a} d={p.d} adminPrefix={p.adminPrefix} /> : null}
    </li>
  );
}

const pourcent = (v: number): string => `${Math.round(v * 100)} %`;

function LigneGroupe({ nom, sorti, g }: { nom: string; sorti: string; g: GroupeMesure }) {
  return (
    <li>
      <strong>{nom}</strong> : {g.indexes} sur {g.n} dans Google
      {g.intervalle
        ? ` (entre ${pourcent(g.intervalle.bas)} et ${pourcent(g.intervalle.haut)} en tenant compte du hasard)`
        : ""}
      {g.nonRevues > 0
        ? ` ; ${g.nonRevues} pas encore relu(s) par Google, compté(s) comme absent(s)`
        : ""}
      {g.sortis > 0 ? ` ; ${g.sortis} sorti(s) du compte (${sorti})` : ""}.
    </li>
  );
}

function Resultat({ vu }: { readonly vu: EssaiVu }) {
  const r = vu.resultat;
  const mesure = !["gestes_en_cours", "sans_geste", "en_attente"].includes(r.verdict);
  return (
    <div className="space-y-2 text-sm">
      <h4 className="text-sm font-semibold">
        Résultat{mesure ? (r.definitif ? " définitif" : " provisoire") : ""}
      </h4>
      <p>{VERDICTS[r.verdict]}</p>
      {r.mesureLe && r.definitifLe ? (
        <p>
          Lecture provisoire à partir du {jour(r.mesureLe)}, définitive le {jour(r.definitifLe)}.
          {r.figeLe ? ` Résultat figé le ${jour(r.figeLe)} : il ne change plus.` : ""}
        </p>
      ) : null}
      {mesure ? (
        <>
          <ul className="list-disc space-y-1 pl-5">
            <LigneGroupe
              nom="Articles enrichis"
              sorti="ancien texte revenu, ou article plus en ligne"
              g={r.enrichis}
            />
            <LigneGroupe
              nom="Témoins"
              sorti="texte modifié, ou article plus en ligne"
              g={r.temoins}
            />
            {r.fusions.faites > 0 ? (
              <li>
                <strong>Fusions</strong> (hors comparaison) : {r.fusions.faites} faite(s), Google
                voit {r.fusions.vues} redirection(s), {r.fusions.arriveesIndexees} page(s)
                d&apos;arrivée toujours dans Google.
              </li>
            ) : null}
            <li>
              À part : {r.ecartes} écarté(s), {r.nonFaits} non traité(s).
            </li>
          </ul>
          <p>
            L&apos;essai ne voit que les grands effets : à 10 contre 10, si 1 témoin entre dans
            Google, il faut 8 articles enrichis indexés pour conclure ; à 20 contre 20, il en faut
            9.
          </p>
        </>
      ) : null}
    </div>
  );
}

function Essai({
  vu,
  d,
  autorise,
  adminPrefix,
}: {
  readonly vu: EssaiVu;
  readonly d: DonneesExplorees;
  readonly autorise: boolean;
  readonly adminPrefix: string;
}) {
  const { essai: e, calendrier: c } = vu;
  const groupe = (g: ArticleEssai["groupe"]) => e.articles.filter((a) => a.groupe === g);
  const traites = groupe("traite");
  const temoins = groupe("temoin");
  const laisses = groupe("hors_essai");
  const aFusionner = traites.some((a) => a.action === "fusionner" && !a.geste);
  return (
    <div className="space-y-4">
      <div className="space-y-1 text-sm">
        <p>
          Essai sur « {e.themeNom} », démarré le {jour(e.demarreLe)}
          {e.arreteLe ? `, arrêté le ${jour(e.arreteLe)}` : ""}.{" "}
          {c.gestesOuverts
            ? `Gestes possibles jusqu'au ${jour(c.finGestes)}.`
            : "Les gestes sont fermés ; une fusion reste annulable dans « Redirections en place »."}
        </p>
        {c.gestesOuverts && aFusionner && !d.redirectionsActives ? (
          <p>Fusions indisponibles : l&apos;interrupteur des redirections est éteint.</p>
        ) : null}
      </div>
      <Resultat vu={vu} />
      <div className="space-y-2">
        <h4 className="text-sm font-semibold">À traiter ({traites.length})</h4>
        <ul className="space-y-3">
          {traites.map((a) => (
            <Traite
              key={a.articleId}
              a={a}
              d={d}
              adminPrefix={adminPrefix}
              gestes={autorise && c.gestesOuverts}
            />
          ))}
        </ul>
      </div>
      <div className="space-y-2 text-sm">
        <h4 className="text-sm font-semibold">Témoins ({temoins.length})</h4>
        <p>
          {vu.resultat.definitif || vu.resultat.verdict === "sans_geste"
            ? "Essai terminé : ils peuvent être modifiés."
            : c.definitifLe
              ? `Ne pas y toucher avant le ${jour(c.definitifLe)}.`
              : "Ne pas y toucher avant la fin de la mesure (35 jours après le dernier geste)."}
        </p>
        <ul className="list-disc pl-5">
          {temoins.map((a) => (
            <li key={a.articleId}>
              <LienPage chemin={a.chemin}>{a.titre}</LienPage>
            </li>
          ))}
        </ul>
      </div>
      {laisses.length > 0 ? (
        <div className="space-y-2 text-sm">
          <h4 className="text-sm font-semibold">À laisser, hors essai ({laisses.length})</h4>
          <ul className="list-disc pl-5">
            {laisses.map((a) => (
              <li key={a.articleId}>
                <LienPage chemin={a.chemin}>{a.titre}</LienPage> : {a.raisons.join(" ; ")}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {autorise && c.enCours ? (
        <ConfirmerAction
          libelle="Arrêter l'essai"
          question="Arrêter l'essai ? Plus aucun geste ne sera possible. L'historique est gardé, les gestes faits restent mesurés et les fusions restent annulables."
          confirmer="Arrêter"
          action={arreterEssaiExplorees}
          champs={{}}
        />
      ) : null}
    </div>
  );
}

export function ArticlesExplores({
  donnees: d,
  autorise,
  adminPrefix,
  lienCalcul,
}: {
  readonly donnees: DonneesExplorees;
  /** `super_admin` ou `admin` : les actions refusent tout autre rôle, les boutons ne sont pas montrés. */
  readonly autorise: boolean;
  readonly adminPrefix: string;
  readonly lienCalcul: string;
}) {
  const vu = d.essai === "aucun" ? null : d.essai;
  return (
    <AdminCard>
      <div className="space-y-4">
        <h3 className="text-base font-semibold">Articles que Google a lus sans les garder</h3>
        <p className="admin-meta-block">
          Un essai sur un seul thème : la moitié des articles est traitée, l&apos;autre sert de
          témoin. {JOURS_GESTES} jours pour agir, résultat 28 jours après le dernier geste.
        </p>
        {d.essai === null ? (
          <p className="text-sm text-[color:var(--color-admin-warning-fg)]">
            Essai : <strong>indisponible</strong> pour l&apos;instant (cela ne veut pas dire
            qu&apos;il n&apos;y en a pas).
          </p>
        ) : null}
        {vu ? <Essai vu={vu} d={d} autorise={autorise} adminPrefix={adminPrefix} /> : null}
        {d.essai !== null && !vu?.calendrier.enCours ? (
          <Tableau d={d} autorise={autorise} lienCalcul={lienCalcul} />
        ) : null}
      </div>
    </AdminCard>
  );
}
