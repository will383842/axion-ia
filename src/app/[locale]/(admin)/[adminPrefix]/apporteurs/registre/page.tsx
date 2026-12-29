// PR L (point 20) : les apporteurs dont l'entreprise n'est plus active au registre public.
// Lecture seule. Aucune action automatique : Williams décide (contrat, paiements).

import type { Metadata } from "next";
import Link from "next/link";

import { AdminBadge, AdminCard, AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import {
  validesSurJustificatif,
  libelleValideSurJustificatif,
  compterRegistreEnDefaut,
  listerRegistreEnDefautPage,
} from "@/features/apporteurs-reseau/controle-registre";
import { SuiteDeLaListe } from "@/components/admin/ui/SuiteDeLaListe";
import { peutVoirLesEchanges } from "@/features/dossier-client/roles-echanges";
import { demanderPageConsole } from "@/lib/admin/curseur-console";
import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { gardePage } from "@/server/auth/garde-page";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { VueRegistreDessin } from "./_dessin/VueRegistre";

export const metadata: Metadata = { title: "Contrôle du registre | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

const LIBELLE: Record<string, string> = {
  fermee: "Fermée au registre",
  introuvable: "Introuvable au registre",
};

const DATE = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Paris",
});

export default async function RegistreApporteursPage({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams?: Promise<Record<string, string | undefined>>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const sp = (await searchParams) ?? {};
  const { requete, curseurRefuse } = demanderPageConsole(sp.curseur);
  const [page, total] = await Promise.all([
    listerRegistreEnDefautPage(requete),
    compterRegistreEnDefaut(),
  ]);
  const lignes = page.lignes;
  // Le nom vient du dossier de la personne : lu seulement si le rôle y a droit.
  const noms = peutVoirLesEchanges(acces.role)
    ? await nomsAffichables(lignes.map((l) => l.apporteurId))
    : new Map<string, string>();
  // Justificatif conforme = SIREN validé : « introuvable » ne s'affiche plus (l'état reste en base).
  const valides = await validesSurJustificatif(
    lignes.filter((l) => l.etat === "introuvable").map((l) => l.apporteurId),
  );
  if (consoleDessinActif()) {
    return (
      <VueRegistreDessin
        base={`/fr/${adminPrefix}/apporteurs`}
        lignes={lignes}
        total={total}
        noms={noms}
        valides={valides}
        curseur={sp.curseur}
        curseurRefuse={curseurRefuse}
        suite={page.suite}
        curseurSuivant={page.curseurSuivant}
      />
    );
  }
  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Contrôle du registre"
        description="Les apporteurs sous contrat dont l'entreprise n'est plus active au registre public. Aucune action automatique."
      />
      <AdminCard as="section">
        {curseurRefuse ? (
          <p role="status">Le lien de page n&apos;est plus valable : la liste repart du début.</p>
        ) : null}
        {lignes.length === 0 ? <p>Aucun apporteur en défaut.</p> : null}
        <ul className="flex flex-col gap-[var(--space-admin-3)]">
          {lignes.map((l) => (
            <li
              key={l.apporteurId}
              className="flex flex-wrap items-center gap-[var(--space-admin-3)]"
            >
              <Link href={`/fr/${adminPrefix}/apporteurs/${l.apporteurId}`} className="underline">
                {noms.get(l.apporteurId) ?? `Apporteur ${l.apporteurId.slice(0, 8)}`}
              </Link>
              {valides.has(l.apporteurId) ? (
                <AdminBadge tone="success" dot>
                  {libelleValideSurJustificatif(valides.get(l.apporteurId) as Date)}
                </AdminBadge>
              ) : (
                <>
                  <AdminBadge>{LIBELLE[l.etat] ?? l.etat}</AdminBadge>
                  <span>
                    depuis le {DATE.format(l.etatDepuis)} ({l.consecutifs} contrôle
                    {l.consecutifs > 1 ? "s" : ""})
                  </span>
                </>
              )}
              {l.alerteeAt ? (
                <AdminBadge>
                  {valides.has(l.apporteurId)
                    ? "Alerte envoyée avant validation"
                    : "Alerte envoyée"}
                </AdminBadge>
              ) : null}
            </li>
          ))}
        </ul>
        <SuiteDeLaListe
          affichees={lignes.length}
          total={total}
          suite={page.suite}
          hrefSuite={
            page.curseurSuivant
              ? `/fr/${adminPrefix}/apporteurs/registre?curseur=${encodeURIComponent(page.curseurSuivant)}`
              : null
          }
          hrefDebut={sp.curseur ? `/fr/${adminPrefix}/apporteurs/registre` : undefined}
        />
      </AdminCard>
    </AdminPageShell>
  );
}

/** « Prénom Nom » par apporteur. Illisible ou en panne : absent, l'écran garde l'ancien libellé. */
async function nomsAffichables(ids: string[]): Promise<Map<string, string>> {
  const noms = new Map<string, string>();
  if (ids.length === 0) return noms;
  try {
    const gens = await prisma.apporteurReseau.findMany({
      where: { id: { in: ids } },
      select: { id: true, prenom: true, nom: true },
    });
    for (const g of gens) {
      try {
        const parties = [decryptPii(g.prenom), decryptPii(g.nom)];
        if (parties.includes(PII_DECRYPT_PLACEHOLDER)) continue;
        const complet = parties.join(" ").trim();
        if (complet) noms.set(g.id, complet);
      } catch {
        // Ligne illisible : ancien libellé. Rien au journal (donnée personnelle).
      }
    }
  } catch {
    // Lecture impossible : la liste reste, sans les noms.
  }
  return noms;
}
