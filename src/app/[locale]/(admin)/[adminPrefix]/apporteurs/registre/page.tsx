// PR L (point 20) : les apporteurs dont l'entreprise n'est plus active au registre public.
// Lecture seule. Aucune action automatique : Williams décide (contrat, paiements).

import Link from "next/link";

import { AdminBadge, AdminCard, AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { jourParis } from "@/features/apporteurs-reseau/autofacture-donnees";
import {
  validesSurJustificatif,
  libelleValideSurJustificatif,
  compterRegistreEnDefaut,
  listerRegistreEnDefautPage,
} from "@/features/apporteurs-reseau/controle-registre";
import { SuiteDeLaListe } from "@/components/admin/ui/SuiteDeLaListe";
import { demanderPageConsole } from "@/lib/admin/curseur-console";
import { gardePage } from "@/server/auth/garde-page";

export const dynamic = "force-dynamic";

const LIBELLE: Record<string, string> = {
  fermee: "Fermée au registre",
  introuvable: "Introuvable au registre",
};

export default async function RegistreApporteursPage({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams?: Promise<Record<string, string | undefined>>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const sp = (await searchParams) ?? {};
  const { requete, curseurRefuse } = demanderPageConsole(sp.curseur);
  const [page, total] = await Promise.all([
    listerRegistreEnDefautPage(requete),
    compterRegistreEnDefaut(),
  ]);
  const lignes = page.lignes;
  // Justificatif conforme = SIREN validé : « introuvable » ne s'affiche plus (l'état reste en base).
  const valides = await validesSurJustificatif(
    lignes.filter((l) => l.etat === "introuvable").map((l) => l.apporteurId),
  );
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
                Apporteur {l.apporteurId.slice(0, 8)}
              </Link>
              {valides.has(l.apporteurId) ? (
                <AdminBadge tone="success" dot>
                  {libelleValideSurJustificatif(valides.get(l.apporteurId) as Date)}
                </AdminBadge>
              ) : (
                <>
                  <AdminBadge>{LIBELLE[l.etat] ?? l.etat}</AdminBadge>
                  <span>
                    depuis le {jourParis(l.etatDepuis)} ({l.consecutifs} contrôle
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
