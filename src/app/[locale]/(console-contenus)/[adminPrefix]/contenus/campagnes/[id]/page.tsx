// Fiche d'une campagne. Lectures seules : les gestes sont des actions gardées (`F/campagne/actions`).
// `?ajouter=` et `?date=` sont des GET qui montrent le coût sans rien écrire.

import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { SansAccesCampagnes } from "@/features/console-contenus/campagnes/acces";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import { lireLancement } from "@/features/console-contenus/campagnes/lire-lancer";
import { lireStatsCampagnes } from "@/features/console-contenus/campagnes/lire-stats";
import { FicheCampagne, type ApercuDate } from "@/features/console-contenus/campagne/FicheCampagne";
import { lireArticlesCampagne } from "@/features/console-contenus/campagne/lire-articles";
import { Cadre } from "@/features/console-contenus/contrat-serveur";
import { aujourdhuiParis, minuitParisEnUtc } from "@/features/console-contenus/dates-paris";
import { getCampaign } from "@/server/actions/content-gen/coverage";
import { traduireErreurAction } from "@/server/actions/content-gen/_roles";
import { lireAjout, type PlanAjout } from "@/server/content-gen/campaigns/ajout";
import { controlerSousVerrou } from "@/server/content-gen/campaigns/lancement";

export const dynamic = "force-dynamic";

type Requete = Record<string, string | string[] | undefined>;

/** Entier de 1 à 1000 lu dans l'adresse, sinon `null`. */
function nombreArticles(v: string | undefined): number | null {
  const n = typeof v === "string" && /^\d{1,4}$/.test(v) ? Number(v) : 0;
  return n >= 1 && n <= 1000 ? n : null;
}

async function ouNull<T>(lecture: () => Promise<T>, quoi: string): Promise<T | null> {
  try {
    return await lecture();
  } catch (erreur) {
    console.error(`[fiche campagne] ${quoi} indisponibles`, erreur);
    return null;
  }
}

async function preparerAjout(
  id: string,
  demande: string | undefined,
  maintenant: Date,
): Promise<PlanAjout | null> {
  if (demande === undefined) return null;
  const n = nombreArticles(demande);
  if (n === null) {
    return { ok: false, message: "Indiquez un nombre entier de 1 à 1000. Rien n'a été ajouté." };
  }
  try {
    return await lireAjout(prisma, id, n, maintenant);
  } catch (e) {
    return { ok: false, message: traduireErreurAction(e) };
  }
}

/** Même contrôle que la programmation : les montants confirmés sont ceux qu'elle comparera. */
async function preparerDate(
  id: string,
  jour: string | undefined,
  maintenant: Date,
): Promise<ApercuDate | null> {
  if (jour === undefined) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || !(jour > aujourdhuiParis(maintenant))) {
    return { ok: false, message: "Choisissez un jour à venir." };
  }
  try {
    const depart = minuitParisEnUtc(jour);
    const controle = await controlerSousVerrou(prisma, id, maintenant, { depart });
    if (!controle.ok) return { ok: false, message: controle.message };
    return {
      ok: true,
      jour,
      avertissement: controle.avertissement,
      lancement: await lireLancement(id, maintenant),
    };
  } catch (e) {
    return { ok: false, message: traduireErreurAction(e) };
  }
}

export default async function PageCampagne({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string; id: string }>;
  searchParams?: Promise<Requete>;
}) {
  const { adminPrefix, id } = await params;
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  const role = session?.user?.role;
  if (!peutLancerCampagne(role)) {
    return (
      <Cadre adminPrefix={adminPrefix} actif="campagnes">
        <h1>
          Votre <em>campagne</em>
        </h1>
        <SansAccesCampagnes />
      </Cadre>
    );
  }
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) notFound();
  const campagne = await getCampaign(id);
  if (!campagne) notFound();

  const requete = (await searchParams) ?? {};
  const premier = (cle: string): string | undefined => {
    const v = requete[cle];
    return Array.isArray(v) ? v[0] : v;
  };
  const maintenant = new Date();
  const lue = Number(premier("page") ?? "1");
  const page = Number.isInteger(lue) && lue >= 1 && lue <= 100_000 ? lue : 1;
  const [stats, articles, ajout, date] = await Promise.all([
    ouNull(async () => (await lireStatsCampagnes([id])).get(id) ?? null, "chiffres"),
    ouNull(() => lireArticlesCampagne(id, page), "articles"),
    preparerAjout(id, premier("ajouter"), maintenant),
    preparerDate(id, premier("date"), maintenant),
  ]);
  return (
    <Cadre adminPrefix={adminPrefix} actif="campagnes">
      <FicheCampagne
        adminPrefix={adminPrefix}
        campagne={campagne}
        stats={stats}
        articles={articles}
        ajout={ajout}
        date={date}
        peutSupprimer={role === "super_admin" || role === "admin"}
        erreur={premier("erreur")?.slice(0, 300)}
        fait={premier("fait")?.slice(0, 300)}
        ajoutes={nombreArticles(premier("ajoute"))}
        maintenant={maintenant}
      />
    </Cadre>
  );
}
