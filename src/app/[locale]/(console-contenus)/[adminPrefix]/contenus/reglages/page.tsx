// Réglages (lot L7) : publication automatique (pause / reprise) et six tuiles qui ouvrent les
// écrans existants de la console Axion-IA.com. Chaque lecture tolère l'échec (`null` → « — »),
// notamment les bases factices du build.
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { Pause, type EtatPause } from "@/features/console-contenus/reglages/Pause";
import { Tuiles } from "@/features/console-contenus/reglages/Tuiles";
import "@/features/console-contenus/reglages/reglages.css";
import { getKillSwitch } from "@/server/actions/content-gen/kill-switch";
import { getParJourPlan365 } from "@/server/actions/content-gen/plan-365";
import { listRssSourcesFromDb } from "@/server/actions/content-gen/rss-sources";
import { listBannedPhrases } from "@/server/actions/content-gen/banned-phrases";

export const dynamic = "force-dynamic";

/**
 * Rôles pour qui l'on AFFICHE les boutons. L'interface ne remplace pas le contrôle de
 * `requireAdmin` / `refusEditeur` : c'est l'action serveur qui décide, toujours.
 */
const ROLES_PAUSE = ["super_admin", "admin"];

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

  const [etat, rythme, motsCles, sources, photos, connaissances, phrases] = await Promise.all([
    getKillSwitch()
      .then((e): EtatPause => e)
      .catch(() => null),
    getParJourPlan365().catch(() => null),
    prisma.keyword.count().catch(() => null),
    listRssSourcesFromDb()
      .then((l) => l.length)
      .catch(() => null),
    prisma.imageAsset.count().catch(() => null),
    prisma.knowledgeEntry.count().catch(() => null),
    listBannedPhrases()
      .then((l) => l.length)
      .catch(() => null),
  ]);

  return (
    <Cadre adminPrefix={adminPrefix} actif="reglages">
      <h1>
        Les <em>réglages</em>
      </h1>
      <p className="cc-date">Tout ce qui se règle une fois et sert ensuite à chaque article.</p>
      <Pause etat={etat} peutAgir={peutAgir} erreur={erreur} />
      <Tuiles
        adminPrefix={adminPrefix}
        chiffres={{ rythme, motsCles, sources, photos, connaissances, phrases }}
      />
    </Cadre>
  );
}
