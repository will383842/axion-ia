/**
 * Monitoring — programme des tâches de fond (lecture seule).
 *
 * Avant : redirect 308 vers `/jobs?status=failed` (MORT→REDIR, DECISION-IA §5-E). La page porte
 * maintenant le bloc « Programme des tâches de fond » ; la supervision des échecs reste dans
 * `/jobs?status=failed`, liée ci-dessous : aucune capacité perdue, et le bouton « Voir
 * monitoring » du bandeau d'anomalies mène ici. Même garde d'accès que `/jobs` (session requise).
 */

import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { redis } from "@/lib/redis";
import { lireTraceAffichage, type RedisTrace } from "@/server/queue/lib/trace-memoire";
import { BlocTachesDeFond } from "./BlocTachesDeFond";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
}

export default async function MonitoringPage({ params }: PageProps) {
  const { adminPrefix } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);

  const donnees = await lireTraceAffichage(redis as unknown as RedisTrace);

  return (
    <AdminPageShell>
      <AdminPageHeader
        title="Monitoring"
        description="État du programme des tâches de fond. Les échecs de jobs se suivent dans la liste des jobs."
      />
      <BlocTachesDeFond donnees={donnees} />
      <p className="mt-4 text-sm">
        <Link href={`/fr/${adminPrefix}/content-gen/jobs?status=failed`} className="underline">
          Voir les jobs en échec
        </Link>
      </p>
    </AdminPageShell>
  );
}
