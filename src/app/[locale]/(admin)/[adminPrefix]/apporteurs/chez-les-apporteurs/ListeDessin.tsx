/**
 * « Chez les apporteurs » au nouveau dessin (lot 6-H4). Mêmes lignes que le tableau, même lien.
 * Trois carrés par ligne (espace, code du QR, photo) ; le texte dessous dit tout ce qu'ils montrent.
 */
import Link from "next/link";
import { Camera, QrCode, Smartphone, type LucideIcon } from "lucide-react";

import { Avatar } from "@/components/admin/ui/console/Avatar";
import { cn } from "@/lib/utils";

import { LIBELLE_PHOTO, type LectureChezLesApporteurs, type LigneApporteur } from "./lecture";

function Case({ icone: Icone, fait }: { icone: LucideIcon; fait: boolean }): React.ReactElement {
  return (
    <span
      aria-hidden="true"
      data-fait={fait ? "oui" : "non"}
      className={cn(
        "flex h-10 w-10 items-center justify-center rounded-[var(--radius-admin-md)]",
        fait
          ? "bg-[color:var(--cd-vert)] text-white"
          : "border-2 border-dashed border-[color:var(--cd-controle)] text-[color:var(--cd-doux)]",
      )}
    >
      <Icone size={20} />
    </span>
  );
}

export function ListeChezDessin({
  adminPrefix,
  lignes,
  absents,
  nomDe,
  date,
}: {
  adminPrefix: string;
  lignes: ReadonlyArray<LigneApporteur>;
  absents: LectureChezLesApporteurs["absents"];
  nomDe: (l: LigneApporteur) => string;
  date: (d: Date | null) => string;
}): React.ReactElement {
  const qr = !absents.includes("qr");
  const photo = !absents.includes("photo");
  const visite = !absents.includes("visite");
  return (
    <>
      <ul
        aria-label="Apporteurs signés"
        className="carte divide-y divide-[color:var(--cd-trait)] overflow-hidden"
      >
        {lignes.map((l) => {
          const nom = nomDe(l);
          return (
            <li key={l.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <Avatar nom={nom} />
              <span className="min-w-[10rem] flex-1 [overflow-wrap:anywhere]">
                <span className="block text-[16px] leading-tight font-bold">{nom}</span>
                <span className="doux block">
                  Dernière visite :{" "}
                  {!visite ? "—" : l.derniereVisite ? date(l.derniereVisite) : "jamais venu"}
                </span>
                <span className="doux block">
                  Code du QR créé le : {qr ? date(l.premierQrLe) : "—"}
                  {qr && l.qrDesactiveLe ? ` · QR désactivé le ${date(l.qrDesactiveLe)}` : ""}
                </span>
                <span className="doux block">{photo ? LIBELLE_PHOTO[l.photo] : "Photo : —"}</span>
              </span>
              <span className="flex gap-2">
                <Case icone={Smartphone} fait={visite && l.derniereVisite !== null} />
                <Case icone={QrCode} fait={qr && l.premierQrLe !== null && !l.qrDesactiveLe} />
                <Case icone={Camera} fait={photo && l.photo === "validee"} />
              </span>
              <Link
                href={`/fr/${adminPrefix}/apporteurs/${l.id}/espace`}
                className="admin-button admin-button-secondary"
              >
                Voir son espace
                <span className="sr-only"> de {nom}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="doux mt-2 flex flex-wrap gap-x-4">
        <span>Dans l&apos;ordre : espace ouvert, code du QR actif, photo validée.</span>
        <span>Carré vert : fait. Pointillés : pas encore.</span>
      </p>
    </>
  );
}
