// Gagnants et récompenses au nouveau dessin (lot 6-H11) : mise en page seule. Les gestes, les
// filtres et les données sont ceux de la page.

import Link from "next/link";
import { Gift } from "lucide-react";

import { AdminBadge, AdminPageHeader } from "@/components/admin/ui";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Carte } from "@/components/admin/ui/console/Carte";
import { Chemin, type Etape } from "@/components/admin/ui/console/Chemin";
import { EtatVide } from "@/components/admin/ui/console/Etats";
import { Repli } from "@/components/admin/ui/console/Repli";
import { montantEnLettres } from "@/features/apporteurs-reseau/challenge-regles";
import { adminPath } from "@/lib/admin-path";

import { Retour } from "../primes/pieces";
import { LIBELLE_STATUT, LIBELLE_TYPE, type LigneRecompense } from "./donnees";

const dateFr = (iso: string) => iso.split("-").reverse().join("/");

/** Le parcours d'un lot ; `null` pour une prime en argent ou un lot refusé. */
function parcours(l: LigneRecompense): Etape[] | null {
  if (!["lot_a_commander", "commande", "remis"].includes(l.statut)) return null;
  const fait = l.statut === "remis" ? 3 : l.statut === "commande" ? 2 : 1;
  return (["Choisi", "Commandé", "Remis"] as const).map((mot, i) => {
    const date = [l.choisiLe, l.commandeLe, l.remisLe][i];
    return {
      mot,
      etat: i < fait ? "fait" : i === fait ? "ici" : "avenir",
      ...(date ? { date: dateFr(date) } : {}),
    };
  });
}

function UneLigne({
  l,
  historique,
  gestes,
}: {
  l: LigneRecompense;
  historique: ReadonlyArray<{ cle: string; texte: string }>;
  gestes: React.ReactNode;
}) {
  const etapes = parcours(l);
  return (
    <li>
      <Carte
        comme="article"
        {...(l.alertes.length > 0 ? { lisere: "ambre" as const } : {})}
        aria-label={`Récompense de ${l.nom || "Apporteur"}`}
        className="flex h-full flex-col gap-3 break-words"
      >
        <div className="flex items-center gap-3">
          <Avatar nom={l.nom || "Apporteur"} taille={48} />
          <h2 className="flex-1 leading-tight [overflow-wrap:anywhere]">{l.nom}</h2>
          <AdminBadge tone={l.alertes.length > 0 ? "warning" : "neutral"}>
            {LIBELLE_STATUT[l.statut] ?? l.statut}
          </AdminBadge>
        </div>
        <p>
          <Link
            href={adminPath("fr", `apporteurs/challenges/${l.challengeId}/primes`)}
            className="underline"
          >
            {l.challenge}
          </Link>
          <span className="doux block">
            {l.niveau === null ? "" : `Niveau ${l.niveau}, `}
            {l.nbJournees} Journée(s), seuil atteint le {dateFr(l.atteintLe)}
          </span>
        </p>
        <p className="flex flex-wrap justify-between gap-2 font-semibold">
          <span>
            {LIBELLE_TYPE[l.type] ?? l.type} : {l.libelle}
          </span>
          <span>{montantEnLettres(l.montantHtCents)} HT</span>
        </p>
        {l.alertes.map((a) => (
          <p key={a} className="font-semibold">
            {a}
          </p>
        ))}
        {etapes ? <Chemin nom="Où en est le lot" etapes={etapes} /> : null}
        <div className="doux">
          {l.choisiLe ? <p>Choisi le {dateFr(l.choisiLe)}</p> : null}
          {l.commandeLe ? (
            <p>
              Commandé le {dateFr(l.commandeLe)}
              {l.fournisseur ? ` chez ${l.fournisseur}` : ""}
            </p>
          ) : null}
          {l.remisLe ? <p>Remis le {dateFr(l.remisLe)}</p> : null}
          {l.factureNumero ? <p>Facture {l.factureNumero}</p> : null}
          {l.coutReelCents !== null ? <p>Coût réel {montantEnLettres(l.coutReelCents)}</p> : null}
          {l.adresse ? <p className="whitespace-pre-line">Livraison : {l.adresse}</p> : null}
          {historique.map((h) => (
            <p key={h.cle}>{h.texte}</p>
          ))}
        </div>
        {gestes ? (
          <div className="mt-auto">
            <Repli icone={Gift} titre="Agir sur le lot">
              <div className="relative">{gestes}</div>
            </Repli>
          </div>
        ) : null}
      </Carte>
    </li>
  );
}

export function VueGagnants({
  lignes,
  historiqueDe,
  gestesDe,
  filtre,
  retour,
  erreur,
  nbAlertes,
}: {
  lignes: ReadonlyArray<LigneRecompense>;
  historiqueDe: (l: LigneRecompense) => ReadonlyArray<{ cle: string; texte: string }>;
  gestesDe: (l: LigneRecompense) => React.ReactNode;
  /** Le formulaire de filtre et d'export de la page. */
  filtre: React.ReactNode;
  retour: string | null;
  erreur: string | null;
  nbAlertes: number;
}) {
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)] px-4">
      <Link
        href={adminPath("fr", "apporteurs/challenges")}
        className="inline-flex min-h-[44px] items-center self-start underline"
      >
        ← Challenges
      </Link>
      <AdminPageHeader
        title="Gagnants et récompenses"
        description="Les primes et les lots choisis, triés par nom d'apporteur."
      />
      {retour ? <Retour ton="status">{retour}</Retour> : null}
      {erreur ? <Retour ton="alert">{erreur}</Retour> : null}
      {nbAlertes > 0 ? <Retour ton="alert">{nbAlertes} ligne(s) à examiner.</Retour> : null}
      {filtre}
      {lignes.length === 0 ? (
        <EtatVide icone={Gift} mot="Aucune récompense pour ces critères." />
      ) : (
        <ul className="grid items-start gap-4 lg:grid-cols-2">
          {lignes.map((l) => (
            <UneLigne key={l.id} l={l} historique={historiqueDe(l)} gestes={gestesDe(l)} />
          ))}
        </ul>
      )}
    </div>
  );
}
