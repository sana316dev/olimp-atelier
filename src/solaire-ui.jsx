import React from "react";
import { Button, Field } from "./ui";
import { HYPOTHESES, SEUIL_TVA_REDUITE, SOURCES_HYPOTHESES, scenarios } from "./solaire";

const MOIS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const nb = (v, d = 0) =>
  new Intl.NumberFormat("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d })
    .format(v)
    .replace(/[  ]/g, " ");
const pct = (v) => nb(v * 100) + " %";

/** Production mois par mois ; la part consommée sur place en plus foncé. */
export function GraphiqueMensuel({ etude }) {
  const m = etude.mensuel;
  if (!m) return null;
  const bilan = etude.bilan;
  const L = 560,
    H = 190,
    bas = 160,
    haut = 18,
    g = 34,
    pas = (L - g - 8) / 12,
    larg = pas * 0.62;
  const max = Math.ceil(Math.max(...m) / 100) * 100;
  const y = (v) => bas - ((bas - haut) * v) / max;
  const graduations = [0, 0.5, 1].map((k) => max * k);
  return (
    <figure className="sol-graphe">
      <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label="Production estimée mois par mois">
        {graduations.map((v) => (
          <g key={v}>
            <line x1={g} x2={L - 4} y1={y(v)} y2={y(v)} stroke="#e4ddd2" />
            <text x={g - 6} y={y(v) + 4} textAnchor="end" fontSize="10" fill="#7a736a">
              {nb(v)}
            </text>
          </g>
        ))}
        {m.map((v, i) => {
          const x = g + i * pas + (pas - larg) / 2;
          const auto = bilan ? bilan.mois[i].autoconsomme : 0;
          return (
            <g key={i}>
              <rect x={x} y={y(v)} width={larg} height={bas - y(v)} rx="3" fill="#f0b35a" />
              {bilan && <rect x={x} y={y(auto)} width={larg} height={bas - y(auto)} rx="3" fill="#c0622f" />}
              <text x={x + larg / 2} y={bas + 15} textAnchor="middle" fontSize="11" fill="#575b60">
                {MOIS[i]}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption>
        <span className="sol-puce prod" /> Production (kWh)
        {bilan && (
          <>
            {" "}
            <span className="sol-puce auto" /> dont consommée sur place
          </>
        )}
      </figcaption>
    </figure>
  );
}

export function EtudeSolaire({ plan, etude, change, onCadrer, onCalculer, releve, message }) {
  const hyp = { ...HYPOTHESES, ...(plan.solaireHyp || {}) };
  const setHyp = (cle, brut, facteur = 1) => {
    const t = String(brut).trim().replace(",", ".");
    const v = t === "" ? null : Number(t) * facteur;
    change("solaireHyp", { ...(plan.solaireHyp || {}), [cle]: Number.isFinite(v) ? v : null });
  };
  const b = etude.bilan,
    n = etude.nomenclature;
  return (
    <div className="sol">
      <div className="sol-tete">
        <h4>Étude solaire</h4>
        <Button type="button" onClick={onCadrer}>
          Cadrer sur la toiture
        </Button>
      </div>
      <div className="sol-cles">
        <div>
          <span>Puissance</span>
          <b>{nb(etude.kwc, 2)} kWc</b>
          <small>{etude.panneaux} panneaux de {etude.panneau.wc} Wc</small>
        </div>
        <div>
          <span>Production</span>
          <b>{etude.production ? nb(etude.production) + " kWh/an" : "à calculer"}</b>
          <small>
            {etude.productible ? nb(etude.productible) + " kWh par kWc" : "relevé PVGIS par pan"}
          </small>
        </div>
        <div>
          <span>Économie la 1re année</span>
          <b>{b ? nb(b.total) + " €" : "à estimer"}</b>
          <small>{b ? pct(b.tauxAutoconsommation) + " autoconsommés" : "consommation du client à saisir"}</small>
        </div>
        <div>
          <span>Surface de capteurs</span>
          <b>{nb(etude.surfaceCapteurs, 1)} m²</b>
          <small>sur {nb(etude.developpee, 1)} m² de couverture</small>
        </div>
      </div>
      {etude.kwc > SEUIL_TVA_REDUITE && (
        <p className="sol-alerte">
          {nb(etude.kwc, 2)} kWc : au-delà de {SEUIL_TVA_REDUITE} kWc, la TVA réduite à 5,5 % ne
          s’applique plus.{" "}
          <button type="button" className="lien" onClick={() => setHyp("puissanceMax", SEUIL_TVA_REDUITE)}>
            Limiter à {SEUIL_TVA_REDUITE} kWc
          </button>
        </p>
      )}
      {etude.plafonne && (
        <p className="sol-note">
          {etude.panneaux} panneaux posés sur {etude.possible} possibles, pour rester sous{" "}
          {nb(hyp.puissanceMax, 2)} kWc. Les pans les mieux exposés sont servis en premier.
        </p>
      )}
      {etude.aReleverPVGIS.length > 0 &&
        (plan.centre ? (
          <Button type="button" variant="primary" disabled={releve} onClick={onCalculer}>
            {releve ? "Relevé PVGIS en cours…" : "Calculer la production (PVGIS)"}
          </Button>
        ) : (
          <p className="sol-note">
            La production se calcule sur une vue chargée depuis une adresse (orthophoto IGN) : sa
            position est connue.
          </p>
        ))}
      {message && <p role="alert">{message}</p>}

      <div className="sol-defile">
      <table className="sol-table">
        <thead>
          <tr>
            <th>Pan</th>
            <th>Orientation</th>
            <th className="n">Inclinaison</th>
            <th>Pose</th>
            <th className="n">Panneaux</th>
            <th className="n">Production</th>
          </tr>
        </thead>
        <tbody>
          {etude.pans.map((p) => (
            <tr key={p.id}>
              <td>
                {p.number} · {p.label}
              </td>
              <td>
                {p.orientation ? p.orientation.nom : "à indiquer"}
                {p.orientation?.deduite && <small> déduite</small>}
              </td>
              <td className="n">{p.inclinaison}°</td>
              <td>
                {p.panneaux
                  ? p.rangees.length + " rangée" + (p.rangees.length > 1 ? "s" : "") + ", " + p.sens
                  : "libre"}
              </td>
              <td className="n">{p.panneaux}</td>
              <td className="n">{p.production ? nb(p.production) + " kWh" : "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>

      <GraphiqueMensuel etude={etude} />

      <fieldset className="sol-hyp">
        <legend>Le foyer du client</legend>
        <Field
          label="Consommation annuelle (kWh)"
          type="number"
          min="0"
          step="100"
          inputMode="numeric"
          placeholder="Sur la facture, ex. 6 000"
          value={plan.solaireHyp?.consommation ?? ""}
          onChange={(v) => setHyp("consommation", v)}
        />
        <Field
          label="Part consommée en journée (%)"
          type="number"
          min="0"
          max="100"
          step="5"
          value={Math.round(hyp.partJour * 100)}
          onChange={(v) => setHyp("partJour", v, 0.01)}
        />
        <Field
          label="Prix du kWh (€ TTC)"
          type="number"
          min="0"
          step="0.001"
          value={hyp.prixKwh}
          onChange={(v) => setHyp("prixKwh", v)}
        />
        <Field
          label="Prix de l’installation (€ TTC)"
          type="number"
          min="0"
          step="100"
          placeholder="Montant du devis"
          value={plan.solaireHyp?.prixInstallation ?? ""}
          onChange={(v) => setHyp("prixInstallation", v)}
        />
        <Field
          label="Puissance maximale (kWc)"
          type="number"
          min="0"
          step="0.5"
          placeholder="Sans limite"
          value={plan.solaireHyp?.puissanceMax ?? ""}
          onChange={(v) => setHyp("puissanceMax", v)}
        />
      </fieldset>

      {b && (
        <dl className="sol-bilan">
          <div>
            <dt>Consommée sur place</dt>
            <dd>
              {nb(b.autoconsomme)} kWh · {pct(b.tauxAutoconsommation)} de la production
            </dd>
          </div>
          <div>
            <dt>Besoins couverts</dt>
            <dd>{pct(b.tauxCouverture)} de la consommation du foyer</dd>
          </div>
          <div>
            <dt>Facture allégée</dt>
            <dd>{nb(b.economie)} € par an</dd>
          </div>
          <div>
            <dt>Surplus vendu</dt>
            <dd>
              {nb(b.surplus)} kWh · {nb(b.vente)} € par an
            </dd>
          </div>
          <div>
            <dt>Sur 20 ans</dt>
            <dd>{nb(b.vingtAns)} € à prix constants</dd>
          </div>
          {b.retour && (
            <div>
              <dt>Retour sur investissement</dt>
              <dd>
                {Number.isFinite(b.retour) ? "environ " + nb(b.retour, 1) + " ans" : "au-delà de 30 ans"}, à
                prix de l’électricité constant
              </dd>
            </div>
          )}
        </dl>
      )}

      {b && scenarios(etude, hyp).length > 1 && (
        <>
          <h5 className="sol-h5">Dimensionnements comparés</h5>
          <div className="sol-defile">
          <table className="sol-table">
            <thead>
              <tr>
                <th>Option</th>
                <th className="n">Panneaux</th>
                <th className="n">kWc</th>
                <th className="n">Sur place</th>
                <th className="n">Besoins couverts</th>
                <th className="n">Gain 1re année</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {scenarios(etude, hyp).map((o) => (
                <tr key={o.nom}>
                  <td>{o.nom}</td>
                  <td className="n">{o.panneaux}</td>
                  <td className="n">{nb(o.kwc, 2)}</td>
                  <td className="n">{pct(o.bilan.tauxAutoconsommation)}</td>
                  <td className="n">{pct(o.bilan.tauxCouverture)}</td>
                  <td className="n">
                    <b>{nb(o.bilan.total)} €</b>
                  </td>
                  <td className="n">
                    {o.panneaux === etude.panneaux ? (
                      <span className="sol-retenue">retenue</span>
                    ) : (
                      <button
                        type="button"
                        className="lien"
                        onClick={() =>
                          setHyp("puissanceMax", o.panneaux >= etude.possible ? "" : o.kwc)
                        }
                      >
                        Retenir
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <p className="sol-note">
            Retenir une option pose ce nombre de panneaux sur le plan : le plan de pose et le rapport
            suivent.
          </p>
        </>
      )}
      {n.panneaux > 0 && (
        <div className="sol-nomenclature">
          <h5>Matériel à prévoir (estimation)</h5>
          <ul>
            <li>
              <b>{n.panneaux}</b> panneaux et <b>{n.microOnduleurs}</b> micro-onduleurs
            </li>
            <li>
              <b>{nb(n.rails, 1)} m</b> de rails, <b>{n.crochets}</b> crochets de toit
            </li>
            <li>
              <b>{n.pincesIntermediaires}</b> pinces intermédiaires, <b>{n.pincesExtremite}</b> pinces
              d’extrémité
            </li>
          </ul>
        </div>
      )}

      <p className="sol-note">
        Panneaux de {nb(etude.panneau.largeur, 2)} × {nb(etude.panneau.hauteur, 2)} m posés entiers
        à {nb(etude.panneau.marge, 2)} m des bords ; pans nord laissés libres. Production PVGIS
        (Commission européenne) pour la pente et l’orientation de chaque pan, pertes 14 %.{" "}
        {SOURCES_HYPOTHESES.join(" ")} Étude indicative : fenêtres de toit, cheminée, ombres et
        charpente se vérifient à la visite technique.
      </p>
    </div>
  );
}
