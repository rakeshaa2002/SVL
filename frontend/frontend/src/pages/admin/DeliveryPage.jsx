import { useEffect, useState, useMemo } from "react";
import { useAuth } from "../../context/AuthContext";
import { getDeliveryRequests, markDelivered, updateDeliveryStatus } from "../../api/dealsApi";
import { extractApiErrorMessage } from "../../utils/errorMessage";
import { useToast } from "../../components/system/ToastProvider";
import useConfirmDialog from "../../components/system/useConfirmDialog";
import EmployeeAvatar from "../../components/common/EmployeeAvatar";

const DELIVERY_STAGES = [
  { value: "Pending", label: "Pending", color: "secondary", icon: "ti-hourglass-low" },
  { value: "Dispatched", label: "Dispatched", color: "info", icon: "ti-truck-delivery" },
  { value: "Out for Delivery", label: "Out for Delivery", color: "warning", icon: "ti-map-pin-search" },
  { value: "Delivered", label: "Delivered", color: "success", icon: "ti-circle-check-filled" },
];

function formatDate(value) {
  if (!value) return "-";
  try {
    return new Date(value).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return String(value);
  }
}

function currentDeliveryStage(deal) {
  if (deal.status === "Delivered" || deal.deliveryStatus === "Delivered") return "Delivered";
  return deal.deliveryStatus || "Pending";
}

function stageMetaFor(stage) {
  return DELIVERY_STAGES.find((s) => s.value === stage) || DELIVERY_STAGES[0];
}

export default function DeliveryPage() {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();
  const { showConfirm, confirmDialog } = useConfirmDialog();
  const role = String(user?.role || "").toUpperCase();

  const [deals, setDeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState("");
  const [stageFilter, setStageFilter] = useState("All");
  const [markingId, setMarkingId] = useState(null);
  const [progressingId, setProgressingId] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await getDeliveryRequests();
      setDeals(Array.isArray(data) ? data : []);
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to load delivery requests"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user !== undefined) load();
  }, [user]);

  const handleMarkDelivered = async (dealId, force = false) => {
    try {
      setMarkingId(dealId);
      await markDelivered(dealId, force);
      setDeals(prev => prev.map(d => d.id === dealId ? { ...d, status: "Delivered", deliveryStatus: "Delivered" } : d));
      showSuccess("Order marked as Delivered!");
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to mark as delivered"));
    } finally {
      setMarkingId(null);
    }
  };

  const onClickMarkDelivered = (deal) => {
    const remaining = parseFloat(deal.remainingAmount || 0);
    if (remaining > 0) {
      showConfirm({
        title: "Pending Amount Warning",
        message: `There is a pending amount of ${remaining}. Are you sure you want to deliver this item?`,
        confirmLabel: "Deliver anyway",
        cancelLabel: "Cancel",
        onConfirm: () => handleMarkDelivered(deal.id, true),
      });
    } else {
      handleMarkDelivered(deal.id, false);
    }
  };

  const handleProgressStage = async (dealId, stage) => {
    try {
      setProgressingId(dealId);
      const updated = await updateDeliveryStatus(dealId, stage);
      setDeals(prev => prev.map(d => d.id === dealId
        ? { ...d, deliveryStatus: updated?.deliveryStatus || stage, status: updated?.status || d.status }
        : d));
      showSuccess(`Delivery status updated to "${stage}"`);
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to update delivery status"));
    } finally {
      setProgressingId(null);
    }
  };

  const stageCounts = useMemo(() => {
    const counts = { All: deals.length };
    DELIVERY_STAGES.forEach((s) => { counts[s.value] = 0; });
    deals.forEach((d) => {
      const stage = currentDeliveryStage(d);
      counts[stage] = (counts[stage] || 0) + 1;
    });
    return counts;
  }, [deals]);

  const filteredDeals = useMemo(() => {
    const search = searchText.trim().toLowerCase();
    return deals.filter((d) => {
      if (stageFilter !== "All" && currentDeliveryStage(d) !== stageFilter) return false;
      if (!search) return true;
      return (
        String(d.name || "").toLowerCase().includes(search) ||
        String(d.projectName || "").toLowerCase().includes(search) ||
        String(d.requirementType || "").toLowerCase().includes(search) ||
        String(d.status || "").toLowerCase().includes(search) ||
        String(d.deliveryAssignedToName || "").toLowerCase().includes(search)
      );
    });
  }, [deals, searchText, stageFilter]);

  const isAdminLike = role === "SUPER_ADMIN" || role === "ADMIN" || role === "MANAGER";

  return (
    <div className="container-fluid content">
      {/* Header */}
      <div className="card border-0 shadow-sm p-4 mb-4 bg-white" style={{ borderRadius: 16 }}>
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-3">
          <div className="d-flex align-items-center gap-3">
            <span
              className="d-flex align-items-center justify-content-center rounded-circle"
              style={{ width: 48, height: 48, background: "linear-gradient(135deg, #4f46e5, #6366f1)" }}
            >
              <i className="ti ti-truck-delivery text-white" style={{ fontSize: "1.4rem" }}></i>
            </span>
            <div>
              <h2 className="leads-header-title mb-1" style={{ fontSize: "1.4rem", fontWeight: "700", color: "#0f172a" }}>
                Delivery
              </h2>
              <div className="text-muted" style={{ fontSize: "0.85rem" }}>
                Track and manage every order from dispatch to doorstep.
              </div>
            </div>
          </div>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0" style={{ fontSize: "0.85rem" }}>
              <li className="breadcrumb-item">
                <a href="/admin-dashboard" className="text-decoration-none text-muted">
                  <i className="ti ti-smart-home" />
                </a>
              </li>
              <li className="breadcrumb-item text-muted">CRM</li>
              <li className="breadcrumb-item active text-primary" aria-current="page">Delivery</li>
            </ol>
          </nav>
        </div>
      </div>

      {/* Stage summary tiles */}
      <div className="row g-3 mb-4">
        {[{ value: "All", label: "All Deliveries", color: "primary", icon: "ti-package" }, ...DELIVERY_STAGES].map((tile) => {
          const active = stageFilter === tile.value;
          return (
            <div className="col-6 col-md-4 col-lg" key={tile.value}>
              <button
                type="button"
                onClick={() => setStageFilter(tile.value)}
                className="w-100 text-start border-0 bg-white"
                style={{
                  borderRadius: 14,
                  padding: "16px 18px",
                  boxShadow: active ? `0 0 0 2px var(--bs-${tile.color}, #4f46e5)` : "0 1px 3px rgba(15, 23, 42, 0.08)",
                  transition: "box-shadow 0.15s ease, transform 0.15s ease",
                  transform: active ? "translateY(-2px)" : "none",
                  cursor: "pointer",
                }}
              >
                <div className="d-flex align-items-center gap-3">
                  <span
                    className={`d-flex align-items-center justify-content-center rounded-circle bg-${tile.color}-transparent`}
                    style={{ width: 42, height: 42, flexShrink: 0 }}
                  >
                    <i className={`ti ${tile.icon} text-${tile.color}`} style={{ fontSize: "1.15rem" }}></i>
                  </span>
                  <div>
                    <div className="fw-bold" style={{ fontSize: "1.25rem", color: "#0f172a", lineHeight: 1.1 }}>
                      {stageCounts[tile.value] || 0}
                    </div>
                    <div className="text-muted" style={{ fontSize: "0.78rem", fontWeight: 600 }}>{tile.label}</div>
                  </div>
                </div>
              </button>
            </div>
          );
        })}
      </div>

      {/* Table */}
      <div className="card table-list-card border-0 shadow-sm" style={{ borderRadius: 16 }}>
        <div className="card-body">
          <div className="leads-controls-bar d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
            <div className="d-flex align-items-center gap-2 p-1 border" style={{ borderRadius: 12, backgroundColor: "#f8fafc", width: "100%", maxWidth: 350 }}>
              <i className="ti ti-search text-muted ms-2" style={{ fontSize: "1.1rem" }} />
              <input
                type="text"
                className="form-control border-0 bg-transparent shadow-none"
                placeholder="Search delivery orders..."
                style={{ height: 36, fontSize: "0.9rem" }}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
            </div>
            <div className="d-flex align-items-center gap-2">
              {stageFilter !== "All" && (
                <span
                  className={`badge bg-${stageMetaFor(stageFilter).color}-transparent d-inline-flex align-items-center gap-1`}
                  style={{ fontSize: "0.78rem", padding: "8px 12px", borderRadius: 20 }}
                >
                  Filtered: {stageFilter}
                  <i
                    className="ti ti-x ms-1"
                    style={{ cursor: "pointer" }}
                    onClick={() => setStageFilter("All")}
                  ></i>
                </span>
              )}
              <button
                type="button"
                className="btn btn-outline-secondary d-flex align-items-center gap-2"
                style={{ height: 42, padding: "0 18px", borderRadius: 10, fontWeight: "500", fontSize: "0.9rem" }}
                onClick={load}
              >
                <i className="ti ti-refresh" />
                Refresh
              </button>
            </div>
          </div>

          {loading ? (
            <div className="text-center py-5">
              <div className="spinner-border text-primary mb-3" role="status" style={{ width: 40, height: 40 }} />
              <div className="text-muted">Loading delivery orders...</div>
            </div>
          ) : filteredDeals.length === 0 ? (
            <div className="text-center py-5 text-muted">
              <i className="ti ti-truck-off display-4 d-block mb-3 text-muted opacity-50"></i>
              {deals.length === 0 ? "No delivery orders found." : "No deliveries match your filters."}
            </div>
          ) : (
            <div className="table-responsive leads-table-wrap border-0" style={{ borderRadius: 12 }}>
              <table className="table table-hover align-middle leads-table mb-0">
                <thead>
                  <tr>
                    <th className="text-muted" style={{ width: 60, fontWeight: "600", fontSize: "0.85rem" }}>#</th>
                    <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Customer</th>
                    <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Project</th>
                    <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Date</th>
                    <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Assigned To</th>
                    <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem", minWidth: 220 }}>Stage</th>
                    <th className="text-muted text-end" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDeals.map((deal, idx) => {
                    const stage = currentDeliveryStage(deal);
                    const isDelivered = stage === "Delivered";
                    const stageMeta = stageMetaFor(stage);
                    const stageIdx = DELIVERY_STAGES.findIndex(s => s.value === stage);
                    const isAssignedToMe = role === "EMPLOYEE" && String(deal.deliveryAssignedToUserId || "") === String(user?.id || "");
                    const canAct = isAdminLike || isAssignedToMe;
                    const nextStages = DELIVERY_STAGES.filter((s, i) => i > stageIdx && s.value !== "Delivered");
                    return (
                      <tr key={deal.id} style={{ transition: "background-color 0.15s ease" }}>
                        <td className="fw-semibold" style={{ color: "#1e293b", fontSize: "0.9rem" }}>{idx + 1}</td>
                        <td className="fw-semibold" style={{ color: "#0f172a", fontSize: "0.9rem" }}>
                          {deal.name || "-"}
                          {deal.mobile && (
                            <div className="text-muted small d-flex align-items-center gap-1">
                              <i className="ti ti-phone" style={{ fontSize: "0.75rem" }}></i>{deal.mobile}
                            </div>
                          )}
                        </td>
                        <td style={{ color: "#475569", fontSize: "0.9rem" }}>
                          {deal.projectName || deal.name || "-"}
                          {deal.requirementType && (
                            <div className="text-muted small">{deal.requirementType}</div>
                          )}
                        </td>
                        <td style={{ color: "#475569", fontSize: "0.9rem" }}>
                          <div className="d-flex align-items-center gap-1">
                            <i className="ti ti-calendar-event text-muted" style={{ fontSize: "0.8rem" }}></i>
                            {formatDate(deal.convertedAt)}
                          </div>
                        </td>
                        <td style={{ fontSize: "0.9rem" }}>
                          {deal.deliveryAssignedToName ? (
                            <div className="d-flex align-items-center gap-2">
                              <EmployeeAvatar
                                className="avatar avatar-sm"
                                name={deal.deliveryAssignedToName}
                              />
                              <span style={{ color: "#334155", fontWeight: 500 }}>{deal.deliveryAssignedToName}</span>
                            </div>
                          ) : (
                            <span className="text-muted d-inline-flex align-items-center gap-1" style={{ fontSize: "0.85rem" }}>
                              <i className="ti ti-user-question"></i>Unassigned
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="d-flex flex-column gap-2">
                            <span
                              className={`badge bg-${stageMeta.color}-transparent d-inline-flex align-items-center gap-1`}
                              style={{ fontSize: "0.78rem", padding: "6px 12px", borderRadius: 8, width: "fit-content" }}
                            >
                              <i className={`ti ${stageMeta.icon}`}></i>
                              {stageMeta.label}
                            </span>
                            <div className="d-flex align-items-center gap-1">
                              {DELIVERY_STAGES.map((s, i) => (
                                <span
                                  key={s.value}
                                  title={s.label}
                                  style={{
                                    height: 5,
                                    flex: 1,
                                    borderRadius: 3,
                                    backgroundColor: i <= stageIdx ? `var(--bs-${stageMeta.color}, #6366f1)` : "#e2e8f0",
                                    opacity: i <= stageIdx ? 1 : 0.6,
                                  }}
                                />
                              ))}
                            </div>
                          </div>
                        </td>
                        <td className="text-end">
                          {isDelivered ? (
                            <span className="text-success fw-semibold small d-inline-flex align-items-center gap-1">
                              <i className="ti ti-circle-check-filled"></i>Completed
                            </span>
                          ) : canAct ? (
                            <div className="d-flex justify-content-end flex-wrap gap-1">
                              {nextStages.map(s => (
                                <button
                                  key={s.value}
                                  className={`btn btn-sm btn-outline-${s.color} d-inline-flex align-items-center gap-1`}
                                  style={{ borderRadius: 8, fontWeight: "600" }}
                                  onClick={() => handleProgressStage(deal.id, s.value)}
                                  disabled={progressingId === deal.id}
                                >
                                  {progressingId === deal.id
                                    ? <span className="spinner-border spinner-border-sm" />
                                    : <i className={`ti ${s.icon}`}></i>}
                                  {s.label}
                                </button>
                              ))}
                              {isAdminLike && (
                                <button
                                  className="btn btn-sm btn-success d-inline-flex align-items-center gap-1"
                                  style={{ borderRadius: 8, fontWeight: "600" }}
                                  onClick={() => onClickMarkDelivered(deal)}
                                  disabled={markingId === deal.id}
                                >
                                  {markingId === deal.id
                                    ? <span className="spinner-border spinner-border-sm" />
                                    : <i className="ti ti-circle-check"></i>}
                                  Mark Delivered
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted small">Awaiting action</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      {confirmDialog}
    </div>
  );
}
