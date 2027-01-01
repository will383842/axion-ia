// Page « À relire » (lot L2 de F156) : les fiches écrites qui attendent une décision.
// Le cadre (menu + garde d'accès) vient du layout et de `Cadre`. L'état (filtre) est dans
// l'adresse ; les décisions passent par les actions serveur EXISTANTES (enveloppes de `actions.ts`).
// Tolère les bases factices du build : chaque lecture se rabat sur « rien ».

import "@/features/console-contenus/relire/relire.css";
import Link from "next/link";
import { cookies } from "next/headers";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import { seuilMinDepuisReglage } from "@/server/content-gen/quality/reglages-boucle-defauts";
import { peutLancerCampagne } from "@/features/console-contenus/campagnes/droit-lancer";
import { Cadre, compterARelire } from "@/features/console-contenus/contrat-serveur";
import {
  filtreARelire,
  filtreEcritsDeCampagneArretee,
  filtreQuarantaineARelire,
} from "@/features/console-contenus/compteurs-donnees";
import { listerProblemesDesFiches } from "@/server/content-gen/publication/problemes-fiches";
import { lienConsole } from "@/features/console-contenus/liens";
import { Approuves } from "@/features/console-contenus/relire/Approuves";
import { AnciensJamaisPublies } from "@/features/console-contenus/relire/AnciensJamaisPublies";
import {
  lireAnciensJamaisPublies,
  lireRetraitConfirme,
} from "@/features/console-contenus/relire/lire-retrait";
import { lireApprouves } from "@/features/console-contenus/relire/lire-approuves";
import { Bloques } from "@/features/console-contenus/relire/Bloques";
import { BandeauMessage, Liste } from "@/features/console-contenus/relire/Liste";
import { CampagnesArretees } from "@/features/console-contenus/relire/CampagnesArretees";
import {
  FILTRES,
  compterParFamille,
  estSousSeuil,
  ficheDepuisLigne,
  filtrer,
  lireFiltre,
  type FicheARelire,
} from "@/features/console-contenus/relire/donnees";
import { EnPanne } from "@/features/console-contenus/relire/EnPanne";
import { lireEnPanne, lirePagePanne } from "@/features/console-contenus/relire/panne";
import {
  COOKIE_MESSAGE,
  lireMessage,
  refusAfficheSousFiche,
} from "@/features/console-contenus/relire/message";

export const dynamic = "force-dynamic";

/** Garde-fou de lecture : la file n'a jamais approché ce volume. Le total, lui, vient d'un `count`. */
const MAX_FICHES = 500;

// Aucune erreur n'est avalée : une panne de base remonte à `error.tsx` de la console.
// Même définition de « à relire » que la pastille du menu : `filtreARelire()`.
function lireJobs(where: ReturnType<typeof filtreARelire>) {
  return prisma.contentGenJob.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: MAX_FICHES,
    select: {
      id: true,
      createdAt: true,
      completedAt: true,
      contentType: true,
      anchorVilleSlug: true,
      qualityScore: true,
      outputJsonRaw: true,
      campaign: { select: { name: true } },
      reviewQueue: { select: { id: true, status: true } },
      errorMessage: true,
      inputPayload: true,
      status: true,
      outputBlogPostId: true,
    },
  });
}

/** Fiches à relire et, pour le super_admin, fiches en quarantaine, avec leurs problèmes. */
async function lireFiches(superAdmin: boolean, seuil: number) {
  const [jobs, quarantaine] = await Promise.all([
    lireJobs(filtreARelire()),
    superAdmin ? lireJobs(filtreQuarantaineARelire()) : Promise.resolve([]),
  ]);
  // Une lecture GROUPÉE pour toute la page (aucune requête par ligne).
  const problemes = superAdmin
    ? await listerProblemesDesFiches(
        [...jobs, ...quarantaine].flatMap((j) =>
          j.reviewQueue?.status === "pending"
            ? [{ ...j, reviewId: j.reviewQueue.id, jobId: j.id }]
            : [],
        ),
        { seuil },
      )
    : new Map<string, string[]>();
  const fiche = (j: (typeof jobs)[number]): FicheARelire => {
    const f = ficheDepuisLigne(j);
    const liste = f.reviewId ? problemes.get(f.reviewId) : undefined;
    return liste ? { ...f, problemes: liste } : f;
  };
  return { toutes: jobs.map(fiche), enQuarantaine: quarantaine.map(fiche) };
}

export default async function PageARelire({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { adminPrefix } = await params;
  const sp = await searchParams;
  const filtre = lireFiltre(sp.filtre);
  const relance = typeof sp.relance === "string" ? sp.relance : "";
  const maintenant = new Date(); // UN instant figé pour toute la page

  const session = (await auth()) as {
    user?: { id?: string; role?: string | null } | null;
  } | null;
  const ecrit = peutLancerCampagne(session?.user?.role);
  const superAdmin = session?.user?.role === "super_admin";

  // Seuil : même lecture que `ReviewDetailV2` et que `approveReview` (défaut partagé si illisible).
  const reglage = await readContentGenConfigDirect<unknown>("quality_loop", {}).catch(() => ({}));
  const seuil = seuilMinDepuisReglage(reglage);

  const [{ toutes, enQuarantaine }, total] = await Promise.all([
    lireFiches(superAdmin, seuil),
    compterARelire(),
  ]);
  const comptes = { ...compterParFamille(toutes), tous: total };
  const visibles = filtrer(toutes, filtre);
  const bloquees = [
    ...visibles.filter((f) => estSousSeuil(f.note, seuil)),
    ...filtrer(enQuarantaine, filtre),
  ];
  const aRelire = visibles.filter((f) => !estSousSeuil(f.note, seuil));

  const campagne =
    typeof sp.campagne === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(sp.campagne)
      ? sp.campagne
      : undefined;
  const enPanne = ecrit ? await lireEnPanne(lirePagePanne(sp.panne), campagne) : null;
  const arretes = filtrer(
    (await lireJobs(filtreEcritsDeCampagneArretee()))
      .map(ficheDepuisLigne)
      .filter((f) => f.titre !== "Sans titre"),
    filtre,
  );

  // La partie « anciens articles » est réservée aux administrateurs : les fiches ne quittent les
  // « Approuvés » que pour qui les voit là.
  const peutSupprimer = superAdmin || session?.user?.role === "admin";
  const anciens = peutSupprimer ? await lireAnciensJamaisPublies() : null;
  const approuves = await lireApprouves(
    maintenant,
    anciens && !anciens.indisponible ? anciens.jobIds : [],
  );
  const supprimes = await lireRetraitConfirme(sp.supprimes, session?.user?.id, maintenant);

  const message = lireMessage((await cookies()).get(COOKIE_MESSAGE)?.value);

  return (
    <Cadre adminPrefix={adminPrefix} actif="relire">
      <h1>
        À <em>relire</em>
      </h1>
      <p className="cc-date">
        Lisez, corrigez si besoin, puis approuvez : l&apos;article est publié tout de suite.
      </p>

      {message && !refusAfficheSousFiche(message, aRelire, bloquees) ? (
        <BandeauMessage message={message} />
      ) : null}

      {supprimes > 0 ? (
        <p role="status" className="cc-relire-message cc-ok">
          Anciens articles supprimés définitivement : {supprimes}.
        </p>
      ) : null}

      <nav aria-label="Filtrer par famille" className="cc-filtres">
        {FILTRES.map((f) => (
          <Link
            key={f.valeur}
            className="cc-filtre"
            href={lienConsole(adminPrefix, "relire", {
              filtre: f.valeur === "tous" ? undefined : f.valeur,
            })}
            aria-current={f.valeur === filtre ? "page" : undefined}
          >
            {f.libelle} · {comptes[f.valeur]}
          </Link>
        ))}
      </nav>

      <section aria-labelledby="titre-a-relire">
        <h2 id="titre-a-relire" className="cc-sr">
          Prêtes à relire ({aRelire.length})
        </h2>
        <Liste
          adminPrefix={adminPrefix}
          fiches={aRelire}
          seuil={seuil}
          maintenant={maintenant}
          peutEcrire={ecrit}
          superAdmin={superAdmin}
          message={message}
        />
      </section>

      <Bloques
        adminPrefix={adminPrefix}
        fiches={bloquees}
        seuil={seuil}
        maintenant={maintenant}
        peutEcrire={ecrit}
        superAdmin={superAdmin}
        message={message}
      />

      <Approuves adminPrefix={adminPrefix} donnees={approuves} />

      {anciens ? <AnciensJamaisPublies adminPrefix={adminPrefix} donnees={anciens} /> : null}

      <CampagnesArretees adminPrefix={adminPrefix} fiches={arretes} maintenant={maintenant} />

      <EnPanne adminPrefix={adminPrefix} donnees={enPanne} info={relance} campagne={campagne} />
    </Cadre>
  );
}
