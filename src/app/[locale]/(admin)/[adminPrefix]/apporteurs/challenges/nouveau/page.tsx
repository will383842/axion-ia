// Challenges d'apporteurs — création d'un BROUILLON. Écriture : administrateurs (`facturer`).

import type { Metadata } from "next";
import Link from "next/link";

import { ChallengesEteints } from "@/components/admin/apporteurs/challenges/ChallengesEteints";
import { FormulaireChallenge } from "@/components/admin/apporteurs/challenges/FormulaireChallenge";
import { BrouillonsAPaliers } from "@/components/admin/apporteurs/challenges/BrouillonsAPaliers";
import { FormulaireChallengePaliers } from "@/components/admin/apporteurs/challenges/FormulaireChallengePaliers";
import { AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { Carte } from "@/components/admin/ui/console";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { periodeEnLettres } from "@/features/apporteurs-reseau/challenge-regles";
import { demarragePublie } from "@/features/apporteurs-reseau/challenge-periode-personne";
import {
  LIBELLES_RECOMPENSE,
  niveauxAProposer,
  TYPES_CREABLES,
  type TypeRecompense,
} from "@/features/apporteurs-reseau/challenge-reglement-genere";
import {
  reglesPropresDe,
  textesDesRegles,
} from "@/features/apporteurs-reseau/challenge-regles-propres";
import { lireReglagesChallenges } from "@/features/apporteurs-reseau/challenge-reglages";
import { challengesCooptationActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-cooptation";
import { challengesPaliersActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-paliers";
import { prisma } from "@/lib/prisma";
import { challengesConsoleActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-console";
import { peutEngager } from "@/server/auth/habilitations";
import { gardePage } from "@/server/auth/garde-page";

export const metadata: Metadata = { title: "Nouveau challenge | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

/** Les brouillons qui ont des niveaux, avec les niveaux de leur version en cours. */
async function lireBrouillonsAPaliers() {
  const challenges = await prisma.challengeApporteur.findMany({
    where: { statut: "brouillon" },
    orderBy: { creeAt: "desc" },
    select: {
      id: true,
      titre: true,
      niveau: true,
      version: true,
      debutLe: true,
      finLe: true,
      paiementJusquAu: true,
      theme: true,
      saison: true,
      couleurFamille: true,
      accrocheEmail: true,
      reglement: true,
      dureeIndividuelleJours: true,
      departAuPlusTotLe: true,
      entrantsJusquAu: true,
      fenetreMois: true,
      plafondBeneficiaires: true,
      reserveApresId: true,
    },
  });
  const paliers = await prisma.challengePalier.findMany({
    where: { challengeId: { in: challenges.map((c) => c.id) } },
    orderBy: { rang: "asc" },
  });
  return challenges.flatMap((c) => {
    const siens = paliers.filter(
      (p) => p.challengeId === c.id && p.versionReglement === (c.version ?? 1),
    );
    return siens.length === 0 ? [] : [{ c, paliers: siens }];
  });
}

const enJour = (d: Date | null): string => d?.toISOString().slice(0, 10) ?? "";

export default async function NouveauChallengePage({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams?: Promise<Record<string, string | undefined>>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_ecriture", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  if (!challengesConsoleActifs()) return <ChallengesEteints />;
  if (!peutEngager(acces.role, "facturer"))
    return (
      <AccesRefuse
        motif="Seul un administrateur peut créer un challenge."
        retourHref={`/fr/${adminPrefix}/apporteurs/challenges`}
      />
    );
  if (challengesPaliersActifs()) {
    const sp = (await searchParams) ?? {};
    const base = `/fr/${adminPrefix}/apporteurs/challenges`;
    const [reglages, brouillons, demarrage] = await Promise.all([
      lireReglagesChallenges(),
      lireBrouillonsAPaliers(),
      demarragePublie(),
    ]);
    const modele = brouillons.find((b) => b.c.id === sp.depuis);
    const marchesMax = Number(reglages.marches_max.valeur ?? 1);
    return (
      <div className="flex flex-col gap-[var(--space-admin-5)]">
        <Link href={base} className="text-[length:var(--text-admin-sm)] underline">
          ← Challenges
        </Link>
        <AdminPageHeader
          title="Nouveau challenge"
          description="Enregistré en brouillon : rien n'est visible des apporteurs avant la publication."
        />
        {sp.vu ? (
          <p role="status" className="admin-alert admin-alert-success">
            Brouillon enregistré. Rien n&apos;est visible des apporteurs.
          </p>
        ) : null}
        {sp.ecart === "oui" ? (
          <p role="status" className="admin-alert admin-alert-success">
            Brouillon mis à l&apos;écart.
          </p>
        ) : sp.ecart === "non" ? (
          <p role="alert" className="admin-alert admin-alert-error">
            Rien n&apos;a été mis à l&apos;écart.
          </p>
        ) : null}
        {reglages.prix_net_minimum_cents.valeur === null ? (
          <p
            role="alert"
            className={
              consoleDessinActif()
                ? "admin-alert admin-alert-error flex-wrap"
                : "admin-alert admin-alert-error"
            }
          >
            Aucun prix minimum n&apos;est réglé : réglez-le avant de générer le règlement.{" "}
            <Link href={`${base}/reglages`} className="underline">
              Réglages
            </Link>
          </p>
        ) : null}
        <FormulaireChallengePaliers
          key={modele?.c.id ?? "neuf"}
          depuis={modele?.c.id}
          reserve={{ possible: demarrage !== null }}
          dessin={consoleDessinActif()}
          marchesMax={marchesMax}
          niveaux={niveauxAProposer(challengesCooptationActifs())}
          types={TYPES_CREABLES.map((t) => ({ value: t, label: LIBELLES_RECOMPENSE[t] }))}
          initial={{
            textes: modele
              ? {
                  titre: modele.c.titre,
                  niveau: modele.c.niveau ?? "mensuel",
                  debutLe: enJour(modele.c.debutLe),
                  finLe: enJour(modele.c.finLe),
                  paiementJusquAu: enJour(modele.c.paiementJusquAu),
                  theme: modele.c.theme ?? "",
                  saison: modele.c.saison ?? "",
                  couleurFamille: modele.c.couleurFamille ?? "",
                  accrocheEmail: modele.c.accrocheEmail ?? "",
                  reglement: modele.c.reglement,
                  ...(modele.c.reserveApresId ? { reserve: "oui" } : {}),
                  ...textesDesRegles(reglesPropresDe(modele.c)),
                }
              : {},
            marches: modele
              ? modele.paliers.map((p) => ({
                  seuil: String(p.seuilJournees),
                  montant: String(p.montantHtCents / 100),
                  type: p.typeRecompense,
                  libelle: p.libelleRecompense ?? "",
                }))
              : [{ seuil: "", montant: "", type: "argent", libelle: "" }],
          }}
        />
        <BrouillonsAPaliers
          base={base}
          vu={sp.vu}
          brouillons={brouillons.map(({ c, paliers }) => ({
            id: c.id,
            titre: c.reserveApresId ? `${c.titre} · Réservé` : c.titre,
            periode: periodeEnLettres(enJour(c.debutLe), enJour(c.finLe)),
            reglement: c.reglement,
            marches: paliers.map((p) => ({
              seuil: p.seuilJournees,
              montantHtCents: p.montantHtCents,
              typeRecompense: p.typeRecompense as TypeRecompense,
              libelleRecompense: p.libelleRecompense,
            })),
          }))}
        />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <Link
        href={`/fr/${adminPrefix}/apporteurs/challenges`}
        className="text-[length:var(--text-admin-sm)] underline"
      >
        ← Challenges
      </Link>
      <AdminPageHeader
        title="Nouveau challenge"
        description="Enregistré en brouillon : rien n'est visible des apporteurs avant la publication."
      />
      <EnCarte>
        <FormulaireChallenge
          initial={{
            titre: "",
            debutLe: "",
            finLe: "",
            paiementJusquAu: "",
            produit: "journee-ia",
            critere: "facturees_dans_la_periode",
            seuil: "",
            primeHt: "",
            reglement: "",
          }}
        />
      </EnCarte>
    </div>
  );
}

/** Au nouveau dessin, le formulaire à un seuil est posé sur une carte ; sinon, rien n'est ajouté. */
function EnCarte({ children }: { children: React.ReactNode }) {
  return consoleDessinActif() ? <Carte>{children}</Carte> : <>{children}</>;
}
