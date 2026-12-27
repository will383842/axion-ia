/**
 * Héros « Métier » : le lieu de travail d'une entreprise structurée. Deux décors : un site industriel (atelier à
 * sheds, machines, équipes) ou une plateforme de transport (entrepôt, quais, camions). Le nombre de postes et de
 * quais suit le nombre de mots de la page.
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

export function HeroMetier({ mots, nom }: DonneesDessin & { nom: string }) {
  const n = borner(mots.length, 3, 5);
  const transport = nom === "plateforme";
  return (
    <div className="aa-vis aa-vis--lieu" data-dessin={transport ? "plateforme" : "atelier"}>
      <svg viewBox="0 0 600 400" aria-hidden="true" focusable="false">
        <circle className={f("safran")} cx="540" cy="56" r="34" />
        {transport ? <Plateforme quais={n} /> : <Atelier postes={n} />}
        <path className={t("mocha")} d="M4 384h592" strokeWidth="8" strokeLinecap="round" />
      </svg>
      <Legende mots={mots} />
    </div>
  );
}
