/**
 * Châssis de l'espace client : celui des espaces connectés, avec son menu (en-tête à l'ordinateur, onglets au
 * téléphone). `feuille` : une feuille ouverte par-dessus la page, qui devient alors inerte.
 */
import type { ReactNode } from "react";

import { Chassis } from "@/components/espace-ressources/v2027/Chassis";

import { Picto, type NomPicto } from "./Pictos";
import type { CadreEspace, PageEspace } from "./types";

const ENTREES: ReadonlyArray<{ page: PageEspace; libelle: string; picto: NomPicto }> = [
  { page: "accueil", libelle: "Accueil", picto: "home" },
  { page: "documents", libelle: "Documents", picto: "doc" },
  { page: "compte", libelle: "Compte", picto: "user" },
];

function Pastille({ nombre }: { nombre: number }) {
  return (
    <>
      <span className="pas" aria-hidden="true" />
      <span className="sr">{` ${nombre} ${nombre > 1 ? "documents" : "document"} à signer`}</span>
    </>
  );
}

export function ChassisClient({
  cadre,
  courant,
  sousPage = false,
  feuille,
  children,
}: {
  cadre: CadreEspace;
  courant: PageEspace;
  /** Page rangée sous l'entrée `courant` sans être cette entrée (une prestation, sous « Accueil »). */
  sousPage?: boolean;
  feuille?: ReactNode;
  children: ReactNode;
}) {
  const aSigner = cadre.aSigner ?? 0;
  const marque = (page: PageEspace) =>
    page === courant ? { "aria-current": sousPage ? ("true" as const) : ("page" as const) } : {};
  const page = (
    // La clé propre à l'espace client sera posée dans `pages.ts` avec la première route.
    <Chassis
      cle="espace-ressources"
      libelle="Espace client"
      classe="sh-cli"
      large
      pied="long"
      feuillesEnPlus={["espace-client"]}
      personne={cadre.personne}
      deconnexion={cadre.quitter}
      navigation={
        <nav className="nav-d" aria-label="Espace client">
          {ENTREES.map((e) => (
            <a key={e.page} className="ni" href={cadre.liens[e.page]} {...marque(e.page)}>
              {e.libelle}
              {e.page === "documents" && aSigner > 0 ? <Pastille nombre={aSigner} /> : null}
            </a>
          ))}
        </nav>
      }
      onglets={
        <nav className="tabs-m" aria-label="Espace client">
          {ENTREES.map((e) => (
            <a key={e.page} className="tb" href={cadre.liens[e.page]} {...marque(e.page)}>
              <span className="ic">
                <Picto nom={e.picto} />
                {e.page === "documents" && aSigner > 0 ? <Pastille nombre={aSigner} /> : null}
              </span>
              <span>{e.libelle}</span>
            </a>
          ))}
        </nav>
      }
    >
      {children}
    </Chassis>
  );
  if (!feuille) return page;
  return (
    <>
      <div inert>{page}</div>
      <div className="p27">
        <div className="esp">{feuille}</div>
      </div>
    </>
  );
}
