/**
 * Héros « Métier » : le lieu de travail d'une entreprise structurée. Quatre décors : un site industriel (atelier à
 * sheds, machines, équipes), une plateforme de transport (entrepôt, quais, camions), un cabinet (accueil, bureaux
 * sur deux niveaux) et un domaine viticole (rangs, chai, cuves). Le nombre de postes, de quais, de bureaux ou de
 * cuves suit le nombre de mots de la page.
 */
import { borner } from "./HeroProfil";
import { Camion, Immeuble, Personne, f, t } from "./Formes";
import { Legende } from "./Legende";
import type { DonneesDessin } from "./types";

function Atelier({ postes }: { postes: number }) {
  return (
    <>
      <path className={f("brique")} d="M20 120l80-46v46l80-46v46l80-46v46l80-46v46h60v220H20z" />
      <rect className={f("ivoire")} x="44" y="150" width="332" height="190" />
      {Array.from({ length: postes }, (_, i) => {
        const x = 62 + i * (300 / postes);
        return (
          <g key={i}>
            <rect className={f("mocha")} x={x} y="262" width="56" height="62" rx="8" />
            <rect className={f("safran")} x={x + 12} y="274" width="32" height="18" rx="3" />
            <Personne x={x + 28} y={222} corps={i % 2 ? "mocha" : "terracotta"} />
          </g>
        );
      })}
      <Immeuble x={430} y={340} largeur={140} etages={6} mur="paper" />
    </>
  );
}

function Plateforme({ quais }: { quais: number }) {
  return (
    <>
      <rect className={f("brique")} x="20" y="104" width="380" height="236" rx="10" />
      {Array.from({ length: quais }, (_, i) => {
        const x = 40 + i * (350 / quais);
        return (
          <g key={i}>
            <rect
              className={f("mocha")}
              x={x}
              y="220"
              width={350 / quais - 14}
              height="120"
              rx="6"
            />
            <rect className={f("safran")} x={x + 8} y="300" width="30" height="28" rx="3" />
          </g>
        );
      })}
      <Immeuble x={430} y={340} largeur={140} etages={5} />
      <Camion x={110} y={312} taille={1.15} />
      <Camion x={350} y={326} />
    </>
  );
}

function Cabinet({ bureaux }: { bureaux: number }) {
  const pas = 396 / bureaux;
  return (
    <>
      <rect className={f("brique")} x="20" y="64" width="436" height="276" rx="14" />
      <rect className={f("ivoire")} x="40" y="84" width="396" height="112" rx="6" />
      {Array.from({ length: bureaux }, (_, i) => {
        const x = 40 + pas * i;
        return (
          <g key={i}>
            <rect className={f(i % 2 ? "sable" : "peche")} x={x} y="84" width={pas} height="112" />
            <Personne x={x + pas / 2} y={132} corps={i % 2 ? "mocha" : "terracotta"} />
            <rect
              className={f("mocha")}
              x={x + pas / 2 - 27}
              y="168"
              width="54"
              height="28"
              rx="4"
            />
            <rect
              className={f("safran")}
              x={x + pas / 2 - 12}
              y="174"
              width="24"
              height="12"
              rx="2"
            />
          </g>
        );
      })}
      <rect className={f("paper")} x="40" y="212" width="396" height="128" rx="6" />
      <Personne x={128} y={248} taille={1.3} />
      <rect className={f("terracotta")} x="64" y="292" width="140" height="48" rx="8" />
      <rect className={f("safran")} x="152" y="272" width="34" height="22" rx="3" />
      {[0, 1].map((i) => (
        <g key={i}>
          <rect
            className={f("sable-fonce")}
            x={246 + i * 58}
            y="298"
            width="46"
            height="42"
            rx="8"
          />
          <Personne x={269 + i * 58} y={262} corps={i ? "brique" : "mocha"} />
        </g>
      ))}
      <rect className={f("mocha")} x="378" y="236" width="44" height="104" rx="6" />
      <Immeuble x={478} y={340} largeur={104} etages={6} mur="paper" />
    </>
  );
}

function Domaine({ cuves }: { cuves: number }) {
  const pas = 250 / cuves;
  return (
    <>
      <path className={f("peche")} d="M0 236c120-70 250-66 360-22s170 20 240-14v184H0z" />
      <path className={f("brique")} d="M284 176l150-72 150 72v164H284z" />
      <rect className={f("ivoire")} x="304" y="196" width="260" height="144" rx="6" />
      {Array.from({ length: cuves }, (_, i) => {
        const x = 309 + pas * i;
        return (
          <g key={i}>
            <rect
              className={f(i % 2 ? "sable-fonce" : "terracotta")}
              x={x + 4}
              y="218"
              width={pas - 8}
              height="110"
              rx="14"
            />
            <rect
              className={f("safran")}
              x={x + pas / 2 - 5}
              y="298"
              width="10"
              height="14"
              rx="3"
            />
          </g>
        );
      })}
      {[0, 1, 2].map((rang) => (
        <g key={rang} transform={`translate(${14 - rang * 4} ${270 + rang * 40})`}>
          <path className={t("mocha")} d="M0 24h244" strokeWidth="3" />
          {[0, 1, 2, 3, 4, 5].map((pied) => (
            <g key={pied}>
              <path className={t("mocha")} d={`M${20 + pied * 42} 34v-24`} strokeWidth="5" />
              <rect
                className={f(pied % 2 ? "brique" : "terracotta")}
                x={-1 + pied * 42}
                y="-12"
                width="42"
                height="24"
                rx="12"
              />
              {[-7, 0, 7].map((dx) => (
                <circle key={dx} className={f("mocha")} cx={20 + pied * 42 + dx} cy="14" r="4" />
              ))}
            </g>
          ))}
        </g>
      ))}
      <Personne x={288} y={318} taille={1.4} corps="mocha" />
    </>
  );
}

function decor(nom: string, n: number) {
  switch (nom) {
    case "plateforme":
      return <Plateforme quais={n} />;
    case "cabinet":
      return <Cabinet bureaux={n} />;
    case "domaine":
      return <Domaine cuves={n} />;
    default:
      return <Atelier postes={n} />;
  }
}

export function HeroMetier({ mots, nom }: DonneesDessin & { nom: string }) {
  return (
    <div className="aa-vis aa-vis--lieu" data-dessin={nom}>
      <svg viewBox="0 0 600 400" aria-hidden="true" focusable="false">
        <circle className={f("safran")} cx="540" cy="56" r="34" />
        {decor(nom, borner(mots.length, 3, 5))}
        <path className={t("mocha")} d="M4 384h592" strokeWidth="8" strokeLinecap="round" />
      </svg>
      <Legende mots={mots} />
    </div>
  );
}
