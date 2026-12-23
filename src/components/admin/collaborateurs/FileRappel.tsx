/**
 * [DEM-1i] File de rappel : trois tuiles et une carte par demande, par urgence.
 * Composant serveur. Couleur ET pictogramme (jamais la couleur seule). Chiffres d'Axion-IA.com
 * seulement, jamais par personne.
 */
import Link from "next/link";
import { AlertTriangle, Check, Clock, Flag, Mail, Phone } from "lucide-react";

import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { AdminCard } from "@/components/admin/ui/AdminCard";
import { AdminStatCard } from "@/components/admin/ui/AdminStatCard";
import type {
  CarteRappel,
  FileRappel as Donnees,
  Picto,
} from "@/server/equipe/demandes/file-rappel";
import { noterRappelForm, reprendreLaMainForm } from "@/server/actions/equipe/demandes";

const ICONES = {
  triangle: AlertTriangle,
  telephone: Phone,
  horloge: Clock,
  enveloppe: Mail,
  coche: Check,
  drapeau: Flag,
} as const satisfies Record<Picto, unknown>;

function Carte({ c, base }: { c: CarteRappel; base: string }) {
  const Icone = ICONES[c.picto];
  return (
    <AdminCard as="article" variant="compact" className={c.phase === "termine" ? "opacity-75" : ""}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <AdminBadge tone={c.ton} plein={c.phase === "alerte" || c.phase === "axion_maintenant"}>
            <Icone aria-hidden className="size-4" />
            {c.etiquette}
          </AdminBadge>
          {c.motif ? <p className="mt-1 text-sm">{c.motif}</p> : null}
          {c.duree ? <p className="mt-1 text-sm">{c.duree}</p> : null}
          <p className="mt-2 font-semibold">{c.entreprise}</p>
          <p className="text-sm">
            Page de {c.pageDe} · Reçue le {c.recueLe}
          </p>
          {c.rappelSouhaite ? (
            <p className="text-sm">Rappel souhaité par {c.pageDe.split(" · ")[0]} : oui</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {c.telephone ? (
            <a
              href={`tel:${c.telephone.replace(/[^+\d]/g, "")}`}
              className="inline-flex min-h-11 min-w-11 items-center gap-2 rounded border px-3"
            >
              <Phone aria-hidden className="size-4" />
              {c.telephone}
            </a>
          ) : c.telephoneIllisible ? (
            <span className="inline-flex min-h-11 items-center gap-2 px-3 text-sm">
              <Phone aria-hidden className="size-4" />
              Téléphone illisible
            </span>
          ) : null}
          {c.gestes.joint ? (
            <form action={noterRappelForm}>
              <input type="hidden" name="demandeId" value={c.id} />
              <input type="hidden" name="issue" value="joint" />
              <button type="submit" className="min-h-11 rounded border px-4 font-semibold">
                Rappelé · joint
              </button>
            </form>
          ) : null}
          {c.gestes.pasJoint ? (
            <form action={noterRappelForm}>
              <input type="hidden" name="demandeId" value={c.id} />
              <input type="hidden" name="issue" value="pas_joint" />
              <button type="submit" className="min-h-11 rounded border px-4">
                Rappelé · pas joint
              </button>
            </form>
          ) : null}
          {c.gestes.reprendre ? (
            <form action={reprendreLaMainForm}>
              <input type="hidden" name="demandeId" value={c.id} />
              <button type="submit" className="min-h-11 rounded border px-4">
                Reprendre la main
              </button>
            </form>
          ) : null}
          <Link className="min-h-11 content-center underline" href={`${base}/demandes/${c.id}`}>
            Voir la demande
          </Link>
        </div>
      </div>
    </AdminCard>
  );
}

export function FileRappel({ file, base }: { file: Donnees; base: string }) {
  const actives = file.cartes.filter((c) => c.phase !== "termine");
  const terminees = file.cartes.filter((c) => c.phase === "termine");
  return (
    <>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <AdminStatCard
          label="À rappeler maintenant"
          value={file.tuiles.maintenant}
          icon={Phone}
          tone={file.tuiles.maintenant > 0 ? "warning" : "default"}
        />
        <AdminStatCard
          label="Clients non recontactés"
          value={file.tuiles.nonRecontactes}
          icon={AlertTriangle}
          tone={file.tuiles.nonRecontactes > 0 ? "destructive" : "default"}
        />
        <AdminStatCard label="Fenêtres en cours" value={file.tuiles.fenetres} icon={Clock} />
      </div>
      {actives.length === 0 ? (
        <p>
          Aucune demande à traiter. Les messages laissés sur les pages des collaborateurs arriveront
          ici.
        </p>
      ) : (
        <div className="space-y-3">
          {actives.map((c) => (
            <Carte key={c.id} c={c} base={base} />
          ))}
        </div>
      )}
      {terminees.length > 0 ? (
        <details className="mt-6">
          <summary className="min-h-11 cursor-pointer font-medium">
            Terminées (30 derniers jours)
          </summary>
          <div className="mt-3 space-y-3">
            {terminees.map((c) => (
              <Carte key={c.id} c={c} base={base} />
            ))}
          </div>
        </details>
      ) : null}
    </>
  );
}
