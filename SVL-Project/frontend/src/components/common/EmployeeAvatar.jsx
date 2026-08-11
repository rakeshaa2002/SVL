import { useState } from "react";
import { Link } from "react-router-dom";

const PALETTE = [
  "#4f46e5", "#7c3aed", "#0891b2", "#0d9488", "#16a34a",
  "#ca8a04", "#dc2626", "#db2777", "#4338ca", "#0284c7",
];

function getInitials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getColor(name) {
  const str = String(name || "?");
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

/**
 * Renders a profile photo, falling back to a per-person colored initials
 * badge (instead of a broken-image icon or one shared placeholder photo)
 * when no photo is set or the photo URL fails to load.
 */
export default function EmployeeAvatar({
  src,
  name,
  to,
  className = "avatar",
  imgClassName = "rounded-circle",
}) {
  const [errored, setErrored] = useState(false);
  const showImage = Boolean(src) && !errored;

  const content = showImage ? (
    <img
      src={src}
      className={imgClassName}
      alt={name || "Employee"}
      onError={() => setErrored(true)}
    />
  ) : (
    <span
      className={imgClassName}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        background: getColor(name),
        color: "#fff",
        fontWeight: 700,
        fontSize: "0.85rem",
        letterSpacing: "0.02em",
      }}
    >
      {getInitials(name)}
    </span>
  );

  if (to) {
    return (
      <Link to={to} className={className}>
        {content}
      </Link>
    );
  }

  return <span className={className}>{content}</span>;
}
