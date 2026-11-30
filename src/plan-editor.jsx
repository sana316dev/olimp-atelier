import React, { useState } from "react";
import { Button, Field, Files, readAttachment } from "./ui";
import {
  measureKinds,
  markColors,
  measureText,
  metresPerPixel,
  shapeAmount,
} from "./roof-measure";
import { uid } from "./model";
import { geocoder } from "./geo";
import { orthophoto } from "./orthophoto";

export async function planImage(file) {
  if (!["image/jpeg", "image/webp", "image/png"].includes(file.type))
    throw Error("Choisis une image JPEG, PNG ou WebP.");
  const original = await readAttachment(file);
  const img = new Image();
  img.src = original.data;
  await img.decode();
  const ratio = Math.min(
    1,
    1800 / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return {
    image: canvas.toDataURL("image/jpeg", 0.86),
    width: canvas.width,
    height: canvas.height,
  };
}

export function PlanEditor({ plan, onChange, adresse }) {
  const [address, setAddress] = useState(adresse || plan.adresse || ""),
    [ortho, setOrtho] = useState(false);
  const [kind, setKind] = useState("point"),
    [points, setPoints] = useState([]),
    [label, setLabel] = useState(""),
    [length, setLength] = useState(""),
    [error, setError] = useState(""),
    [cursor, setCursor] = useState(null),
    [loading, setLoading] = useState(false);
  const change = (key, value) => onChange({ ...plan, [key]: value });
  const center = cursor || {
    x: Math.round(plan.width / 2),
    y: Math.round(plan.height / 2),
  };
  function pick(p) {
    setError("");
    setPoints((prev) =>
      kind === "point"
        ? [p]
        : kind === "scale" && prev.length >= 2
          ? [p]
          : [...prev, p],
    );
  }
  function add() {
    if (kind === "scale") {
      const reference = { points, metres: Number(length) };
      if (!Number.isFinite(reference.metres) || !metresPerPixel(reference))
        return setError(
          "Place deux points distincts et indique leur distance réelle en mètres.",
        );
      change("reference", reference);
    } else {
      if (!label.trim() || !shapeAmount(kind, points))
        return setError(
          "Nomme l’ouvrage et vérifie le tracé. Une surface demande au moins trois sommets et un contour sans croisement.",
        );
      const n = Math.max(0, ...plan.marks.map((m) => m.number)) + 1;
      change("marks", [
        ...plan.marks,
        { id: uid(), number: n, kind, label: label.trim(), points },
      ]);
      setLabel("");
    }
    setPoints([]);
    setError("");
  }
  // Repérage sur l'orthophoto IGN : l'échelle est connue, donc le tracé se
  // mesure directement en mètres, sans étalonnage manuel.
  async function chargerOrtho() {
    if (ortho || !address.trim()) return;
    setOrtho(true);
    setError("");
    try {
      const point = await geocoder(address.trim());
      if (!point) throw Error("Adresse introuvable. Précise la commune.");
      const photo = await orthophoto({ lon: point.lon, lat: point.lat });
      const metres = photo.width * photo.metresParPixel;
      onChange({
        ...plan,
        image: photo.image,
        width: photo.width,
        height: photo.height,
        adresse: address.trim(),
        source:
          photo.attribution +
          " · " +
          point.label +
          " · " +
          metres.toFixed(0) +
          " m de large",
        reference: {
          points: [
            { x: 0, y: Math.round(photo.height / 2) },
            { x: photo.width, y: Math.round(photo.height / 2) },
          ],
          metres: Number(metres.toFixed(1)),
        },
        echelleAuto: true,
      });
    } catch (e) {
      setError(
        e.message === "Tuile IGN indisponible"
          ? "Orthophoto IGN indisponible. Réessaie ou importe un plan."
          : e.message,
      );
    } finally {
      setOrtho(false);
    }
  }
  const radius = Math.max(plan.width || 0, plan.height || 0) / 55;
  const coords = (pts) => pts.map((p) => `${p.x},${p.y}`).join(" ");
  return (
    <div className="pro-plan">
      <div className="pair">
        <Field
          required
          label="Bâtiment"
          value={plan.building}
          onChange={(v) => change("building", v)}
        />
        <Field
          required
          label="Vue ou zone"
          value={plan.title}
          onChange={(v) => change("title", v)}
        />
      </div>
      {!plan.image ? (
        <>
        <div className="ortho-box">
          <Field
            label="Repérer le toit d'une adresse (orthophoto IGN)"
            placeholder="21 rue des Meuniers, Montbrison"
            value={address}
            onChange={setAddress}
          />
          <Button
            type="button"
            disabled={ortho || loading || !address.trim()}
            onClick={chargerOrtho}
          >
            {ortho ? "Chargement de l’orthophoto…" : "Charger l’orthophoto"}
          </Button>
          <small>
            Fond BD ORTHO 20 cm de l’IGN, gratuit et sans clé, Licence
            Ouverte 2.0. L’échelle est connue : trace l’emprise, la surface
            projetée se calcule seule. Vérifie la date de prise de vue avant
            de t’appuyer dessus.
          </small>
        </div>
        <Files
          label={loading ? "Lecture du plan…" : "Ou importer un plan autorisé"}
          accept="image/jpeg,image/png,image/webp"
          onFiles={async ([file]) => {
            if (loading) return;
            setLoading(true);
            try {
              const image = await planImage(file);
              onChange({ ...plan, ...image });
              setError("");
            } catch (e) {
              setError(e.message);
            } finally {
              setLoading(false);
            }
          }}
        />
        </>
      ) : (
        <>
          <Field
            required
            label="Source du plan et attribution"
            placeholder="Ex. plan fourni par le gestionnaire, mai 2026"
            value={plan.source}
            onChange={(v) => change("source", v)}
          />
          <Field
            label="Outil de tracé"
            options={[
              ["point", "Repère"],
              ["scale", "Étalonner le plan"],
              ["line", "Longueur"],
              ["area", "Surface projetée"],
            ]}
            value={kind}
            onChange={(v) => {
              setKind(v);
              setPoints([]);
              setError("");
            }}
          />
          <p>
            Touche le plan pour placer les points. Au clavier, utilise les
            flèches puis Entrée. Les cotes sont à vérifier sur place.
          </p>
          <svg
            className="roof-plan"
            viewBox={`0 0 ${plan.width} ${plan.height}`}
            role="group"
            aria-label="Plan interactif du bâtiment"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                pick(center);
                return;
              }
              const dir = {
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
                ArrowRight: [1, 0],
                ArrowLeft: [-1, 0],
              }[e.key];
              if (dir) {
                e.preventDefault();
                const step = e.shiftKey
                  ? 1
                  : Math.max(1, Math.round(plan.width / 50));
                setCursor({
                  x: Math.max(
                    0,
                    Math.min(plan.width, center.x + dir[0] * step),
                  ),
                  y: Math.max(
                    0,
                    Math.min(plan.height, center.y + dir[1] * step),
                  ),
                });
              }
            }}
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              pick({
                x: Math.round(
                  ((e.clientX - box.left) / box.width) * plan.width,
                ),
                y: Math.round(
                  ((e.clientY - box.top) / box.height) * plan.height,
                ),
              });
            }}
          >
            <image href={plan.image} width={plan.width} height={plan.height} />
            {plan.reference && !plan.echelleAuto && (
              <polyline
                points={coords(plan.reference.points)}
                stroke={markColors.scale}
                strokeDasharray={`${radius} ${radius / 2}`}
                strokeWidth={radius / 3}
              />
            )}
            {plan.marks.map((m) => (
              <g key={m.id}>
                {m.kind === "area" ? (
                  <polygon
                    points={coords(m.points)}
                    fill={markColors.area}
                    fillOpacity=".23"
                    stroke={markColors.area}
                    strokeWidth={radius / 3}
                  />
                ) : (
                  <polyline
                    fill="none"
                    points={coords(m.points)}
                    stroke={markColors[m.kind]}
                    strokeWidth={radius / 3}
                  />
                )}
                <circle
                  cx={m.points[0].x}
                  cy={m.points[0].y}
                  r={radius}
                  fill={markColors[m.kind]}
                  stroke="white"
                  strokeWidth={radius / 8}
                />
                <text
                  x={m.points[0].x}
                  y={m.points[0].y}
                  dy=".35em"
                  textAnchor="middle"
                  fill="white"
                  fontSize={radius * 1.35}
                >
                  {m.number}
                </text>
              </g>
            ))}
            <polyline
              fill="none"
              points={coords(points)}
              stroke="#ffd65b"
              strokeWidth={radius / 3}
            />
            {points.map((p, i) => (
              <circle
                key={i}
                cx={p.x}
                cy={p.y}
                r={radius / 2}
                fill="#ffd65b"
                stroke="#222"
                strokeWidth={radius / 9}
              />
            ))}
            <circle
              className="plan-cursor"
              cx={center.x}
              cy={center.y}
              r={radius}
              fill="none"
              stroke="white"
              strokeWidth={radius / 3}
            />
          </svg>
          {kind === "scale" ? (
            <Field
              label="Distance horizontale connue (m)"
              type="number"
              min="0.01"
              step="any"
              value={length}
              onChange={setLength}
            />
          ) : (
            <Field
              label="Ouvrage repéré"
              placeholder="Ex. caniveau nord, lanterneau, descente EP"
              value={label}
              onChange={setLabel}
            />
          )}
          <div className="actions">
            <Button
              type="button"
              disabled={!points.length}
              onClick={() => setPoints(points.slice(0, -1))}
            >
              Annuler le dernier point
            </Button>
            <Button type="button" disabled={!points.length} onClick={add}>
              {kind === "scale" ? "Appliquer l’échelle" : "Ajouter le repère"}
            </Button>
          </div>
          {plan.reference && (
            <small>
              {plan.echelleAuto
                ? "Échelle de l’orthophoto · " +
                  plan.reference.metres +
                  " m sur la largeur de l’image"
                : "Étalonnage · " +
                  plan.reference.metres +
                  " m entre les points de référence"}
            </small>
          )}
          <ol className="plan-legend">
            {plan.marks.map((m) => (
              <li key={m.id}>
                <b>
                  {m.number} · {m.label}
                </b>{" "}
                {measureKinds[m.kind]} · {measureText(m, plan.reference)}{" "}
                <button
                  type="button"
                  aria-label={"Retirer " + m.label}
                  onClick={() =>
                    change(
                      "marks",
                      plan.marks.filter((x) => x.id !== m.id),
                    )
                  }
                >
                  Retirer
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
      <Field
        label="Constats et travaux pour cette vue"
        area
        value={plan.notes}
        onChange={(v) => change("notes", v)}
      />
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
