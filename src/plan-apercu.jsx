import React from "react";
import { markColors } from "./roof-measure";

// Aperçu du plan dans le devis : le client (et Olimpio) relient une ligne
// chiffrée au pan qu'elle concerne. Le survol marche dans les deux sens :
// une ligne allume son pan, un repère allume sa ligne.
export function PlanApercu({ reports = [], survol = "", onSurvol }) {
  const vues = reports.flatMap((r) =>
    (r.views || [])
      .filter((v) => v.image && v.marks?.length)
      .map((v) => ({ ...v, reportId: r.id })),
  );
  if (!vues.length) return null;
  return (
    <section className="plan-apercu" aria-label="Plans du chantier">
      <h3>Le plan du devis</h3>
      <p>
        Survole une ligne chiffrée : son pan s’allume ici. Survole un repère :
        la ligne correspondante s’allume dans le devis.
      </p>
      <div className="plan-apercu-vues">
        {vues.map((v) => {
          const trait = Math.max(2, v.width / 260),
            rayon = Math.max(5, v.width / 90),
            coords = (points) =>
              points.map((p) => `${p.x},${p.y}`).join(" ");
          return (
            <figure key={v.id}>
              <figcaption>
                {v.nom || v.title || v.building || "Vue du chantier"}
              </figcaption>
              <svg
                viewBox={`0 0 ${v.width} ${v.height}`}
                role="group"
                aria-label={
                  "Plan " + (v.nom || v.title || v.building || "du chantier")
                }
              >
                <image href={v.image} width={v.width} height={v.height} />
                {v.marks.map((m) => {
                  const actif = survol === m.id;
                  return (
                    <g
                      key={m.id}
                      className={"repere" + (actif ? " actif" : "")}
                      tabIndex={0}
                      role="button"
                      aria-label={m.number + " · " + m.label}
                      onMouseEnter={() => onSurvol?.(m.id)}
                      onMouseLeave={() => onSurvol?.("")}
                      onFocus={() => onSurvol?.(m.id)}
                      onBlur={() => onSurvol?.("")}
                      style={{ cursor: "pointer" }}
                    >
                      {m.kind === "area" ? (
                        <polygon
                          points={coords(m.points)}
                          fill={markColors.area}
                          fillOpacity={actif ? 0.45 : 0.22}
                          stroke={markColors.area}
                          strokeWidth={actif ? trait * 1.8 : trait}
                        />
                      ) : (
                        <polyline
                          fill="none"
                          points={coords(m.points)}
                          stroke={markColors[m.kind]}
                          strokeWidth={actif ? trait * 1.8 : trait}
                        />
                      )}
                      {actif && (
                        <circle
                          cx={m.points[0].x}
                          cy={m.points[0].y}
                          r={rayon * 2}
                          fill="none"
                          stroke="#ffd65b"
                          strokeWidth={trait * 1.4}
                        />
                      )}
                      <circle
                        cx={m.points[0].x}
                        cy={m.points[0].y}
                        r={rayon}
                        fill={markColors[m.kind]}
                        stroke="white"
                        strokeWidth={trait / 2}
                      />
                      <text
                        x={m.points[0].x}
                        y={m.points[0].y}
                        dy=".35em"
                        textAnchor="middle"
                        fill="white"
                        fontSize={rayon * 1.3}
                      >
                        {m.number}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </figure>
          );
        })}
      </div>
    </section>
  );
}
