import { Suspense, lazy, useEffect, useRef } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import AdminLayout from "./layouts/AdminLayout";
import VendorLayout from "./layouts/VendorLayout";
import { adminPhpRoutes } from "./adminPhpRoutes";
import ProtectedRoute from "./routes/ProtectedRoute";
import VendorProtectedRoute from "./routes/VendorProtectedRoute";
import LoginPage from "./pages/common/LoginPage";
import VendorLoginPage from "./pages/common/VendorLoginPage";
import CustomerActivationPage from "./pages/common/CustomerActivationPage";
import UnauthorizedPage from "./pages/common/UnauthorizedPage";
import PublicEmployeeFormPage from "./pages/public/PublicEmployeeFormPage";
import PublicPaymentLinkPage from "./pages/public/PublicPaymentLinkPage";
import AccessLockGate from "./components/system/AccessLockGate";
import RouteProgress, {
  beginRouteProgress,
  endRouteProgress,
} from "./components/system/RouteProgress";
import BootstrapInitializer from "./components/system/BootstrapInitializer";
import { useAuth } from "./context/AuthContext";
import { usePageAccess } from "./context/PageAccessContext";
import { getDefaultLandingPath } from "./constants/pageAccess";
import CustomerLayout from "./layouts/CustomerLayout";
import CustomerInvoicePage from "./pages/customer/CustomerInvoicePage";
import CustomerPaymentPage from "./pages/customer/CustomerPaymentPage";
import CustomerPaymentHistoryPage from "./pages/customer/CustomerPaymentHistoryPage";
import CustomerChatPage from "./pages/customer/CustomerChatPage";
import CustomerStatusPage from "./pages/customer/CustomerStatusPage";
import CustomerDashboardPage from "./pages/customer/CustomerDashboardPage";
import CustomerQuotationsPage from "./pages/customer/CustomerQuotationsPage";
import CustomerOrdersPage from "./pages/customer/CustomerOrdersPage";
import CustomerDesignApprovalPage from "./pages/customer/CustomerDesignApprovalPage";
import CustomerProductionTrackingPage from "./pages/customer/CustomerProductionTrackingPage";
import CustomerDocumentsPage from "./pages/customer/CustomerDocumentsPage";
import CustomerSupportPage from "./pages/customer/CustomerSupportPage";
import CustomerProfilePage from "./pages/customer/CustomerProfilePage";
import CustomerSettingsPage from "./pages/customer/CustomerSettingsPage";

const adminPageModules = import.meta.glob("./pages/admin/*Page.jsx");

const AdminDashboardPage = lazy(
  () => import("./pages/admin/AdminDashboardPage"),
);
const AttendanceAdminPage = lazy(
  () => import("./pages/admin/AttendanceAdminPage"),
);
const AttendanceEmployeePage = lazy(
  () => import("./pages/admin/AttendanceEmployeePage"),
);
const DesignWorkPage = lazy(
  () => import("./pages/admin/DesignWorkPage"),
);
const VendorOrdersDashboardPage = lazy(
  () => import("./pages/vendor/VendorOrdersDashboardPage"),
);
const VendorOrderDetailPage = lazy(
  () => import("./pages/vendor/VendorOrderDetailPage"),
);
const AdminSalesOrderDashboard = lazy(
  () => import("./pages/admin/AdminSalesOrderDashboard"),
);

const explicitLazyComponents = {
  AdminDashboardPage,
  AttendanceAdminPage,
  AttendanceEmployeePage,
  DesignWorkPage,
  VendorOrdersDashboardPage,
  VendorOrderDetailPage,
  AdminSalesOrderDashboard,
};

const lazyComponentCache = { ...explicitLazyComponents };

const publicRoutePaths = new Set([
  "login.php",
  "login-2.php",
  "login-3.php",
  "register.php",
  "register-2.php",
  "register-3.php",
  "forgot-password.php",
  "forgot-password-2.php",
  "forgot-password-3.php",
  "reset-password.php",
  "reset-password-2.php",
  "reset-password-3.php",
  "error-404.php",
  "error-500.php",
]);

const adminOnlyPaths = new Set([
  "useradmin",
  "useradmin/create",
  "user-edit/:id",
  "page-access",
  "group-access",
  "usergroups",
  "usergroups/edit/:id",
  "department-permissions",
  "designation-permissions",
  "registration",
  "security",
  "security-settings",
  "session-settings",
  "user-settings",
  "flow",
]);

// Route-level waits render nothing rather than a centered spinner: the layout stays
// on screen and RouteProgress's top bar signals the load, so content appears in place
// instead of the page flashing a spinner on every refresh.
function RouteFallback() {
  useEffect(() => {
    beginRouteProgress();
    return () => endRouteProgress();
  }, []);
  return null;
}

function RoleRedirect() {
  const { isAuthenticated, user, loading, logout } = useAuth();
  const { allowedPages, loading: pageAccessLoading } = usePageAccess();
  const loggedOutRef = useRef(false);
  const ready = !loading && isAuthenticated && !pageAccessLoading;
  const role = String(user?.role || "").toUpperCase();
  const landingPath = ready ? getDefaultLandingPath(role, allowedPages) : null;

  // A resolved-but-authenticated session that can't land anywhere means the
  // stored token/session is stale or broken (or page access failed to load) —
  // treat it as an invalid session and bounce to /login instead of stranding
  // the user on a dead-end Unauthorized page.
  useEffect(() => {
    if (landingPath === "/unauthorized" && !loggedOutRef.current) {
      loggedOutRef.current = true;
      logout();
    }
  }, [landingPath, logout]);

  if (loading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (pageAccessLoading) return null;
  if (landingPath === "/unauthorized") return null;
  return <Navigate to={landingPath} replace />;
}

function resolveLazyComponent(componentName) {
  if (lazyComponentCache[componentName]) {
    return lazyComponentCache[componentName];
  }
  const moduleImporter = adminPageModules[`./pages/admin/${componentName}.jsx`];
  if (!moduleImporter) return null;
  const LazyComponent = lazy(moduleImporter);
  lazyComponentCache[componentName] = LazyComponent;
  return LazyComponent;
}

function getRouteElement(routePath, componentName) {
  const LazyComponent = resolveLazyComponent(componentName);

  if (!LazyComponent) {
    return (
      <div className="card">
        <div className="card-body">
          <h4 className="mb-2">Route Component Missing</h4>
          <p className="mb-0">No component found for: {componentName}</p>
        </div>
      </div>
    );
  }

  return (
    <Suspense fallback={<RouteFallback />}>
      {publicRoutePaths.has(routePath) ? (
        <LazyComponent />
      ) : (
        <ProtectedRoute role={adminOnlyPaths.has(routePath) ? "admin" : null}>
          <PageVisibleRoute routePath={routePath}>
            <LazyComponent />
          </PageVisibleRoute>
        </ProtectedRoute>
      )}
    </Suspense>
  );
}

function PageVisibleRoute({ children, routePath }) {
  const { canAccessRoute, loading } = usePageAccess();
  const location = useLocation();
  if (loading) return null;
  const pathToCheck = location?.pathname || routePath;
  return canAccessRoute(pathToCheck) ? children : <Navigate to="/unauthorized" replace />;
}

export default function App() {
  return (
    <AccessLockGate>
      <BootstrapInitializer />
      <RouteProgress />
      <Routes>
        <Route path="/employee-form/:token" element={<PublicEmployeeFormPage />} />
        <Route path="/pay/:token" element={<PublicPaymentLinkPage />} />
        <Route path="/activate" element={<CustomerActivationPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/vendor-login" element={<VendorLoginPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route
          path="/vendor"
          element={(
            <VendorProtectedRoute>
              <VendorLayout />
            </VendorProtectedRoute>
          )}
        >
          <Route
            index
            element={(
              <Suspense fallback={<RouteFallback />}>
                <VendorOrdersDashboardPage />
              </Suspense>
            )}
          />
          <Route
            path="new-orders"
            element={(
              <Suspense fallback={<RouteFallback />}>
                <VendorOrdersDashboardPage />
              </Suspense>
            )}
          />
          <Route
            path="pending-orders"
            element={(
              <Suspense fallback={<RouteFallback />}>
                <VendorOrdersDashboardPage />
              </Suspense>
            )}
          />
          <Route
            path="delivered-orders"
            element={(
              <Suspense fallback={<RouteFallback />}>
                <VendorOrdersDashboardPage />
              </Suspense>
            )}
          />
          <Route
            path="payment-pending"
            element={(
              <Suspense fallback={<RouteFallback />}>
                <VendorOrdersDashboardPage />
              </Suspense>
            )}
          />
          <Route
            path="order/:id"
            element={(
              <Suspense fallback={<RouteFallback />}>
                <VendorOrderDetailPage />
              </Suspense>
            )}
          />
        </Route>
        <Route
          path="/portal"
          element={<CustomerLayout />}
        >
          <Route index element={<CustomerDashboardPage />} />
          <Route path="dashboard" element={<CustomerDashboardPage />} />
          <Route path="quotations" element={<CustomerQuotationsPage />} />
          <Route path="orders" element={<CustomerOrdersPage />} />
          <Route path="artwork-approval" element={<CustomerDesignApprovalPage />} />

          <Route path="invoice" element={<CustomerInvoicePage />} />
          <Route path="payment" element={<CustomerPaymentPage />} />
          <Route path="payment-history" element={<CustomerPaymentHistoryPage />} />
          <Route path="chat" element={<CustomerChatPage />} />
          <Route path="status" element={<CustomerStatusPage />} />
          <Route path="documents" element={<CustomerDocumentsPage />} />
          <Route path="support" element={<CustomerSupportPage />} />
          <Route path="profile" element={<CustomerProfilePage />} />
          <Route path="settings" element={<CustomerSettingsPage />} />
        </Route>
        <Route path="/" element={<AdminLayout />}>
          <Route index element={<RoleRedirect />} />
          {adminPhpRoutes.map((route) => (
            <Route
              key={route.path}
              path={route.path}
              element={getRouteElement(route.path, route.component)}
            />
          ))}
          <Route
            path="*"
            element={<RoleRedirect />}
          />
        </Route>
      </Routes>
    </AccessLockGate>
  );
}
