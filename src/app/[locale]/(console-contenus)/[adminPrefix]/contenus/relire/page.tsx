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
import { peutEcrire } from "@/server/auth/habilitations";
import { Cadre } from "@/features/console-contenus/Cadre";
import { lienConsole } from "@/features/console-contenus/liens";
import { Bloques } from "@/features/console-contenus/relire/Bloques";
import { BandeauMessage, Liste } from "@/features/console-contenus/relire/Liste";
import {
  FILTRES,
  compterParFamille,
  estSousSeuil,
  ficheDepuisLigne,
  filtrer,
  lireFiltre,
  type FicheARelire,
} from "@/features/console-contenus/relire/donnees";
import { COOKIE_MESSAGE, lireMessage } from "@/features/console-contenus/relire/message";

export const dynamic = "force-dynamic";

/** Garde-fou de lecture : la file n'a jamais approché ce volume (200 était l'ancien plafond). */
const MAX_FICHES = 500;

async function lireFiches(): Promise<ReadonlyArray<FicheARelire>> {
  const lignes = await prisma.reviewQueue
    .findMany({
      where: { status: "pending" },
      orderBy: { createdAt: "desc" },
      take: MAX_FICHES,
      select: {
        id: true,
        jobId: true,
        createdAt: true,
        job: {
          select: {
            contentType: true,
            anchorVilleSlug: true,
            qualityScore: true,
            outputJsonRaw: true,
            campaign: { select: { name: true } },
          },
        },
      },
    })
    .catch(() => []);
  return lignes.map(ficheDepuisLigne);
}

export default async function PageARelire({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { adminPrefix } = await params;
  const filtre = lireFiltre((await searchParams).filtre);
  const maintenant = new Date(); // UN instant figé pour toute la page

  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  const ecrit = peutEcrire(session?.user?.role ?? null);

  // Seuil : même lecture que `ReviewDetailV2` et que `approveReview` (défaut partagé si illisible).
  const reglage = await readContentGenConfigDirect<unknown>("quality_loop", {}).catch(() => ({}));
  const seuil = seuilMinDepuisReglage(reglage);

  const toutes = await lireFiches();
  const comptes = compterParFamille(toutes);
  const visibles = filtrer(toutes, filtre);
  const bloquees = visibles.filter((f) => estSousSeuil(f.note, seuil));
  const aRelire = visibles.filter((f) => !estSousSeuil(f.note, seuil));

  const message = lireMessage((await cookies()).get(COOKIE_MESSAGE)?.value);

  return (
    <Cadre adminPrefix={adminPrefix} actif="relire">
      <h1>À relire</h1>
      <p className="cc-date">
        {comptes.tous === 0
          ? "Aucune fiche n'attend de décision."
          : `${comptes.tous} fiche${comptes.tous > 1 ? "s" : ""} en attente de votre décision.`}
      </p>

      {message ? <BandeauMessage message={message} /> : null}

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
            {f.libelle} ({comptes[f.valeur]})
          </Link>
        ))}
      </nav>

      <section aria-labelledby="titre-a-relire">
        <h2 id="titre-a-relire">Prêtes à relire ({aRelire.length})</h2>
        <Liste
          adminPrefix={adminPrefix}
          fiches={aRelire}
          seuil={seuil}
          maintenant={maintenant}
          peutEcrire={ecrit}
        />
      </section>

      <Bloques
        adminPrefix={adminPrefix}
        fiches={bloquees}
        seuil={seuil}
        maintenant={maintenant}
        peutEcrire={ecrit}
      />
    </Cadre>
  );
}
