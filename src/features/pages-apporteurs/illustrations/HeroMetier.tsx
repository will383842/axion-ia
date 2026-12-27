/**
 * Héros « Métier » : le lieu de travail d'une entreprise structurée. Dix décors : un site industriel (atelier à
 * sheds, machines, équipes), une plateforme de transport (entrepôt, quais, camions), un cabinet (accueil, bureaux
 * sur deux niveaux) un domaine viticole (rangs, chai, cuves), un réseau de magasins, une tournée à domicile, un accueil public, un chantier, des immeubles de bureaux entretenus et un studio de création. Le nombre de postes, de quais, de bureaux ou de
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

/** Un réseau de magasins : plusieurs vitrines du même nom, reliées au siège. */
function Magasin({ vitrines }: { vitrines: number }) {
  const pas = 560 / vitrines;
  return (
    <>
      <Immeuble x={230} y={176} largeur={140} etages={5} mur="paper" />
      <path
        className={t("mocha")}
        d={`M300 176v26M${20 + pas / 2} 202h${560 - pas}`}
        strokeWidth="5"
      />
      {Array.from({ length: vitrines }, (_, i) => {
        const x = 20 + pas * i + 6;
        const l = pas - 12;
        return (
          <g key={i}>
            <path className={t("mocha")} d={`M${x + l / 2} 202v18`} strokeWidth="5" />
            <rect className={f("brique")} x={x} y="220" width={l} height="120" rx="8" />
            {[0, 1, 2, 3].map((b) => (
              <rect
                key={b}
                className={f(b % 2 ? "ivoire" : "safran")}
                x={x + (b * l) / 4}
                y="232"
                width={l / 4}
                height="26"
              />
            ))}
            <rect className={f("ivoire")} x={x + 8} y="266" width={l - 16} height="74" rx="4" />
            <Personne x={x + l / 2} y={300} corps={i % 2 ? "mocha" : "terracotta"} />
          </g>
        );
      })}
    </>
  );
}

/** Une tournée : l'agence, une route et des domiciles visités dans l'ordre. */
function Tournee({ etapes }: { etapes: number }) {
  const pas = 400 / etapes;
  return (
    <>
      <Immeuble x={20} y={340} largeur={130} etages={7} mur="paper" />
      <path className={t("mocha")} d="M150 340h430" strokeWidth="10" strokeLinecap="round" />
      {Array.from({ length: etapes }, (_, i) => {
        const x = 172 + pas * i;
        const l = Math.min(pas - 16, 104);
        const haut = i % 2 ? 196 : 164;
        return (
          <g key={i}>
            <path
              className={f(i % 2 ? "brique" : "terracotta")}
              d={`M${x - 6} ${haut + 44}l${l / 2 + 6}-44 ${l / 2 + 6} 44z`}
            />
            <rect
              className={f(i % 2 ? "sable-fonce" : "peche")}
              x={x}
              y={haut + 44}
              width={l}
              height="66"
              rx="4"
            />
            <Personne x={x + l / 2} y={haut + 70} corps={i % 2 ? "terracotta" : "mocha"} />
            <path
              className={t("mocha")}
              d={`M${x + l / 2} ${haut + 114}V326`}
              strokeWidth="4"
              strokeDasharray="2 9"
              strokeLinecap="round"
            />
            <circle className={f("safran")} cx={x + l / 2} cy="340" r="13" />
          </g>
        );
      })}
    </>
  );
}

/** Un accueil public : la façade à colonnes, les guichets et les personnes reçues. */
function Guichet({ guichets }: { guichets: number }) {
  const pas = 440 / guichets;
  return (
    <>
      <path className={f("brique")} d="M60 132L300 44l240 88z" />
      <circle className={f("safran")} cx="300" cy="104" r="16" />
      <rect className={f("ivoire")} x="60" y="132" width="480" height="208" />
      {[60, 516].map((x) => (
        <rect key={x} className={f("sable-fonce")} x={x} y="132" width="24" height="208" />
      ))}
      {Array.from({ length: guichets }, (_, i) => {
        const c = 80 + pas * i + pas / 2;
        return (
          <g key={i}>
            <rect
              className={f(i % 2 ? "sable" : "peche")}
              x={c - pas / 2 + 6}
              y="150"
              width={pas - 12}
              height="84"
              rx="8"
            />
            <Personne x={c} y={184} corps={i % 2 ? "mocha" : "terracotta"} />
            <rect
              className={f("mocha")}
              x={c - pas / 2 + 6}
              y="222"
              width={pas - 12}
              height="26"
              rx="4"
            />
            <Personne x={c} y={288} taille={1.25} corps={i % 2 ? "terracotta" : "brique"} />
          </g>
        );
      })}
    </>
  );
}

/** Un chantier : le bâtiment en construction, une équipe par étage, la grue et le bungalow de suivi. */
function Chantier({ niveaux }: { niveaux: number }) {
  const pas = 210 / niveaux;
  return (
    <>
      <path
        className={t("mocha")}
        d="M430 340V52M286 74h214M430 40l-110 34M430 40l64 34"
        strokeWidth="7"
      />
      <rect className={f("terracotta")} x="472" y="74" width="28" height="30" rx="4" />
      <path className={t("mocha")} d="M330 74v34" strokeWidth="3" />
      <rect className={f("safran")} x="306" y="108" width="48" height="12" rx="3" />
      {Array.from({ length: niveaux }, (_, i) => {
        const y = 340 - pas * (i + 1);
        const l = i === niveaux - 1 ? 210 : 340;
        return (
          <g key={i}>
            <rect
              className={f(i % 2 ? "sable-fonce" : "ivoire")}
              x="40"
              y={y}
              width={l}
              height={pas}
            />
            <rect className={f("brique")} x="32" y={y} width={l + 16} height="9" rx="3" />
            {[0, 1, 2, 3].slice(0, l > 300 ? 4 : 3).map((p) => (
              <rect
                key={p}
                className={f("mocha")}
                x={48 + p * 96}
                y={y + 9}
                width="8"
                height={pas - 9}
              />
            ))}
            <Personne
              x={104 + (i % 2) * 96}
              y={y + pas - 32}
              taille={0.8}
              corps={i % 2 ? "terracotta" : "mocha"}
            />
          </g>
        );
      })}
      <rect className={f("paper")} x="462" y="268" width="120" height="72" rx="6" />
      <rect className={f("safran")} x="474" y="282" width="40" height="22" rx="3" />
      <rect className={f("mocha")} x="534" y="286" width="30" height="54" rx="4" />
    </>
  );
}

/** Des immeubles de bureaux entretenus : trois sites, et l'équipe devant, chacun avec son chariot. */
function Immeubles({ agents }: { agents: number }) {
  const pas = 560 / agents;
  return (
    <>
      <Immeuble x={20} y={300} largeur={170} etages={8} mur="paper" />
      <Immeuble x={210} y={300} largeur={170} etages={11} mur="ivoire" />
      <Immeuble x={400} y={300} largeur={170} etages={7} mur="sable-fonce" />
      <path className={t("mocha")} d="M12 304h576" strokeWidth="6" strokeLinecap="round" />
      {Array.from({ length: agents }, (_, i) => {
        const c = 20 + pas * i + pas / 2;
        return (
          <g key={i}>
            <Personne x={c - 20} y={308} taille={1.5} corps={i % 2 ? "brique" : "terracotta"} />
            <rect className={f("safran")} x={c + 12} y="330" width="34" height="28" rx="5" />
            <path
              className={t("mocha")}
              d={`M${c + 12} 330l-8-14`}
              strokeWidth="4"
              strokeLinecap="round"
            />
            <circle className={f("mocha")} cx={c + 20} cy="363" r="5" />
            <circle className={f("mocha")} cx={c + 38} cy="363" r="5" />
          </g>
        );
      })}
    </>
  );
}

/** Une agence de création : le mur des projets affichés, puis l'équipe autour d'une grande table. */
function Studio({ projets }: { projets: number }) {
  const pas = 420 / projets;
  return (
    <>
      <rect className={f("brique")} x="20" y="60" width="460" height="280" rx="14" />
      <rect className={f("ivoire")} x="36" y="76" width="428" height="248" rx="8" />
      {Array.from({ length: projets }, (_, i) => {
        const x = 46 + pas * i;
        const l = pas - 14;
        return (
          <g key={i}>
            <rect
              className={f(i % 2 ? "sable-fonce" : "peche")}
              x={x}
              y="92"
              width={l}
              height="86"
              rx="5"
            />
            <circle className={f(i % 2 ? "terracotta" : "safran")} cx={x + l / 2} cy="122" r="17" />
            <rect className={f("mocha")} x={x + 10} y="150" width={l - 20} height="6" rx="3" />
            <rect
              className={f("mocha")}
              x={x + 10}
              y="162"
              width={(l - 20) / 2}
              height="6"
              rx="3"
            />
          </g>
        );
      })}
      {[0, 1, 2, 3].map((i) => (
        <Personne
          key={i}
          x={98 + i * 102}
          y={226}
          taille={1.2}
          corps={i % 2 ? "mocha" : "terracotta"}
        />
      ))}
      <rect className={f("mocha")} x="56" y="272" width="390" height="16" rx="6" />
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          className={f("safran")}
          x={124 + i * 102}
          y="254"
          width="46"
          height="18"
          rx="3"
        />
      ))}
      <path className={t("mocha")} d="M84 288v36M418 288v36" strokeWidth="8" />
      <Immeuble x={500} y={340} largeur={84} etages={9} mur="paper" />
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
    case "magasin":
      return <Magasin vitrines={n} />;
    case "tournee":
      return <Tournee etapes={n} />;
    case "guichet":
      return <Guichet guichets={n} />;
    case "chantier":
      return <Chantier niveaux={n} />;
    case "immeubles":
      return <Immeubles agents={n} />;
    case "studio":
      return <Studio projets={n} />;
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
