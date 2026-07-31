import { NavLink, Outlet, useNavigate, useLocation } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { getCustomerLead } from "../api/customerApi";
import { getCustomerChatNotifications } from "../api/customerChatApi";
import BottomNav from "../components/layout/BottomNav";

export default function CustomerLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout, user } = useAuth();
  
  // Debug: Log customer auth info
  useEffect(() => {
    console.log('[CustomerLayout] User auth info:', {
      id: user?.id,
      email: user?.email,
      role: user?.role,
      isCustomer: user?.role?.toUpperCase() === 'CUSTOMER',
    });
  }, [user]);
  const [leadName, setLeadName] = useState("");
  const [notice, setNotice] = useState("");
  const [notifyCount, setNotifyCount] = useState(0);
  const [notifyItems, setNotifyItems] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0 });
  const lastSeenRef = useRef(new Date().toISOString());

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  useEffect(() => {
    let active = true;
    const loadLead = async () => {
      try {
        const lead = await getCustomerLead();
        if (!active) return;
        const name =
          lead?.name ||
          lead?.enquiryName ||
          lead?.leadName ||
          lead?.projectName ||
          "";
        setLeadName(name);
      } catch (error) {
        if (!active) return;
        // 401 means token is invalid - should logout and redirect
        if (error?.response?.status === 401) {
          console.error("[CustomerLayout] Customer auth failed (401), logging out and redirecting to login");
          logout();
          navigate("/login", { replace: true });
        } else {
          console.debug("Failed to load lead:", error?.message);
          setLeadName("");
        }
      }
    };
    loadLead();
    return () => {
      active = false;
    };
  }, [logout, navigate]);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const rows = await getCustomerChatNotifications(lastSeenRef.current);
        if (!active) return;
        if (rows.length > 0) {
          const latest = rows[0];
          setNotice(latest?.message ? `New message: ${latest.message.slice(0, 80)}` : "New message received");
          setTimeout(() => setNotice(""), 3000);
          setNotifyCount((prev) => prev + rows.length);
          setNotifyItems((prev) => {
            const seen = new Set(prev.map((item) => item.messageId));
            const next = [...prev];
            rows.forEach((row) => {
              if (!seen.has(row.messageId)) {
                next.unshift(row);
              }
            });
            return next.slice(0, 20);
          });
          const maxCreated = rows
            .map((row) => row?.createdAt)
            .filter(Boolean)
            .map((value) => new Date(value))
            .reduce((acc, date) => (date > acc ? date : acc), new Date(lastSeenRef.current));
          lastSeenRef.current = maxCreated.toISOString();
        }
      } catch (error) {
        // 401 means customer's session is invalid
        if (error?.response?.status === 401) {
          console.warn("[CustomerLayout] Polling detected 401 - customer session invalid");
          // Don't logout here, let the initial loadLead handle it
          // This is just a background poll, not critical
        } else if (error?.response?.status === 403) {
          console.debug("Chat notifications forbidden (403) - may be normal for some states");
        } else if (error?.message !== 'canceled') {
          // Silently ignore network errors and abort errors
          console.debug("Chat notification poll error:", error?.message);
        }
      }
    };
    poll();
    const interval = setInterval(poll, 10000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    const handleOutside = () => {
      setShowDropdown(false);
      setShowProfileDropdown(false);
    };
    if (showDropdown || showProfileDropdown) {
      window.addEventListener("click", handleOutside);
    }
    return () => window.removeEventListener("click", handleOutside);
  }, [showDropdown, showProfileDropdown]);

  return (
    <div className="main-wrapper customer-layout">
      <div className="header customer-topbar shadow-sm">
        <div className="main-header customer-topbar__inner d-flex align-items-center justify-content-between">
          <div className="customer-topbar__brand d-flex align-items-center gap-3">
            <div className="d-flex align-items-center">
              <a
                id="mobile_btn"
                className="mobile_btn me-2 d-md-none"
                href="#sidebar"
                onClick={(event) => {
                  event.preventDefault();
                  document.body.classList.toggle('slide-nav');
                }}
                style={{
                  color: '#495057',
                  fontSize: '1.2rem',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '5px'
                }}
              >
                <i className="ti ti-menu-2"></i>
              </a>
              <a href="/portal/invoice" className="logo customer-topbar__logo">
                <img src="/assets/img/logo.svg" alt="Logo" style={{ height: "35px" }} />
              </a>
            </div>
            <div className="d-none d-md-block text-muted px-2 py-1 bg-light rounded" style={{ fontSize: "0.85rem", fontWeight: "500" }}>
              <i className="ti ti-building me-1"></i> {leadName || "Client Portal"}
            </div>
          </div>
          <div className="header-user d-flex align-items-center gap-3">
            {/* Notification Bell */}
            <div className="position-relative">
              <button
                className="btn btn-icon btn-light rounded-circle border position-relative"
                type="button"
                style={{ width: "40px", height: "40px" }}
                onClick={(event) => {
                  event.stopPropagation();
                  const rect = event.currentTarget.getBoundingClientRect();
                  setDropdownPos({ top: rect.bottom + 8, left: rect.right - 280 });
                  setNotifyCount(0);
                  setShowDropdown((prev) => !prev);
                  setShowProfileDropdown(false);
                }}
              >
                <i className="ti ti-bell fs-5" />
                {notifyCount > 0 && (
                  <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger" style={{ fontSize: "0.65rem", padding: "4px 6px" }}>
                    {notifyCount}
                  </span>
                )}
              </button>
            </div>

            {/* Profile Dropdown Toggle */}
            <div className="position-relative">
              <div
                className="customer-profile-pill"
                data-access-lock-menu
                onClick={(e) => {
                  e.stopPropagation();
                  setShowProfileDropdown((prev) => !prev);
                  setShowDropdown(false);
                }}
              >
                <div 
                  className="bg-primary text-white rounded-circle d-flex align-items-center justify-content-center fw-bold" 
                  style={{ width: "34px", height: "34px", fontSize: "0.9rem" }}
                >
                  {(leadName || user?.firstName || user?.username || "C").charAt(0).toUpperCase()}
                </div>
                <div className="d-none d-sm-block text-start" style={{ lineHeight: 1.1 }}>
                  <div className="profile-name">{user?.firstName || "Customer"}</div>
                  <span className="profile-role">Client Account</span>
                </div>
                <i className="ti ti-chevron-down text-white-50 small ms-1" />
              </div>

              {/* Profile Dropdown Menu */}
              {showProfileDropdown && (
                <div 
                  className="customer-profile-dropdown" 
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="p-2 border-bottom mb-2">
                    <div className="fw-bold text-dark text-truncate" style={{ fontSize: "0.85rem" }}>
                      {leadName || "Customer Account"}
                    </div>
                    <div className="text-muted text-truncate" style={{ fontSize: "0.75rem" }}>
                      {user?.email || ""}
                    </div>
                  </div>
                  <a href="/portal/profile" className="dropdown-item d-flex align-items-center gap-2 p-2 rounded text-dark text-decoration-none hover-bg-light" style={{ fontSize: "0.85rem" }} onClick={() => setShowProfileDropdown(false)}>
                    <i className="ti ti-user" /> Company Profile
                  </a>
                  <a href="/portal/settings" className="dropdown-item d-flex align-items-center gap-2 p-2 rounded text-dark text-decoration-none hover-bg-light" style={{ fontSize: "0.85rem" }} onClick={() => setShowProfileDropdown(false)}>
                    <i className="ti ti-settings" /> Settings
                  </a>
                  <div className="border-top my-1"></div>
                  <button
                    type="button"
                    className="dropdown-item d-flex align-items-center gap-2 p-2 rounded text-danger w-100 border-0 bg-transparent text-start"
                    style={{ fontSize: "0.85rem" }}
                    onClick={handleLogout}
                    data-access-lock-allow
                  >
                    <i className="ti ti-logout" /> Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {notice ? <div className="chat-notice">{notice}</div> : null}
      {showDropdown ? (
        <div
          className="chat-notify-dropdown"
          style={{ top: dropdownPos.top, left: dropdownPos.left }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="chat-notify-dropdown__header">
            <span>Notifications</span>
            <button type="button" onClick={() => setShowDropdown(false)}>
              <i className="ti ti-x" />
            </button>
          </div>
          <div className="chat-notify-dropdown__list">
            {notifyItems.length === 0 ? (
              <div className="chat-notify-dropdown__empty">No notifications</div>
            ) : (
              notifyItems.map((item) => (
                <button
                  key={item.messageId || `${item.leadId}-${item.createdAt}`}
                  className="chat-notify-dropdown__item"
                  onClick={() => {
                    setShowDropdown(false);
                    window.location.href = "/portal/chat";
                  }}
                >
                  <div className="chat-notify-dropdown__title">
                    Support Message
                  </div>
                  <div className="chat-notify-dropdown__message">
                    {item.message || "New message"}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}
      <div className="sidebar customer-sidebar" id="sidebar">
        <div className="sidebar-logo customer-sidebar__logo">
          <a href="/portal/invoice" className="logo logo-normal">
            <img alt="Logo" src="/assets/img/logo-white.svg" />
          </a>
        </div>
        <div className="sidebar-inner slimscroll">
          <div id="sidebar-menu" className="sidebar-menu">
            <ul style={{ paddingTop: "20px" }}>
              <li className="menu-title">
                <span>CUSTOMER</span>
              </li>
              <li>
                <NavLink to="/portal/dashboard" className={({ isActive }) => isActive ? "active" : ""}>
                  <i className="ti ti-layout-dashboard" />
                  <span>Dashboard</span>
                </NavLink>
              </li>
              <li>
                <NavLink to="/portal/quotations" className={({ isActive }) => isActive ? "active" : ""}>
                  <i className="ti ti-file-text" />
                  <span>Quotations</span>
                </NavLink>
              </li>
              <li>
                <NavLink to="/portal/orders" className={({ isActive }) => isActive ? "active" : ""}>
                  <i className="ti ti-box" />
                  <span>Orders</span>
                </NavLink>
              </li>
              <li>
                <NavLink to="/portal/artwork-approval" className={({ isActive }) => isActive ? "active" : ""}>
                  <i className="ti ti-brush" />
                  <span>Artwork & Design</span>
                </NavLink>
              </li>

              <li>
                <NavLink to="/portal/invoice" className={({ isActive }) => isActive ? "active" : ""}>
                  <i className="ti ti-file-invoice" />
                  <span>Invoice</span>
                </NavLink>
              </li>
              <li>
                <NavLink to="/portal/payment" className={({ isActive }) => isActive ? "active" : ""}>
                  <i className="ti ti-credit-card" />
                  <span>Make Payment</span>
                </NavLink>
              </li>
              <li>
                <NavLink to="/portal/payment-history" className={({ isActive }) => isActive ? "active" : ""}>
                  <i className="ti ti-history" />
                  <span>Payment History</span>
                </NavLink>
              </li>
              <li>
                <NavLink to="/portal/documents" className={({ isActive }) => isActive ? "active" : ""}>
                  <i className="ti ti-folders" />
                  <span>Documents</span>
                </NavLink>
              </li>
              <li>
                <NavLink to="/portal/chat" className={({ isActive }) => isActive ? "active" : ""}>
                  <i className="ti ti-message" />
                  <span>Chat</span>
                </NavLink>
              </li>
              <li>
                <NavLink to="/portal/support" className={({ isActive }) => isActive ? "active" : ""}>
                  <i className="ti ti-headphones" />
                  <span>Support Center</span>
                </NavLink>
              </li>
              <li>
                <NavLink to="/portal/profile" className={({ isActive }) => isActive ? "active" : ""}>
                  <i className="ti ti-building" />
                  <span>Company Profile</span>
                </NavLink>
              </li>
              <li>
                <NavLink to="/portal/settings" className={({ isActive }) => isActive ? "active" : ""}>
                  <i className="ti ti-settings" />
                  <span>Settings</span>
                </NavLink>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="page-wrapper customer-page-wrapper">
        <div className="content" key={location.pathname}>
          <Outlet />
        </div>
      </div>

      <BottomNav />
      
      <style>{`
        @media (max-width: 991.98px) {
          .customer-page-wrapper {
            margin-left: 0 !important;
            width: 100% !important;
          }
          .customer-sidebar {
            margin-left: -260px;
            transition: all 0.2s ease;
          }
          body.slide-nav .customer-sidebar {
            margin-left: 0;
            z-index: 1040;
          }
          .customer-topbar__brand {
            width: auto !important;
          }
        }
        
        .table-responsive {
          -webkit-overflow-scrolling: touch;
        }
        
        /* Prevent Actions buttons from getting cut off */
        .table td, .table th {
          white-space: normal !important;
          min-width: 100px;
        }
        .table td.text-end {
          white-space: nowrap !important;
        }
      `}</style>
    </div>
  );
}
