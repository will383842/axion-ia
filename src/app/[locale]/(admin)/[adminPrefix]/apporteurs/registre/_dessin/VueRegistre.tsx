// Nouveau dessin (lot 6-H7) : le contrôle du registre. Lecture seule, comme l'écran actuel.
// Le nombre total d'apporteurs contrôlés n'existe pas côté lecture : seul le nombre en défaut est dit.

import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { AdminBadge } from "@/components/admin/ui";
import { SuiteDeLaListe } from "@/components/admin/ui/SuiteDeLaListe";
import { Avatar } from "@/components/admin/ui/console/Avatar";
import { Carte } from "@/components/admin/ui/console/Carte";
import { ListeLignes } from "@/components/admin/ui/console/Listes";
import {
  INTERVALLE_CONTROLE_JOURS,
  libelleValideSurJustificatif,
} from "@/features/apporteurs-reseau/controle-registre";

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

export function VueRegistreDessin({
  base,
  lignes,
  total,
  noms,
  valides,
  curseur,
  curseurRefuse,
  suite,
  curseurSuivant,
}: {
  /** `/fr/<adminPrefix>/apporteurs` */
  base: string;
  lignes: ReadonlyArray<{
    apporteurId: string;
    etat: string;
    etatDepuis: Date;
    consecutifs: number;
    alerteeAt: Date | null;
  }>;
  total: number;
  noms: ReadonlyMap<string, string>;
  valides: ReadonlyMap<string, Date>;
  curseur: string | undefined;
  curseurRefuse: boolean;
  suite: boolean;
  curseurSuivant: string | null;
}) {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold">Contrôle du registre</h1>
      <p className="doux">
        Les apporteurs sous contrat dont l&apos;entreprise n&apos;est plus active au registre
        public. Aucune action automatique.
      </p>
      <Carte className="flex flex-wrap items-baseline justify-between gap-3">
        <p className="flex items-baseline gap-3">
          <span className="grand text-[44px] text-[color:var(--cd-brique)]">{total}</span>
          <span className="text-[18px] font-bold">en défaut</span>
        </p>
        <p className="doux">Contrôle tous les {INTERVALLE_CONTROLE_JOURS} jours</p>
      </Carte>

      {curseurRefuse ? (
        <p role="status">Le lien de page n&apos;est plus valable : la liste repart du début.</p>
      ) : null}
      {lignes.length === 0 ? (
        <Carte>
          <p>Aucun apporteur en défaut.</p>
        </Carte>
      ) : (
        <ListeLignes nom="Apporteurs en défaut">
          {lignes.map((l) => {
            const nom = noms.get(l.apporteurId) ?? `Apporteur ${l.apporteurId.slice(0, 8)}`;
            const validee = valides.get(l.apporteurId);
            return (
              // Ligne propre à cet écran : au téléphone les pastilles passent sous le nom.
              <li key={l.apporteurId}>
                <Link
                  href={`${base}/${l.apporteurId}`}
                  className="flex min-h-[64px] flex-wrap items-center gap-3 px-4 py-2 hover:bg-[color:var(--cd-ivoire)] sm:px-5"
                >
                  <Avatar nom={nom} />
                  <span className="flex-[1_1_12rem] [overflow-wrap:anywhere]">
                    <span className="block text-[16px] leading-tight font-semibold">{nom}</span>
                    <span className="block text-[15px] text-[color:var(--cd-doux)]">
                      {validee
                        ? libelleValideSurJustificatif(validee)
                        : `Depuis le ${DATE.format(l.etatDepuis)} (${l.consecutifs} contrôle${l.consecutifs > 1 ? "s" : ""})`}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-2">
                    {validee ? (
                      <AdminBadge tone="success" dot>
                        Justificatif validé
                      </AdminBadge>
                    ) : (
                      <AdminBadge tone="destructive">{LIBELLE[l.etat] ?? l.etat}</AdminBadge>
                    )}
                    {l.alerteeAt ? (
                      <AdminBadge>
                        {validee ? "Alerte envoyée avant validation" : "Alerte envoyée"}
                      </AdminBadge>
                    ) : null}
                  </span>
                  <ChevronRight
                    size={18}
                    aria-hidden="true"
                    className="shrink-0 text-[color:var(--cd-controle)]"
                  />
                </Link>
              </li>
            );
          })}
        </ListeLignes>
      )}
      <SuiteDeLaListe
        affichees={lignes.length}
        total={total}
        suite={suite}
        hrefSuite={
          curseurSuivant ? `${base}/registre?curseur=${encodeURIComponent(curseurSuivant)}` : null
        }
        hrefDebut={curseur ? `${base}/registre` : undefined}
      />
    </div>
  );
}
