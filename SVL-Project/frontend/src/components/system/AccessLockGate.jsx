import { useEffect, useState } from "react";
import { getAccessToken } from "../../utils/api";
import { getVendorSession } from "../../utils/vendorSession";
import { ACCESS_LOCKED, ACCESS_LOCKED_MESSAGE } from "../../config/accessLock";

/** Anything the user could act with - menu links, buttons, inputs, form controls. */
const INTERACTIVE_SELECTOR =
  'a, button, input, select, textarea, label, [role="button"], [role="menuitem"], [role="tab"], [onclick]';

/**
 * Licence / credit lock. Pages still render normally, but the moment a signed-in user clicks a
 * menu item or a button they are told their credits are exhausted and the action is dropped -
 * nothing navigates, nothing saves. Logging out is the one thing left working.
 */
export default function AccessLockGate({ children }) {
  const [notice, setNotice] = useState(false);

  useEffect(() => {
    if (!ACCESS_LOCKED) return undefined;

    const isSignedIn = () => Boolean(getAccessToken() || getVendorSession()?.vendorId);

    const intercept = (event) => {
      if (!isSignedIn()) return;
      const target = event.target instanceof Element ? event.target : null;
      // The notice's own controls, and logging out, have to keep working.
      if (target?.closest("[data-access-lock-notice], [data-access-lock-allow]")) return;
      // Menus must still open, otherwise the logout item inside them is unreachable.
      if (target?.closest('[data-bs-toggle="dropdown"], [data-access-lock-menu]')) return;
      if (event.type === "click" && !target?.closest(INTERACTIVE_SELECTOR)) return;

      event.preventDefault();
      event.stopPropagation();
      if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
      setNotice(true);
    };

    // Capture phase, so React's own handlers never run. Enter inside a form raises submit, which
    // is covered here - hooking keydown as well would swallow ordinary typing.
    document.addEventListener("click", intercept, true);
    document.addEventListener("submit", intercept, true);

    return () => {
      document.removeEventListener("click", intercept, true);
      document.removeEventListener("submit", intercept, true);
    };
  }, []);

  return (
    <>
      {children}
      {ACCESS_LOCKED && notice && (
        <div
          data-access-lock-notice
          className="d-flex align-items-center justify-content-center p-3"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 20000,
            background: "rgba(15, 23, 42, 0.6)",
            backdropFilter: "blur(2px)"
          }}
        >
          <div className="card border-0 shadow text-center" style={{ borderRadius: 16, maxWidth: 440, width: "100%" }}>
            <div className="card-body p-4 p-md-5">
              <i className="ti ti-lock-exclamation text-danger" style={{ fontSize: 48 }} />
              <h5 className="fw-bold mt-3 mb-2">Access Unavailable</h5>
              <p className="text-muted mb-4">{ACCESS_LOCKED_MESSAGE}</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setNotice(false)}
                style={{ borderRadius: 8, fontWeight: 600, padding: "10px 28px" }}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
