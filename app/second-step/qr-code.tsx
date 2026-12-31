import QRCode from "qrcode";
import styles from "./second-step.module.css";

/** Drawn in the page itself, so the Content Security Policy need not allow images from data. */
export function QrCode({ text }: { text: string }) {
  const { size, data } = QRCode.create(text).modules;
  const squares = Array.from(data, (isDark, index) =>
    isDark ? `M${index % size} ${Math.floor(index / size)}h1v1h-1z` : "",
  ).join("");
  // Scanners need four empty squares around the code.
  return (
    <svg
      className={styles.qr}
      viewBox={`-4 -4 ${size + 8} ${size + 8}`}
      role="img"
      aria-label="Code to scan"
      shapeRendering="crispEdges"
    >
      <path d={squares} />
    </svg>
  );
}
