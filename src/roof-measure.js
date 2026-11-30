export const markColors = {
  point: "#b3311b",
  line: "#166382",
  area: "#276142",
  scale: "#654382",
};
// Coordinates are image pixels. Calibration relates a known horizontal length to that image.
export const measureKinds = {
  point: "Repère",
  line: "Longueur",
  area: "Surface projetée",
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function metresPerPixel(reference) {
  if (!reference || !(reference.metres > 0) || reference.points?.length !== 2)
    return null;
  const pixels = distance(...reference.points);
  return pixels > 0 ? reference.metres / pixels : null;
}
function cross(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}
function between(x, a, b) {
  return x >= Math.min(a, b) && x <= Math.max(a, b);
}
function onSegment(p, a, b) {
  return between(p.x, a.x, b.x) && between(p.y, a.y, b.y);
}
function intersect(a, b, c, d) {
  const ac = cross(a, b, c),
    ad = cross(a, b, d),
    ca = cross(c, d, a),
    cb = cross(c, d, b);
  return (
    (ac * ad < 0 && ca * cb < 0) ||
    (ac === 0 && onSegment(c, a, b)) ||
    (ad === 0 && onSegment(d, a, b)) ||
    (ca === 0 && onSegment(a, c, d)) ||
    (cb === 0 && onSegment(b, c, d))
  );
}
export function shapeAmount(kind, points) {
  if (kind === "point") return points.length === 1 ? 1 : 0;
  if (
    points.length < 2 ||
    points.some((p, i) => i && distance(p, points[i - 1]) === 0)
  )
    return 0;
  if (kind === "line")
    return points
      .slice(1)
      .reduce((sum, p, i) => sum + distance(points[i], p), 0);
  if (kind !== "area" || points.length < 3) return 0;
  let doubleArea = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    for (let k = i + 1; k < points.length; k++) {
      const l = (k + 1) % points.length;
      if (
        k !== j &&
        l !== i &&
        intersect(points[i], points[j], points[k], points[l])
      )
        return 0;
    }
    doubleArea += points[i].x * points[j].y - points[i].y * points[j].x;
  }
  return Math.abs(doubleArea) / 2;
}
export function measureText(mark, reference) {
  if (mark.kind === "point") return "Repère";
  const scale = metresPerPixel(reference);
  if (!scale) return "À étalonner";
  const area = mark.kind === "area";
  return (
    new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 })
      .format(shapeAmount(mark.kind, mark.points) * scale ** (area ? 2 : 1))
      .replace(/[\u202f\u00a0]/g, " ") + (area ? " m² projetés" : " m")
  );
}
