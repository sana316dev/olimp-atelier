import QRCode from "qrcode";

export const qrOptions = { errorCorrectionLevel: "M", margin: 4 };
export const reviewQrSize = 34;

export function safeReview(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : "";
  } catch {
    return "";
  }
}

// Keep four light modules on all sides and enough ink per module for a desk printer.
export function printableCode(payload, side) {
  if (!payload || payload.length > 2500) return null;
  try {
    const { modules } = QRCode.create(payload, qrOptions);
    return side / (modules.size + 8) >= 0.38 ? modules : null;
  } catch {
    return null;
  }
}
