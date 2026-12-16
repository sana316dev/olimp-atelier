import React, { useState } from "react";
import { Button, Field } from "./ui";
import {
  ABERGEMENTS,
  COMMANDES,
  COUVERTURES,
  NATURES,
  SORTIE_DEFAUT,
  TRAVAUX,
  alertesSortie,
  debouche,
  descriptionSortie,
  EXTERIEURS,
  FENETRE_DEFAUT,
  INTERIEURS,
  LIGNE_DEFAUT,
  OUVERTURES,
  POSES,
  RACCORDS,
  SUPPORTS,
  SYSTEMES,
  TAILLES,
  alertesFenetre,
  descriptionFenetre,
  equipementsVue,
  fr2,
  libelleTaille,
  positionsSupports,
  protectionsFenetre,
  quantitesLigne,
  texteDevis,
  lib,
} from "./equipements";

const options = (obj) => Object.entries(obj);
const dateFr = (iso) => (iso ? iso.split("-").reverse().join("/") : "");
const pluriel = (n, un, plusieurs) => n + " " + (n > 1 ? plusieurs : un);

export const COULEURS_EQUIPEMENT = { "ligne-de-vie": "#c0622f", fenetre: "#2f5f8f", sortie: "#6d4f8f" };

/** Fiche d'une sortie de toit : nature, dimension, couverture, abergement, débouché. */
export function FicheSortie({ fiche, onChange }) {
  const f = { ...SORTIE_DEFAUT, ...fiche };
  const set = (k, v) => onChange({ ...f, [k]: v });
  const nombre = (v) => (v === "" ? null : Number(String(v).replace(",", ".")));
  const n = NATURES[f.nature] || NATURES.poele;
  const d = debouche(f);
  return (
    <div className="eq-fiche">
      <Field label="Sortie" options={options(NATURES).map(([k, x]) => [k, x.court])} value={f.nature} onChange={(v) => set("nature", v)} />
      {n.rond ? (
        <Field label="Diamètre extérieur (mm)" type="number" min="40" step="10" value={f.diametre} onChange={(v) => set("diametre", Number(v) || "")} />
      ) : (
        <div className="eq-deux">
          <Field label="Largeur (cm)" type="number" min="10" step="1" value={f.largeur} onChange={(v) => set("largeur", Number(v) || "")} />
          <Field label="Profondeur (cm)" type="number" min="10" step="1" value={f.profondeur} onChange={(v) => set("profondeur", Number(v) || "")} />
        </div>
      )}
      <Field label="Couverture" libre options={options(COUVERTURES)} value={f.couverture} onChange={(v) => set("couverture", v)} />
      <Field label="Étanchéité" libre options={options(ABERGEMENTS)} value={f.abergement} onChange={(v) => set("abergement", v)} />
      <Field label="Travaux" libre options={options(TRAVAUX)} value={f.travaux} onChange={(v) => set("travaux", v)} />
      {n.fumee && (
        <>
          <label className="eq-coche">
            <input type="checkbox" checked={Boolean(f.chapeau)} onChange={(e) => set("chapeau", e.target.checked)} />{" "}
            Chapeau en tête de conduit
          </label>
          <p className="eq-sous-titre">Débouché du conduit</p>
          {f.couverture === "terrasse" ? (
            <Field label="Hauteur de l’acrotère (m)" type="number" min="0" step="0.05" placeholder="facultatif" value={f.acrotere ?? ""} onChange={(v) => set("acrotere", nombre(v))} />
          ) : (
            <div className="eq-deux">
              <Field label="Pente du pan (%)" type="number" min="0" step="1" placeholder="à relever" value={f.pente ?? ""} onChange={(v) => set("pente", nombre(v))} />
              <Field label="Distance au faîtage (m)" type="number" min="0" step="0.1" placeholder="à l’horizontale" value={f.distanceFaitage ?? ""} onChange={(v) => set("distanceFaitage", nombre(v))} />
            </div>
          )}
          <Field label="Hauteur hors toit (m)" type="number" min="0" step="0.05" placeholder="côté amont" value={f.hauteurHorsToit ?? ""} onChange={(v) => set("hauteurHorsToit", nombre(v))} />
          {d && d.requis !== null && (
            <p className={"eq-debouche " + (d.conforme === false ? "ko" : d.conforme ? "ok" : "")}>
              {fr2(d.requis)} m demandés hors toit{d.mesure !== null ? " · " + fr2(d.mesure) + " m relevés" : ""}
              <small>{d.regle}</small>
            </p>
          )}
        </>
      )}
      {alertesSortie(f).map((a) => (
        <p className="eq-alerte" key={a}>
          {a}
        </p>
      ))}
    </div>
  );
}

/** Fiche d'une ligne de vie : système, support, utilisateurs, écart des supports. */
export function FicheLigne({ fiche, onChange }) {
  const f = { ...LIGNE_DEFAUT, ...fiche };
  const set = (k, v) => onChange({ ...f, [k]: v });
  const sys = SYSTEMES[f.systeme];
  return (
    <div className="eq-fiche">
      <Field
        label="Système"
        options={options(SYSTEMES).map(([k, s]) => [k, s.nom + " · " + s.norme])}
        value={f.systeme}
        onChange={(v) => set("systeme", v)}
      />
      <Field label="Fixation" libre options={options(SUPPORTS)} value={f.support} onChange={(v) => set("support", v)} />
      <Field
        label="Utilisateurs simultanés"
        type="number"
        min="1"
        max="4"
        step="1"
        value={f.utilisateurs}
        onChange={(v) => set("utilisateurs", Math.max(1, Math.min(4, Number(v) || 1)))}
      />
      <Field
        label="Écart maximal entre supports (m)"
        type="number"
        min="1"
        step="0.5"
        placeholder={String(sys.ecart).replace(".", ",") + " selon la notice"}
        value={f.ecartMax ?? ""}
        onChange={(v) => set("ecartMax", v === "" ? null : Number(String(v).replace(",", ".")))}
      />
      <Field label="Date de pose (si déjà posée)" type="date" value={f.pose || ""} onChange={(v) => set("pose", v)} />
      <small>
        L’écart entre supports et les fixations suivent la notice du fabricant du système posé : la
        valeur par défaut n’est qu’une hypothèse de chiffrage.
      </small>
    </div>
  );
}

/** Fiche d'une fenêtre de toit : taille, ouverture, commande, pose, raccord, protections. */
export function FicheFenetre({ fiche, onChange }) {
  const f = { ...FENETRE_DEFAUT, ...fiche };
  const set = (k, v) => onChange({ ...f, [k]: v });
  return (
    <div className="eq-fiche">
      <Field
        label="Taille"
        options={Object.keys(TAILLES).map((k) => [k, libelleTaille(k)])}
        value={f.taille}
        onChange={(v) => set("taille", v)}
      />
      <Field label="Ouverture" libre options={options(OUVERTURES)} value={f.ouverture} onChange={(v) => set("ouverture", v)} />
      <Field label="Commande" libre options={options(COMMANDES)} value={f.commande} onChange={(v) => set("commande", v)} />
      <Field label="Chantier" libre options={options(POSES)} value={f.pose} onChange={(v) => set("pose", v)} />
      <Field label="Raccord d’étanchéité" libre options={options(RACCORDS)} value={f.raccord} onChange={(v) => set("raccord", v)} />
      <Field label="Store intérieur" libre options={options(INTERIEURS)} value={f.interieur} onChange={(v) => set("interieur", v)} />
      {f.interieur && (
        <Field
          label="Commande du store"
          libre options={options(COMMANDES)}
          value={f.interieurCommande}
          onChange={(v) => set("interieurCommande", v)}
        />
      )}
      <Field
        label="Protection extérieure"
        libre options={options(EXTERIEURS)}
        value={f.exterieur}
        onChange={(v) => set("exterieur", v)}
      />
      {f.exterieur && (
        <Field
          label="Commande de la protection"
          libre options={options(COMMANDES)}
          value={f.exterieurCommande}
          onChange={(v) => set("exterieurCommande", v)}
        />
      )}
      {alertesFenetre(f).map((a) => (
        <p className="eq-alerte" key={a}>
          {a}
        </p>
      ))}
    </div>
  );
}

/** Détail d'un repère équipé, sous son nom dans la légende. */
export function DetailEquipement({ mark, plan, date, onChange }) {
  const [ouvert, setOuvert] = useState(false);
  const e = mark.equipement;
  if (!e) return null;
  let resume;
  if (e.type === "ligne-de-vie") {
    const q = quantitesLigne(mark, plan.reference, date);
    resume = [
      "Ligne de vie sur " + q.systeme + " (" + q.norme + ")",
      q.mesuree ? fr2(q.longueur) + " m" : "longueur à mesurer",
      q.intermediaires + " support" + (q.intermediaires > 1 ? "s" : "") + " intermédiaire" + (q.intermediaires > 1 ? "s" : ""),
      q.utilisateurs + " utilisateur" + (q.utilisateurs > 1 ? "s" : ""),
    ].join(" · ");
  } else if (e.type === "sortie") {
    const d = debouche(e);
    resume = [
      descriptionSortie(e),
      lib(TRAVAUX, e.travaux),
      d && d.conforme === false ? "débouché trop bas" : d && d.conforme ? "débouché conforme" : "",
    ]
      .filter(Boolean)
      .join(" · ");
  } else resume = [descriptionFenetre(e), ...protectionsFenetre(e)].join(" · ");
  return (
    <div className="eq-detail">
      <span>{resume}</span>{" "}
      <button type="button" className="lien" onClick={() => setOuvert(!ouvert)}>
        {ouvert ? "Fermer la fiche" : "Modifier la fiche"}
      </button>
      {ouvert &&
        (e.type === "ligne-de-vie" ? (
          <FicheLigne fiche={e} onChange={(f) => onChange({ ...mark, equipement: f })} />
        ) : e.type === "sortie" ? (
          <FicheSortie fiche={e} onChange={(f) => onChange({ ...mark, equipement: f })} />
        ) : (
          <FicheFenetre fiche={e} onChange={(f) => onChange({ ...mark, equipement: f })} />
        ))}
    </div>
  );
}

/** Dessin d'un repère équipé sur le plan : supports de la ligne de vie, cadre de la fenêtre. */
export function DessinEquipement({ mark, plan, radius }) {
  const e = mark.equipement;
  if (!e) return null;
  if (e.type === "ligne-de-vie" && mark.points.length > 1) {
    const supports = positionsSupports(mark, plan.reference);
    const bouts = [mark.points[0], mark.points[mark.points.length - 1]];
    return (
      <g pointerEvents="none">
        {supports.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={radius / 2.6} fill="#fff" stroke={COULEURS_EQUIPEMENT["ligne-de-vie"]} strokeWidth={radius / 7} />
        ))}
        {bouts.map((p, i) => (
          <rect
            key={"b" + i}
            x={p.x - radius / 2.2}
            y={p.y - radius / 2.2}
            width={radius / 1.1}
            height={radius / 1.1}
            fill={COULEURS_EQUIPEMENT["ligne-de-vie"]}
            stroke="#fff"
            strokeWidth={radius / 9}
          />
        ))}
      </g>
    );
  }
  if (e.type === "sortie") {
    // Le conduit vu de dessus, avec son abergement : un disque, ou un carré pour une souche.
    const p = mark.points[0];
    const s = radius * 1.1;
    const c = COULEURS_EQUIPEMENT.sortie;
    return (
      <g pointerEvents="none">
        {NATURES[e.nature]?.rond === false ? (
          <rect x={p.x + s * 0.9} y={p.y - s * 1.7} width={s * 1.8} height={s * 1.4} fill="rgba(109,79,143,.25)" stroke={c} strokeWidth={radius / 5} />
        ) : (
          <>
            <rect x={p.x + s * 0.7} y={p.y - s * 2.1} width={s * 2.2} height={s * 2.2} rx={s / 3} fill="rgba(109,79,143,.18)" stroke={c} strokeWidth={radius / 7} />
            <circle cx={p.x + s * 1.8} cy={p.y - s} r={s * 0.6} fill="#fff" stroke={c} strokeWidth={radius / 5} />
          </>
        )}
      </g>
    );
  }
  if (e.type === "fenetre") {
    const p = mark.points[0];
    const s = radius * 1.35;
    return (
      <g pointerEvents="none">
        <rect x={p.x - s} y={p.y - s * 1.3} width={s * 2} height={s * 2.6} rx={s / 5} fill="rgba(47,95,143,.25)" stroke={COULEURS_EQUIPEMENT.fenetre} strokeWidth={radius / 5} />
        <line x1={p.x - s} y1={p.y} x2={p.x + s} y2={p.y} stroke={COULEURS_EQUIPEMENT.fenetre} strokeWidth={radius / 8} />
      </g>
    );
  }
  return null;
}

/** Synthèse des équipements de la vue : lignes de vie, fenêtres, nomenclature. */
export function PanneauEquipements({ plan, date }) {
  const [copie, setCopie] = useState("");
  const eq = equipementsVue(plan, date);
  if (!eq) return null;
  const longueur = eq.lignes.reduce((s, l) => s + l.q.longueur, 0);
  async function copier() {
    try {
      await navigator.clipboard.writeText(texteDevis(eq.nomenclature));
      setCopie("Nomenclature copiée : colle-la dans le champ de dictée d’un devis, ou partage-la avec le fournisseur.");
    } catch {
      setCopie("Copie impossible sur cet appareil : sélectionne le tableau à la main.");
    }
  }
  return (
    <div className="eq-panneau">
      <h4>Équipements de la vue</h4>
      <div className="eq-cles">
        {eq.lignes.length > 0 && (
          <div>
            <span>Lignes de vie</span>
            <b>{fr2(longueur)} m</b>
            <small>
              {eq.lignes.length} ligne{eq.lignes.length > 1 ? "s" : ""} · prochaine vérification{" "}
              {dateFr(eq.lignes.map((l) => l.q.prochaineVerification).sort()[0])}
            </small>
          </div>
        )}
        {eq.fenetres.length > 0 && (
          <div>
            <span>Fenêtres de toit</span>
            <b>{eq.fenetres.length}</b>
            <small>
              {Object.entries(
                eq.fenetres.reduce((a, { f }) => ({ ...a, [f.commande]: (a[f.commande] || 0) + 1 }), {}),
              )
                .map(([c, n]) => n + " " + lib(COMMANDES, c))
                .join(" · ")}
            </small>
          </div>
        )}
        {eq.sorties.length > 0 && (
          <div>
            <span>Sorties de toit</span>
            <b>{eq.sorties.length}</b>
            <small>
              {Object.entries(eq.sorties.reduce((a, { s }) => ({ ...a, [s.nature]: (a[s.nature] || 0) + 1 }), {}))
                .map(([k, n]) => n + " " + (NATURES[k]?.court || k).toLowerCase())
                .join(" · ")}
              {eq.sorties.some(({ s }) => debouche(s)?.conforme === false) ? " · débouché à rehausser" : ""}
            </small>
          </div>
        )}
        {eq.fenetres.some(({ f }) => f.interieur || f.exterieur) && (
          <div>
            <span>Stores et volets</span>
            <b>{eq.fenetres.reduce((s, { f }) => s + (f.interieur ? 1 : 0) + (f.exterieur ? 1 : 0), 0)}</b>
            <small>
              {[
                pluriel(eq.fenetres.filter(({ f }) => f.exterieur === "volet").length, "volet", "volets"),
                pluriel(eq.fenetres.filter(({ f }) => f.exterieur === "paresoleil").length, "store extérieur", "stores extérieurs"),
                pluriel(eq.fenetres.filter(({ f }) => f.interieur).length, "store intérieur", "stores intérieurs"),
              ]
                .filter((t) => !t.startsWith("0 "))
                .join(" · ")}
            </small>
          </div>
        )}
      </div>
      <div className="sol-defile">
        <table className="eq-table">
          <thead>
            <tr>
              <th>Article</th>
              <th>Précision</th>
              <th className="n">Quantité</th>
            </tr>
          </thead>
          <tbody>
            {eq.nomenclature.map((i) => (
              <tr key={i.designation + i.detail}>
                <td>{i.designation}</td>
                <td>{i.detail}</td>
                <td className="n">
                  <b>{fr2(i.quantite)}</b> {i.unite}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button type="button" onClick={copier}>
        Copier pour le devis
      </Button>
      {copie && <p className="eq-note">{copie}</p>}
      <p className="eq-note">
        Dans le devis du chantier, « Reprendre les équipements repérés » ajoute ces lignes directement,
        au tarif du catalogue.
      </p>
      {eq.sorties.some(({ s }) => NATURES[s.nature]?.fumee) && (
        <p className="eq-note">
          Conduit de fumée : ramonage au moins une fois par an par un professionnel, qui remet un
          certificat ; deux fois, dont une pendant la période de chauffe, pour un usage soutenu au bois.
        </p>
      )}
      {eq.lignes.length > 0 && (
        <p className="eq-note">
          Une ligne de vie se vérifie au moins une fois par an par une personne compétente, et après
          tout arrêt de chute. La plaque signalétique, posée à l’accès, indique le nombre
          d’utilisateurs et la date de la dernière vérification.
        </p>
      )}
    </div>
  );
}
