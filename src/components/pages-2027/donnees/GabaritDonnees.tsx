/**
 * Gabarit v2027 des pages « données personnelles » (désabonnement, mes données, vivier) : héros du gabarit légal,
 * états en cartes `x-statut`, « Voir aussi ». SERVEUR, aucun JavaScript client. Présentation seulement : aucun
 * formulaire, jeton ni requête n'est défini ici. CSS : `legal.css` + `donnees-privees.css`.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import type { PageRefonte } from "@/lib/refonte/pages";

import { CadrePage2027 } from "../socle/CadrePage2027";
import { FeuillePage2027 } from "../socle/FeuillePages2027";
import { FilAriane } from "../socle/FilAriane";
import { Titre } from "../socle/Titre";
import { SceneUsage, type NomSceneUsage } from "../usage/ScenesUsage";
import type { TexteAccent } from "../socle/texte";

export function PageDonnees2027({ cle, children }: { cle: PageRefonte; children: ReactNode }) {
  return (
    <CadrePage2027 cle={cle}>
      <FeuillePage2027 cle="legal" />
      <FeuillePage2027 cle="donnees-privees" />
      <FeuillePage2027 cle="donnees-scenes" />
      <div id="contenu" className="x-pg">
        {children}
      </div>
    </CadrePage2027>
  );
}

function Bouclier() {
  return (
    <svg
      className="l-ill"
      viewBox="0 0 320 280"
      width="320"
      height="280"
      role="img"
      aria-label="Illustration : un bouclier validé"
    >
      <path
        d="M160 24 258 58v76c0 62-40 104-98 124-58-20-98-62-98-124V58z"
        fill="var(--color-paper)"
        stroke="var(--color-mocha)"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <circle
        cx="160"
        cy="142"
        r="44"
        fill="var(--color-pep-safran)"
        stroke="var(--color-mocha)"
        strokeWidth="4"
      />
      <path
        d="m138 142 15 15 30-33"
        fill="none"
        stroke="var(--color-mocha)"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HeroDonnees2027({
  nomPage,
  chemin,
  chip,
  titre,
  intro,
  introTel,
  chiffres,
  actions,
  scene,
}: {
  /** Illustration propre à la page ; sans elle, le bouclier commun. */
  scene?: NomSceneUsage;
  nomPage: string;
  chemin: string;
  chip: string;
  titre: TexteAccent;
  intro: string;
  /** Version courte, téléphone seulement (maquette). */
  introTel?: string;
  chiffres?: ReadonlyArray<{ gros: string; legende: string }>;
  actions?: ReactNode;
}) {
  return (
    <section className="l-hero" aria-labelledby="l-h1">
      <div className="p27-in l-hero-g">
        <div className="l-hero-tx">
          <FilAriane
            items={[
              { nom: "Accueil", href: "/" },
              { nom: nomPage, href: chemin },
            ]}
          />
          <p className="l-chip">{chip}</p>
          <Titre id="l-h1" niveau={1} texte={titre} />
          <p className={`l-intro ${introTel ? "tel-non" : ""}`} data-en-bref>
            {intro}
          </p>
          {introTel ? <p className="l-intro tel-seul">{introTel}</p> : null}
          {chiffres && chiffres.length > 0 ? (
            <ul className="l-chiffres">
              {chiffres.map((c) => (
                <li key={c.gros}>
                  <b>{c.gros}</b>
                  <span>{c.legende}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {/* Pas `l-act` : cette classe est masquée sous 768 px, le bouton doit rester visible. */}
          {actions ? <div className="l-gestes">{actions}</div> : null}
        </div>
        <div className="l-vis">{scene ? <SceneUsage nom={scene} /> : <Bouclier />}</div>
      </div>
    </section>
  );
}

function PictoStatut({ ton }: { ton: "ok" | "ko" | "info" }) {
  return (
    <span className="pic" aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {ton === "ok" ? (
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        ) : ton === "ko" ? (
          <path d="M12 7v6M12 17h.01M10.3 3.9 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
        ) : (
          <path d="M12 11v6M12 7h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" />
        )}
      </svg>
    </span>
  );
}

/** Carte d'état : `role="status"` (ok, info) ou `role="alert"` (ko). Le titre est un `<p>` sauf `niveau` donné. */
export function Statut2027({
  ton,
  titre,
  niveau,
  children,
}: {
  ton: "ok" | "ko" | "info";
  titre: string;
  niveau?: 2 | 3;
  children?: ReactNode;
}) {
  const Titre_ = niveau ? (`h${niveau}` as "h2" | "h3") : "p";
  return (
    <div className={`x-statut ${ton}`} role={ton === "ko" ? "alert" : "status"}>
      <PictoStatut ton={ton} />
      <div>
        <Titre_ className="t">{titre}</Titre_>
        {children}
      </div>
    </div>
  );
}

export function VoirAussi2027({
  liens,
}: {
  liens: ReadonlyArray<{ href: string; label: string }>;
}) {
  return (
    <section className="l-voir" aria-label="Voir aussi">
      <div className="p27-in l-voir-g">
        <nav aria-label="Voir aussi">
          <p className="l-voir-t">Voir aussi</p>
          <ul className="l-lies">
            {liens.map((l) => (
              <li key={l.href}>
                <Link href={`/fr${l.href}`} prefetch={false}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </section>
  );
}
