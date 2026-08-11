import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import { getMyPageKeys } from "../api/pageAccessApi";
import {
  getRequiredPageKeysForPath,
  isAdminOnlyPath,
  isAlwaysAllowedPath,
  hasEquivalentPageKey,
} from "../constants/pageAccess";

const PageAccessContext = createContext({
  canAccess: () => false,
  canAccessRoute: () => false,
  canPerformAction: () => false,
  allowedPages: [],
  role: null,
  loading: true,
});

function normalizePageKeys(keys) {
  return Array.isArray(keys)
    ? keys.map((key) => String(key || "").trim().toLowerCase()).filter(Boolean)
    : [];
}

function buildCacheKey(user) {
  if (!user) return null;
  const identity = user?.id ?? user?.email ?? user?.username ?? "unknown";
  return `page-visibility:${String(identity)}`;
}

// Returns the cached key list, or null when there is no usable cache entry.
// null (cache miss) and [] (cached "no pages") are deliberately distinct.
function readCachedPageKeys(cacheKey) {
  if (!cacheKey) return null;
  try {
    const raw = sessionStorage.getItem(cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? normalizePageKeys(parsed) : null;
  } catch {
    return null;
  }
}

export function PageAccessProvider({ children }) {
  const { user, loading: authLoading } = useAuth();
  const role = String(user?.role || "").toUpperCase();
  const canUsePermissionControlledAdminRoutes =
    role === "ADMIN" || role === "SUPER_ADMIN" || role === "MANAGER" || role === "TEAM_LEAD" || role === "EMPLOYEE";
  // Hydrate synchronously on first render: AuthContext restores `user` from the
  // stored token without a network call, so a cached key list is usable right away
  // and the page renders instead of flashing PageLoader while we revalidate.
  const [visiblePageKeys, setVisiblePageKeys] = useState(
    () => readCachedPageKeys(buildCacheKey(user)) ?? []
  );
  const [loading, setLoading] = useState(
    () => readCachedPageKeys(buildCacheKey(user)) === null
  );
  const cacheKey = useMemo(() => buildCacheKey(user), [user]);

  useEffect(() => {
    let active = true;
    const refreshVisibility = () => {
      if (cacheKey) {
        sessionStorage.removeItem(cacheKey);
      }
      setLoading(true);
      getMyPageKeys()
        .then((keys) => {
          if (!active) return;
          const normalized = normalizePageKeys(keys);
          setVisiblePageKeys(normalized);
          if (cacheKey) {
            sessionStorage.setItem(cacheKey, JSON.stringify(normalized));
          }
        })
        .catch(() => {
          if (!active) return;
          setVisiblePageKeys([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    if (authLoading) {
      // Don't re-block a render we've already hydrated from cache — otherwise the
      // spinner returns for the whole session-restore window on every refresh.
      if (readCachedPageKeys(buildCacheKey(user)) === null) setLoading(true);
      return () => {
        active = false;
      };
    }
    if (!user) {
      setVisiblePageKeys([]);
      setLoading(false);
      return () => {
        active = false;
      };
    }
    window.addEventListener("page-access:refresh", refreshVisibility);

    // Stale-while-revalidate: with a cache hit we render immediately and let the
    // fetch below correct us; only a cache miss is allowed to block on the network.
    const cached = readCachedPageKeys(cacheKey);
    if (cached) {
      setVisiblePageKeys(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    getMyPageKeys()
      .then((keys) => {
        if (!active) return;
        const normalized = normalizePageKeys(keys);
        setVisiblePageKeys(normalized);
        if (cacheKey) {
          sessionStorage.setItem(cacheKey, JSON.stringify(normalized));
        }
      })
      .catch(() => {
        if (!active) return;
        // Keep serving the cached list when the refresh fails; only drop to
        // "no access" when we never had one.
        if (!cached) setVisiblePageKeys([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      window.removeEventListener("page-access:refresh", refreshVisibility);
    };
  }, [user, role, authLoading, cacheKey]);

  const canAccess = useMemo(() => {
    return (pageKey) => {
      if (!user) return false;
      return hasEquivalentPageKey(visiblePageKeys, pageKey);
    };
  }, [user, role, visiblePageKeys]);

  const canAccessRoute = useMemo(() => {
    return (path) => {
      if (!user) return false;
      const normalizedPath = String(path || "").trim();
      if (/^\/stock-requests(?:\/[^/]+(?:\/status|\/chat)?)?\/?$/.test(normalizedPath)) {
        return (
          role === "EMPLOYEE" ||
          role === "PRODUCTION" ||
          canAccess("production") ||
          canAccess("accounts") ||
          canAccess("stock-requests")
        );
      }
      if (/^\/stock-requests\/[^/]+\/status\/?$/.test(normalizedPath)) {
        return (
          canAccess("production") ||
          canAccess("accounts") ||
          canAccess("stock-requests")
        );
      }
      if (isAdminOnlyPath(path) && !canUsePermissionControlledAdminRoutes) return false;
      if (isAlwaysAllowedPath(path)) return true;
      const requiredKeys = getRequiredPageKeysForPath(path);
      if (!requiredKeys.length) return true;
      return requiredKeys.some((key) => canAccess(key));
    };
  }, [user, role, canAccess, canUsePermissionControlledAdminRoutes]);

  // Checks a specific action (view/create/edit/delete/export) on a page key.
  // Returns true if:
  //   - The user is SUPER_ADMIN or ADMIN (always full access)
  //   - The user has the specific action key (e.g., "crm-leads:view")
  //   - The user has the bare key as a legacy full-access grant
  const canPerformAction = useMemo(() => {
    return (pageKey, action) => {
      if (!user) return false;
      if (role === "SUPER_ADMIN" || role === "ADMIN") return true;
      const normalized = String(pageKey || "").trim().toLowerCase();
      const act = String(action || "").trim().toLowerCase();
      const keySet = new Set(visiblePageKeys);
      // Check specific action key
      if (keySet.has(`${normalized}:${act}`)) return true;
      // Legacy bare key = full access to all actions
      if (keySet.has(normalized)) return true;
      return false;
    };
  }, [user, role, visiblePageKeys]);

  const allowedPages = useMemo(() => {
    if (!user) return [];
    return visiblePageKeys;
  }, [user, role, visiblePageKeys]);

  return (
    <PageAccessContext.Provider value={{ canAccess, canAccessRoute, canPerformAction, allowedPages, role, loading }}>
      {children}
    </PageAccessContext.Provider>
  );
}

export function usePageAccess() {
  return useContext(PageAccessContext);
}
