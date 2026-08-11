import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import "../../assets/css/LoginAuth.css";
import { getMyPageKeys } from "../../api/pageAccessApi";
import { getDefaultLandingPath } from "../../constants/pageAccess";
import { loginVendor } from "../../api/vendorAuthApi";
import { setVendorSession } from "../../utils/vendorSession";

const REMEMBERED_IDENTIFIER_KEY = "rememberedLoginIdentifier";

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, isAuthenticated, user, loading: authLoading } = useAuth();

  const [loginMode, setLoginMode] = useState("staff"); // "staff" | "vendor"
  // "Remember me" persists only the username, never the password — it prefills the
  // field on the next visit. Deliberately not tied to token lifetime: tokens already
  // persist via AuthContext, and making that conditional would change session
  // security semantics for everyone who leaves the box unticked.
  const [rememberMe, setRememberMe] = useState(
    () => Boolean(localStorage.getItem(REMEMBERED_IDENTIFIER_KEY)),
  );
  const [identifier, setIdentifier] = useState(
    () => localStorage.getItem(REMEMBERED_IDENTIFIER_KEY) || "",
  );
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  // Seeded when AuthContext bounced us here after a failed token refresh, so an
  // expired session explains itself instead of looking like a random logout.
  const [error, setError] = useState(() =>
    new URLSearchParams(window.location.search).get("reason") === "session-expired"
      ? "Your session expired. Please sign in again."
      : "",
  );
  const [loading, setLoading] = useState(false);
  // Falls back to a hand-drawn mark only if /assets/img/svl-logo.png fails to load.
  const [logoImgUsable, setLogoImgUsable] = useState(true);

  if (authLoading) {
    return null;
  }

  // Stay on login page even if an existing session is present.

  // Called only after credentials are accepted, so a typo is never remembered.
  const rememberIdentifier = () => {
    if (rememberMe) {
      localStorage.setItem(REMEMBERED_IDENTIFIER_KEY, identifier.trim());
    } else {
      localStorage.removeItem(REMEMBERED_IDENTIFIER_KEY);
    }
  };

  const handleModeSwitch = (mode) => {
    if (mode === loginMode) return;
    setLoginMode(mode);
    setIdentifier("");
    setPassword("");
    setError("");
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (loginMode === "vendor") {
        const vendor = await loginVendor(identifier, password);
        // Keep refresh token only in httpOnly cookie; persist vendor access token for API calls.
        setVendorSession({
          vendorId: vendor?.vendorId || null,
          vendorName: vendor?.vendorName || "",
          username: vendor?.username || "",
          officialEmail: vendor?.officialEmail || "",
          status: vendor?.status || "",
          accessToken: vendor?.accessToken || null,
        });
        rememberIdentifier();
        navigate("/vendor", { replace: true });
        return;
      }

      sessionStorage.setItem("lastLoginIdentifier", identifier.trim());
      const data = await login(identifier, password);
      rememberIdentifier();
      if (data?.forcePasswordChange) {
        navigate("/force-change-password", { replace: true });
        return;
      }
      if (data?.isProfileIncomplete) {
        navigate("/complete-profile", { replace: true });
        return;
      }
      const role = String(data?.user?.role || "").toUpperCase();
      const visiblePageKeys = await getMyPageKeys().catch(() => []);
      const landingPath = getDefaultLandingPath(role, visiblePageKeys);
      sessionStorage.setItem("showWelcomeToast", "1");
      navigate(landingPath, { replace: true });
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Invalid username or password";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="signin-shell">
      <div className="signin-grid">
        {/* Brand panel */}
        <div className="signin-brand">
          <div className="signin-3d-fx">
            <div className="signin-3d-grid-floor"></div>
            <div className="signin-3d-grid-ceiling"></div>
            <div className="signin-3d-orb orb-1"></div>
            <div className="signin-3d-orb orb-2"></div>
          </div>

          <div className="signin-brand-top">
            {logoImgUsable ? (
              <img
                src="/assets/img/logo-white.svg"
                alt="SVL Packaging Printing"
                className="signin-brand-logo-img"
                onError={() => setLogoImgUsable(false)}
              />
            ) : (
              <div className="signin-brand-logo-chip">
                <svg
                  width="52"
                  height="52"
                  viewBox="0 0 40 40"
                  aria-hidden="true"
                  className="signin-brand-logo-mark"
                >
                  <defs>
                    <linearGradient id="svlRed" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#ff4d4d" />
                      <stop offset="100%" stopColor="#c1121f" />
                    </linearGradient>
                    <linearGradient id="svlBlue" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#3fc4e0" />
                      <stop offset="100%" stopColor="#146a86" />
                    </linearGradient>
                    <linearGradient id="svlGold" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#ffd166" />
                      <stop offset="100%" stopColor="#f7931e" />
                    </linearGradient>
                  </defs>
                  <polygon points="20,1 39,20 20,20 1,20" fill="url(#svlRed)" />
                  <polygon points="39,20 20,20 20,39 39,20" fill="url(#svlGold)" />
                  <polygon points="20,20 1,20 20,39 20,20" fill="url(#svlBlue)" />
                  <polygon points="20,1 20,20 1,20 20,1" fill="#8a0f1a" />
                </svg>
                <span className="signin-brand-logo-text">
                  <span className="signin-brand-logo-svl">SVL</span>
                  <span className="signin-brand-logo-sub">
                    Packaging<br />Printing
                  </span>
                </span>
              </div>
            )}
          </div>

          <div className="signin-brand-content">
            <h1>Run your entire business from one clean dashboard.</h1>
            <p>
              Leads, quotations, production, delivery and payments — all in a
              single ERP built for how your team actually works.
            </p>
            <div className="signin-feature-list">
              <div className="signin-feature">
                <span className="signin-feature-icon">
                  <i className="ti ti-shield-check" />
                </span>
                Role-based access for every team
              </div>
              <div className="signin-feature">
                <span className="signin-feature-icon">
                  <i className="ti ti-chart-donut-2" />
                </span>
                Real-time business insights
              </div>
            </div>
          </div>
        </div>

        {/* Form panel */}
        <div className="signin-panel">
          <div className="signin-card">
            <span className="signin-card-eyebrow">
              <i className="ti ti-lock-check" /> Secure sign in
            </span>
            <h2 className="signin-title">Welcome back</h2>
            <p className="signin-subtitle">
              Sign in to continue to your dashboard.
            </p>

            <div className="signin-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={loginMode === "staff"}
                className={`signin-tab${loginMode === "staff" ? " active" : ""}`}
                onClick={() => handleModeSwitch("staff")}
              >
                <i className="ti ti-users" /> Staff Login
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={loginMode === "vendor"}
                className={`signin-tab${loginMode === "vendor" ? " active" : ""}`}
                onClick={() => handleModeSwitch("vendor")}
              >
                <i className="ti ti-building-warehouse" /> Vendor Login
              </button>
            </div>

            <form onSubmit={onSubmit}>
              {error && (
                <div className="signin-alert">
                  <i className="ti ti-alert-circle" />
                  {error}
                </div>
              )}

              <div className="signin-field">
                <label>{loginMode === "vendor" ? "Vendor Username or Email" : "Username or Email"}</label>
                <div className="signin-input-wrap">
                  <i className="ti ti-user" />
                  <input
                    type="text"
                    placeholder={loginMode === "vendor" ? "Enter vendor username or email" : "Enter username or email"}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    autoComplete="username"
                    required
                  />
                </div>
              </div>

              <div className="signin-field">
                <label>Password</label>
                <div className="signin-input-wrap">
                  <i className="ti ti-lock" />
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    className="signin-toggle"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.88 21.88 0 0 1 5.06-6.94" />
                        <path d="M1 1l22 22" />
                        <path d="M9.53 9.53A3.5 3.5 0 0 0 12 15.5" />
                        <path d="M14.47 14.47A3.5 3.5 0 0 0 12 8.5" />
                        <path d="M21 12s-1.2 2.5-3.5 4.5" />
                      </svg>
                    ) : (
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <div className="signin-row">
                <label className="signin-remember">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>Remember me</span>
                </label>
              </div>

              <button className="signin-submit" type="submit" disabled={loading}>
                {loading ? "Signing in..." : "Sign in"}
              </button>
            </form>

            <p className="signin-footnote">
              Trouble signing in? Contact your administrator.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
