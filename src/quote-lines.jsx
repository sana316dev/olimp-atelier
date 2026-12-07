import React from "react";
import { HardHat, Package, Receipt, Plus, Trash2 } from "lucide-react";
import { Field } from "./ui";
import { line, euro } from "./model";
import { totalLigneHT } from "./voltis/types";
import {
  avecParts,
  margeLigne,
  partsLigne,
  totauxPrix,
} from "./prix";
export const groups = [
  ["main_oeuvre", "Main-d’œuvre", HardHat],
  ["materiel", "Matériaux", Package],
  ["frais", "Frais annexes", Receipt],
];

const pourcent = (taux) =>
  taux === null || taux === undefined
    ? ""
    : new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(
        Math.round(taux * 100),
      ) + " %";

// Chaque ligne se lit en deux parts : la fourniture (matériau, achat réel
// connu) et la main-d'œuvre (le travail). La marge ne porte que sur la
// fourniture achetée : c'est la seule que l'atelier avance.
export function QuoteLines({
  lines,
  frozen,
  add,
  change,
  patch,
  remove,
  survol,
  onSurvol,
}) {
  const totaux = totauxPrix(lines);
  function modifierParts(l, changement) {
    const parts = partsLigne(l);
    // On repart de ce qui est écrit dans la ligne, pas des parts recalculées :
    // une fourniture fournie par le client est facturée 0 € mais reste
    // mémorisée, sinon la décocher effacerait le prix saisi.
    patch(
      l.id,
      avecParts(l, {
        fournitureHT: l.fournitureHT ?? parts.fourniture,
        mainOeuvreHT: l.mainOeuvreHT ?? parts.mainOeuvre,
        achatHT: l.achatHT ?? parts.achat,
        fournitureClient: l.fournitureClient ?? parts.client,
        ...changement,
      }),
    );
  }
  const lienSurvol = (l) => {
    const marque = l.origine?.markId;
    return marque && onSurvol
      ? {
          onMouseEnter: () => onSurvol(marque),
          onMouseLeave: () => onSurvol(""),
          onFocus: () => onSurvol(marque),
          onBlur: () => onSurvol(""),
        }
      : {};
  };
  return (
    <section className="quote-lines" aria-label="Postes du chiffrage">
      {groups.map(([type, label, Icon]) => {
        const items = lines.filter((l) => l.type === type);
        if (frozen && !items.length) return null;
        const vente = items.reduce((s, l) => s + totalLigneHT(l), 0);
        const marges = items.map(margeLigne),
          marge = marges.reduce((s, m) => s + m.marge, 0),
          // Une marge sans achat saisi n'apprend rien : on ne l'affiche pas.
          cout = marges.reduce((s, m) => s + m.cout, 0);
        return (
          <section className={"trade-group " + type} key={type}>
            <div className="trade-title">
              <span className="trade-icon">
                <Icon size={19} />
              </span>
              <h3>{label}</h3>
              {items.length > 0 && cout > 0 && (
                <small className="trade-marge">marge {euro(marge)}</small>
              )}
              <strong>{euro(vente)} HT</strong>
            </div>
            {items.map((l) => {
              const parts = partsLigne(l),
                marge = margeLigne(l);
              return (
                <div
                  className={
                    "trade-line" +
                    (survol && l.origine?.markId === survol ? " survol" : "")
                  }
                  key={l.id}
                  {...lienSurvol(l)}
                >
                  {frozen ? (
                    <>
                      <div className="spread">
                        <b>{l.designation}</b>
                        <b>{euro(totalLigneHT(l))}</b>
                      </div>
                      <small>
                        {l.quantite} {l.unite} × {euro(l.prixUnitaireHT)} HT
                        {Number(l.remisePourcent) > 0
                          ? " · remise " + l.remisePourcent + " %"
                          : ""}
                        {l.reference ? " · Réf. " + l.reference : ""}
                      </small>
                      <small className="ligne-parts">
                        {parts.client
                          ? "Fourniture fournie par le client"
                          : "dont fourniture " +
                            euro(parts.fourniture) +
                            " et main-d’œuvre " +
                            euro(parts.mainOeuvre)}
                      </small>
                    </>
                  ) : (
                    <>
                      <div className="tools">
                        <Field
                          label="Désignation"
                          value={l.designation}
                          onChange={(v) => change(l.id, "designation", v)}
                        />
                        <button
                          className="icon"
                          aria-label={"Retirer " + (l.designation || "la ligne")}
                          onClick={() => remove(l.id)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                      <div className="line-cols trois">
                        <Field
                          label="Quantité"
                          type="number"
                          step="any"
                          min="0"
                          value={l.quantite}
                          onChange={(v) => change(l.id, "quantite", v)}
                        />
                        <Field
                          label="Unité"
                          type="text"
                          value={l.unite}
                          onChange={(v) => change(l.id, "unite", v)}
                        />
                        <Field
                          label="Remise (%)"
                          type="number"
                          step="any"
                          min="0"
                          max="100"
                          value={l.remisePourcent}
                          onChange={(v) => change(l.id, "remisePourcent", v)}
                        />
                      </div>
                      <div className="prix-parts">
                        <Field
                          label="Fourniture (€/u)"
                          type="number"
                          step="any"
                          min="0"
                          disabled={parts.client}
                          value={parts.client ? l.fournitureHT ?? "" : parts.fourniture}
                          onChange={(v) =>
                            modifierParts(l, { fournitureHT: v })
                          }
                        />
                        <Field
                          label="Main-d’œuvre (€/u)"
                          type="number"
                          step="any"
                          min="0"
                          value={parts.mainOeuvre}
                          onChange={(v) =>
                            modifierParts(l, { mainOeuvreHT: v })
                          }
                        />
                        <Field
                          label="Achat fourniture (€/u)"
                          type="number"
                          step="any"
                          min="0"
                          disabled={parts.client}
                          value={parts.client ? l.achatHT ?? "" : parts.achat}
                          onChange={(v) => modifierParts(l, { achatHT: v })}
                        />
                        <p className="prix-recap">
                          <b>
                            {l.prixUnitaireHT === ""
                              ? "à renseigner"
                              : euro(totalLigneHT(l)) + " HT"}
                          </b>
                          <small>
                            {parts.client
                              ? "fourniture client · main-d’œuvre seule"
                              : "marge " +
                                euro(marge.marge) +
                                // Un pourcentage n'a de sens que si un achat
                                // est saisi : sans lui, la marge vaut le prix.
                                (marge.cout > 0 && marge.taux !== null
                                  ? " · " + pourcent(marge.taux)
                                  : "")}
                          </small>
                        </p>
                      </div>
                      <label className="case">
                        <input
                          type="checkbox"
                          checked={Boolean(l.fournitureClient)}
                          onChange={(e) => {
                            const coche = e.target.checked;
                            // Fourniture client : la ligne vit désormais de la
                            // pose seule. Sans prix de main-d'œuvre, le champ
                            // se vide et demande le tarif au lieu d'afficher
                            // une ligne à 0 €.
                            modifierParts(l, {
                              fournitureClient: coche,
                              ...(coche && !(Number(parts.mainOeuvre) > 0)
                                ? { mainOeuvreHT: "" }
                                : {}),
                            });
                          }}
                        />{" "}
                        Fourniture fournie par le client
                      </label>
                      <div className="line-footer">
                        <details>
                          <summary>Détails de la ligne</summary>
                          <Field
                            label="Référence"
                            value={l.reference}
                            onChange={(v) => change(l.id, "reference", v)}
                          />
                          <Field
                            label="Nature"
                            value={l.type}
                            options={groups.map(([k, l]) => [k, l])}
                            onChange={(v) => change(l.id, "type", v)}
                          />
                        </details>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
            {!frozen && (
              <button
                className="trade-add"
                onClick={() => add([line({ type })])}
              >
                <Plus size={15} />{" "}
                {type === "materiel"
                  ? "Ajouter un matériau"
                  : type === "frais"
                    ? "Ajouter un frais annexe"
                    : "Ajouter de la main-d’œuvre"}
              </button>
            )}
          </section>
        );
      })}
      {lines.length > 0 && (
        <p className="quote-marge" aria-live="polite">
          <span>
            Prix HT <b>{euro(totaux.vente)}</b>
          </span>
          <span>
            Achat fourniture <b>{euro(totaux.cout)}</b>
          </span>
          <span>
            Marge après achats <b>{euro(totaux.marge)}</b>
            {totaux.taux !== null ? " (" + pourcent(totaux.taux) + ")" : ""}
          </span>
        </p>
      )}
    </section>
  );
}
