// Console › Apporteurs › « Avenants » (nouveau dessin seulement, lot 6-H12). Où en est chaque
// avenant ; les gestes sont ceux qui existaient déjà (appliquer un accord, proposer à tous avec
// ses deux confirmations, relancer ou retirer depuis la fiche).

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import * as Sentry from "@sentry/nextjs";
import { Check, Clock, History, PenLine, Undo2, X, type LucideIcon } from "lucide-react";

import { TiroirDeclencheur } from "@/components/admin/apporteurs/entreprises/dessin/TiroirDeclencheur";
import { ProposerAvenantATous } from "@/components/admin/apporteurs/fiche/ProposerAvenantATous";
import { AdminBadge, AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { AdminFilterTabs } from "@/components/admin/ui/AdminFilterTabs";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Bandeau } from "@/components/admin/ui/console/Bandeau";
import { Carte } from "@/components/admin/ui/console/Carte";
import { EtatErreur } from "@/components/admin/ui/console/Etats";
import { Ligne, ListeLignes } from "@/components/admin/ui/console/Listes";
import { Repli } from "@/components/admin/ui/console/Repli";
import { relancePossible } from "@/features/apporteurs-reseau/avenant/console";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import { contrat2_11Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-11";
import { contrat2_12Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-12";
import { contrat2_13Actif } from "@/features/apporteurs-reseau/interrupteur-contrat-2-13";
import { erreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager, peutOuvrirDossierApporteur } from "@/server/auth/habilitations";

import { AppliquerAvenants } from "./AppliquerAvenants";
import { lireVueAvenants, type LigneAvenant } from "./lecture";

export const metadata: Metadata = { title: "Avenants | Axion-IA.com Admin" };

export const dynamic = "force-dynamic";

const VERSION_CIBLE = { 1: "2.8", 2: "2.11", 3: "2.12", 4: "2.13" } as const;

const jour = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

const joursDepuis = (d: Date, maintenant: Date) =>
  Math.max(0, Math.floor((maintenant.getTime() - d.getTime()) / 86_400_000));

export default async function AvenantsPage({
  params,
  searchParams,
}: {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  // Après la garde : un rôle refusé l'est, réglage allumé ou non.
  if (!consoleDessinActif()) notFound();
  if (!peutOuvrirDossierApporteur(acces.role))
    return (
      <AccesRefuse
        motif="Les avenants des apporteurs sont réservés aux rôles autorisés."
        retourHref={`/fr/${adminPrefix}`}
      />
    );
  const base = `/fr/${adminPrefix}/apporteurs`;
  // L'avenant le plus récent ouvert par les réglages ; `?n=` revient sur un précédent.
  const dernier = !contrat2_11Actif() ? 1 : contrat2_13Actif() ? 4 : contrat2_12Actif() ? 3 : 2;
  const demande = Number((await searchParams).n);
  const numero = (
    Number.isInteger(demande) && demande >= 1 && demande <= dernier ? demande : dernier
  ) as 1 | 2 | 3 | 4;
  const vue = await lireVueAvenants(numero).catch((err: unknown) => {
    Sentry.captureException(erreurNeutre(err, "apporteurs"), {
      tags: { action: "apporteurs-avenants-page" },
    });
    return null;
  });
  const peutAgir = peutEngager(acces.role, "contresigner");
  const maintenant = new Date();
  const fiche = (id: string) => `${base}/${id}?onglet=contrat#avenant`;

  const entete = (
    <AdminPageHeader
      title={contrat2_11Actif() ? `Avenant n° ${numero}` : "Avenant 2.8"}
      meta={<AdminBadge plein>{`Contrat → ${VERSION_CIBLE[numero]}`}</AdminBadge>}
      {...(peutAgir
        ? {
            actions: (
              <TiroirDeclencheur
                declencheur={{ type: "bouton", libelle: "Proposer à tous…" }}
                titre="Proposer à tous les éligibles"
              >
                <div className="[&_button]:!h-auto [&_button]:!min-h-[44px] [&_button]:max-w-full [&_button]:!whitespace-normal">
                  {/* `key` : changer d'avenant repart d'un aperçu vide. */}
                  {contrat2_11Actif() ? (
                    <ProposerAvenantATous key={numero} numero={numero} />
                  ) : (
                    <ProposerAvenantATous />
                  )}
                </div>
              </TiroirDeclencheur>
            ),
          }
        : {})}
    />
  );
  if (!vue)
    return (
      <div className="flex flex-col gap-[var(--space-admin-5)] px-4">
        {entete}
        <EtatErreur mot="Les avenants n’ont pas pu être lus. Rechargez dans un instant." />
      </div>
    );

  const duNumero = vue.lignes.filter((l) => l.numero === numero);
  const de = (statut: string) => duNumero.filter((l) => l.statut === statut);
  // Un accord attend votre clic quel que soit son avenant.
  const accords = vue.lignes
    .filter((l) => l.statut === "accepte" && !l.enregistreAt)
    .sort((a, b) => (a.accepteAt?.getTime() ?? 0) - (b.accepteAt?.getTime() ?? 0));
  const etapes = [
    ["Pas proposé", vue.pasProposes?.length ?? null, "var(--cd-sable)", "var(--cd-texte)"],
    ["Proposé", de("propose").length, "var(--cd-ambre-doux)", "var(--cd-texte)"],
    ["Accepté", de("accepte").length, "var(--cd-brique)", "white"],
    ["Appliqué", de("enregistre").length, "var(--cd-vert)", "white"],
    ["Refusé", de("decline").length, "var(--cd-brique-fonce)", "white"],
    ["Retiré", de("retire").length, "var(--cd-controle)", "white"],
  ] as const;
  const total = etapes.reduce((s, [, n]) => s + (n ?? 0), 0);

  return (
    <div className="flex flex-col gap-[var(--space-admin-5)] px-4">
      {entete}
      {accords.length > 0 ? (
        <Bandeau
          ton="alerte"
          icone={PenLine}
          titre={`${accords.length} accord${accords.length > 1 ? "s" : ""} à appliquer`}
        >
          Sans votre clic, l’avenant ne vaut pas.
        </Bandeau>
      ) : null}
      <Carte aria-label="Contrats par étape de l’avenant">
        {total > 0 ? (
          <div
            aria-hidden="true"
            className="mb-3 flex h-[46px] overflow-hidden rounded-[var(--radius-admin-md)] font-bold"
          >
            {etapes.map(([mot, n, couleur, texte]) =>
              n ? (
                <span
                  key={mot}
                  className="flex min-w-[28px] items-center justify-center"
                  style={{ flex: n, background: couleur, color: texte }}
                >
                  {n}
                </span>
              ) : null,
            )}
          </div>
        ) : null}
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {etapes.map(([mot, n, couleur]) => (
            <li key={mot} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-3.5 w-3.5 rounded-[4px] border border-[color:var(--cd-controle)]"
                style={{ background: couleur }}
              />
              {mot} : <strong>{n ?? "non lu"}</strong>
            </li>
          ))}
        </ul>
      </Carte>
      <AppliquerAvenants
        peutAgir={peutAgir}
        accords={accords.map((l) => ({
          id: l.id,
          apporteurId: l.apporteurId,
          nom: l.nom,
          versionDepart: l.versionDepart,
          versionCible: l.versionCible,
          accepteLe: l.accepteAt ? jour(l.accepteAt) : "date non notée",
          jours: l.accepteAt ? joursDepuis(l.accepteAt, maintenant) : null,
          aPdf: l.aPdf,
          fiche: fiche(l.apporteurId),
        }))}
      />
      <div className="grid items-start gap-3 md:grid-cols-2">
        <Etape
          icone={Clock}
          titre="Sans réponse"
          lignes={de("propose")}
          sous={(l) => `Proposé le ${jour(l.proposeAt)}`}
          href={(l) => fiche(l.apporteurId)}
          bout={(l) =>
            peutAgir && relancePossible(l.proposeAt, l.relanceAt, maintenant) ? "Relancer" : null
          }
        />
        <Etape
          icone={Check}
          titre="Appliqués"
          lignes={de("enregistre")}
          sous={(l) => (l.enregistreAt ? `Effet le ${jour(l.enregistreAt)}` : "Appliqué")}
          href={(l) => fiche(l.apporteurId)}
        />
        <Etape
          icone={X}
          titre="Refusé"
          lignes={de("decline")}
          sous={(l) => `Proposé le ${jour(l.proposeAt)}`}
          href={(l) => fiche(l.apporteurId)}
        />
        <Etape
          icone={Undo2}
          titre="Retiré"
          lignes={de("retire")}
          sous={(l) => `Proposé le ${jour(l.proposeAt)}`}
          href={(l) => fiche(l.apporteurId)}
        />
      </div>
      {dernier > 1 ? (
        <Repli icone={History} titre="Les autres avenants" ouvert={numero !== dernier}>
          <nav aria-label="Choisir l’avenant">
            <AdminFilterTabs
              current={String(numero)}
              options={Array.from({ length: dernier }, (_, i) => ({
                value: String(i + 1),
                label: `N° ${i + 1}`,
                href: `${base}/avenants?n=${i + 1}`,
              }))}
            />
          </nav>
        </Repli>
      ) : null}
    </div>
  );
}

function Etape({
  icone,
  titre,
  lignes,
  sous,
  href,
  bout,
}: {
  icone: LucideIcon;
  titre: string;
  lignes: LigneAvenant[];
  sous: (l: LigneAvenant) => string;
  href: (l: LigneAvenant) => string;
  bout?: (l: LigneAvenant) => string | null;
}) {
  return (
    <Repli icone={icone} titre={titre} bout={<strong>{lignes.length}</strong>}>
      {lignes.length === 0 ? (
        <p className="text-[color:var(--cd-doux)]">Personne.</p>
      ) : (
        <ListeLignes nom={titre}>
          {lignes.map((l) => (
            <Ligne
              key={l.id}
              debut={<Avatar nom={l.nom} />}
              titre={l.nom}
              sous={sous(l)}
              href={href(l)}
              bout={<span className="font-semibold">{bout?.(l)}</span>}
            />
          ))}
        </ListeLignes>
      )}
    </Repli>
  );
}
