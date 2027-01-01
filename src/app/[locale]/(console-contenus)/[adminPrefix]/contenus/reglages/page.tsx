// Réglages (lot L7) : publication (pause / reprise) et six cartes qui ouvrent leur page. Chaque lecture tolère l'échec (`null` → « — »),
// notamment les bases factices du build.
import { auth } from "@/auth";
import { ecransTechniques } from "@/lib/contenus-redirections";
import { prisma } from "@/lib/prisma";
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { Pause, type EtatPause } from "@/features/console-contenus/reglages/Pause";
import { Tuiles } from "@/features/console-contenus/reglages/Tuiles";
import "@/features/console-contenus/reglages/reglages.css";
import { budgetDuMois } from "@/features/console-contenus/reglages/rythme/budget";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import { getCostsStats } from "@/server/actions/content-gen/geo";
import { getKillSwitch } from "@/server/actions/content-gen/kill-switch";
import { getEcranPlan2027 } from "@/server/actions/content-gen/plan-2027-console";
import { getParJourPlan365 } from "@/server/actions/content-gen/plan-365";
import { listRssSourcesFromDb } from "@/server/actions/content-gen/rss-sources";
import { listBannedPhrases } from "@/server/actions/content-gen/banned-phrases";

export const dynamic = "force-dynamic";

/**
 * Rôles pour qui l'on AFFICHE les boutons. L'interface ne remplace pas le contrôle de
 * `requireAdmin` / `refusEditeur` : c'est l'action serveur qui décide, toujours.
 */
const ROLES_PAUSE = ["super_admin", "admin"];

/**
 * « Rien ne part sans votre accord » n'est dit que si tout est lu : relecture obligatoire, drapeaux
 * du serveur connus, publication automatique du plan éteinte et aucune source active qui publie
 * seule (table, et ancienne liste que le serveur lit quand la table est vide). Doute : faux.
 */
async function rienNePartSansAccord(): Promise<boolean> {
  try {
    const [ecran, sources, anciennes] = await Promise.all([
      getEcranPlan2027(),
      listRssSourcesFromDb(),
      readContentGenConfigDirect<unknown>("rss_sources", []),
    ]);
    const publieSeule = (l: unknown) =>
      Array.isArray(l) &&
      (l as ReadonlyArray<{ enabled?: boolean; autoPublish?: boolean }>).some(
        (s) => s?.enabled !== false && s?.autoPublish === true,
      );
    return (
      ecran.lectureSeule.relectureObligatoire &&
      ecran.serveur.connu &&
      !ecran.lectureSeule.publicationAutoAllumee &&
      !publieSeule(sources) &&
      !publieSeule(anciennes)
    );
  } catch {
    return false;
  }
}

export default async function PageReglages({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams?: Promise<{ erreur?: string | undefined }>;
}) {
  const { adminPrefix } = await params;
  const erreur = (await searchParams)?.erreur?.slice(0, 200) ?? null;
  const session = (await auth().catch(() => null)) as { user?: { role?: string | null } } | null;
  const peutAgir = ROLES_PAUSE.includes(session?.user?.role ?? "");

  const [etat, rythme, motsCles, sources, photos, connaissances, phrases, sansAccord, budget] =
    await Promise.all([
      getKillSwitch()
        .then((e): EtatPause => e)
        .catch(() => null),
      getParJourPlan365().catch(() => null),
      prisma.keyword.count().catch(() => null),
      listRssSourcesFromDb()
        .then((l) => l.length)
        .catch(() => null),
      prisma.imageAsset.count({ where: { deletedAt: null } }).catch(() => null),
      prisma.knowledgeEntry
        .count({ where: { status: "published", deletedAt: null } })
        .catch(() => null),
      listBannedPhrases()
        .then((l) => l.length)
        .catch(() => null),
      rienNePartSansAccord(),
      peutAgir
        ? getCostsStats()
            .then((c) => {
              const b = budgetDuMois(c);
              return b ? `${b.nom} : ${b.pourcent} % du budget` : "aucun plafond";
            })
            .catch(() => null)
        : Promise.resolve(null),
    ]);

  return (
    <Cadre adminPrefix={adminPrefix} actif="reglages">
      <h1>
        Les <em>réglages</em>
      </h1>
      <p className="cc-date">Tout ce qui se règle une fois et sert ensuite à chaque article.</p>
      <Pause etat={etat} peutAgir={peutAgir} erreur={erreur} rienSansAccord={sansAccord} />
      <Tuiles
        adminPrefix={adminPrefix}
        chiffres={{ rythme, motsCles, sources, photos, connaissances, phrases }}
        budget={budget}
      />
      {peutAgir ? (
        <details className="cc-reg-techniques">
          <summary>Écrans techniques</summary>
          <ul>
            {ecransTechniques(adminPrefix).map((e) => (
              <li key={e.href}>
                <a href={e.href}>{e.libelle}</a>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Cadre>
  );
}
