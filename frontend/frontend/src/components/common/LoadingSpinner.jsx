export default function LoadingSpinner({
  isLoading = true,
  size = "page",
  className = "",
  label = "Loading",
}) {
  if (!isLoading) return null;

  // Product decision: pages must not flash a big centred spinner while they open or
  // refresh — content appears in place instead, with the RouteProgress bar at the top
  // of the window signalling the load. `size="page"` (explicit, or via this component's
  // default) is only ever used for whole-page/table loading states, so suppressing it
  // here covers every page from one spot. Inline spinners (`size="sm"`/`"lg"`) still
  // render, because a button that shows nothing while saving looks broken.
  // Screen readers keep the live region below so the load is still announced.
  if (size === "page") {
    return (
      <span className="visually-hidden" role="status" aria-live="polite">
        {label}
      </span>
    );
  }

  const classes = [
    "loading-spinner",
    size ? `loading-spinner--${size}` : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={classes} role="status" aria-label={label}>
      <span className="visually-hidden">{label}</span>
    </span>
  );
}
