import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import * as attendanceApi from "../../api/attendanceApi";
import { getMyLeaves } from "../../api/leavesApi";
import { getMyTimesheets } from "../../api/timesheetsApi";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import { useToast } from "../../components/system/ToastProvider";

const TABS = [
  { key: "attendance", label: "Attendance", icon: "ti-clock-hour-4" },
  { key: "leaves", label: "Leaves", icon: "ti-plane-departure" },
  { key: "timesheets", label: "Timesheets", icon: "ti-report" },
  { key: "shift", label: "Shift", icon: "ti-calendar-time" },
];

function fmtDate(value) {
  if (!value) return "-";
  try {
    return new Date(value).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return String(value);
  }
}

function fmtTime(value) {
  if (!value) return "-";
  try {
    return new Date(`1970-01-01T${value}`).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
  } catch {
    return String(value);
  }
}

function fmtDateTime(value) {
  if (!value) return "-";
  try {
    return new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
  } catch {
    return String(value);
  }
}

function statusBadge(status) {
  const map = {
    APPROVED: "success",
    DECLINED: "danger",
    NEW: "warning",
    CHECKED_IN: "info",
    CHECKED_OUT: "success",
    ON_BREAK: "warning",
    ON_LUNCH: "warning",
    AUTO_CHECKOUT: "secondary",
  };
  const color = map[String(status || "").toUpperCase()] || "secondary";
  return (
    <span className={`badge bg-${color}-transparent`} style={{ fontSize: "0.78rem", padding: "6px 12px", borderRadius: 8 }}>
      {status || "-"}
    </span>
  );
}

export default function MyAttendancePage() {
  const { showError } = useToast();
  const [activeTab, setActiveTab] = useState("attendance");

  const [loading, setLoading] = useState(true);
  const [attendanceRows, setAttendanceRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [leaveRows, setLeaveRows] = useState([]);
  const [timesheetRows, setTimesheetRows] = useState([]);
  const [shiftRows, setShiftRows] = useState([]);

  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split("T")[0];
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().split("T")[0]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [att, sum, leaves, timesheets, shifts] = await Promise.all([
        attendanceApi.getHistory(fromDate, toDate).catch(() => []),
        attendanceApi.getSummary().catch(() => null),
        getMyLeaves().catch(() => []),
        getMyTimesheets().catch(() => []),
        attendanceApi.getMyShift().catch(() => []),
      ]);
      setAttendanceRows(Array.isArray(att) ? att : []);
      setSummary(sum);
      setLeaveRows(Array.isArray(leaves) ? leaves : []);
      setTimesheetRows(Array.isArray(timesheets) ? timesheets : []);
      setShiftRows(Array.isArray(shifts) ? shifts : []);
    } catch (e) {
      showError("Failed to load your records");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reloadAttendance = async () => {
    setLoading(true);
    try {
      const att = await attendanceApi.getHistory(fromDate, toDate).catch(() => []);
      setAttendanceRows(Array.isArray(att) ? att : []);
    } finally {
      setLoading(false);
    }
  };

  const activeShift = useMemo(() => shiftRows[0] || null, [shiftRows]);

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
              <i className="ti ti-user-check text-white" style={{ fontSize: "1.4rem" }}></i>
            </span>
            <div>
              <h2 className="mb-1" style={{ fontSize: "1.4rem", fontWeight: "700", color: "#0f172a" }}>
                My Attendance
              </h2>
              <div className="text-muted" style={{ fontSize: "0.85rem" }}>
                Your attendance, leaves, timesheets, and shift — view only.
              </div>
            </div>
          </div>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0" style={{ fontSize: "0.85rem" }}>
              <li className="breadcrumb-item">
                <Link to="/admin-dashboard" className="text-decoration-none text-muted">
                  <i className="ti ti-smart-home" />
                </Link>
              </li>
              <li className="breadcrumb-item text-muted">Employee</li>
              <li className="breadcrumb-item active text-primary" aria-current="page">My Attendance</li>
            </ol>
          </nav>
        </div>
      </div>

      {/* Summary stat tiles */}
      {summary && (
        <div className="row g-3 mb-4">
          {[
            {
              label: "This Week",
              value: `${summary.totalHoursWeek ?? 0}h ${summary.totalMinutesWeek ?? 0}m`,
              icon: "ti-calendar-week",
              color: "primary",
            },
            {
              label: "This Month",
              value: `${summary.totalHoursMonth ?? 0}h ${summary.totalMinutesMonth ?? 0}m`,
              icon: "ti-calendar-month",
              color: "info",
            },
            {
              label: "Overtime (Month)",
              value: `${Math.floor((summary.overtimeMinutesMonth ?? 0) / 60)}h ${(summary.overtimeMinutesMonth ?? 0) % 60}m`,
              icon: "ti-clock-plus",
              color: "warning",
            },
          ].map((tile) => (
            <div className="col-6 col-md-4" key={tile.label}>
              <div className="bg-white" style={{ borderRadius: 14, padding: "16px 18px", boxShadow: "0 1px 3px rgba(15, 23, 42, 0.08)" }}>
                <div className="d-flex align-items-center gap-3">
                  <span
                    className={`d-flex align-items-center justify-content-center rounded-circle bg-${tile.color}-transparent`}
                    style={{ width: 42, height: 42, flexShrink: 0 }}
                  >
                    <i className={`ti ${tile.icon} text-${tile.color}`} style={{ fontSize: "1.15rem" }}></i>
                  </span>
                  <div>
                    <div className="fw-bold" style={{ fontSize: "1.05rem", color: "#0f172a" }}>{tile.value}</div>
                    <div className="text-muted" style={{ fontSize: "0.78rem", fontWeight: 600 }}>{tile.label}</div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="card table-list-card border-0 shadow-sm" style={{ borderRadius: 16 }}>
        <div className="card-body">
          <div className="nav nav-pills flex-wrap gap-2 mb-4">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`btn ${activeTab === tab.key ? "btn-primary" : "btn-outline-primary"} d-inline-flex align-items-center gap-2`}
                onClick={() => setActiveTab(tab.key)}
              >
                <i className={`ti ${tab.icon}`}></i>
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="text-center py-5">
              <LoadingSpinner />
            </div>
          ) : (
            <>
              {activeTab === "attendance" && (
                <div>
                  <div className="d-flex flex-wrap align-items-end gap-3 mb-3">
                    <div>
                      <label className="form-label small text-muted mb-1">From</label>
                      <input type="date" className="form-control form-control-sm" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                    </div>
                    <div>
                      <label className="form-label small text-muted mb-1">To</label>
                      <input type="date" className="form-control form-control-sm" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                    </div>
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={reloadAttendance}>
                      <i className="ti ti-refresh me-1"></i>Load
                    </button>
                  </div>
                  <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                      <thead className="thead-light">
                        <tr>
                          <th>Date</th>
                          <th>Check In</th>
                          <th>Check Out</th>
                          <th>Status</th>
                          <th>Late?</th>
                          <th>Net Work</th>
                        </tr>
                      </thead>
                      <tbody>
                        {attendanceRows.length === 0 ? (
                          <tr><td colSpan={6} className="text-center text-muted py-4">No attendance records in this range.</td></tr>
                        ) : attendanceRows.map((r) => (
                          <tr key={r.id}>
                            <td>{fmtDate(r.attendanceDate)}</td>
                            <td>{fmtDateTime(r.checkInTime)}</td>
                            <td>{fmtDateTime(r.checkOutTime)}</td>
                            <td>{statusBadge(r.status)}</td>
                            <td>{r.isLate ? <span className="text-danger">Yes</span> : "No"}</td>
                            <td>{r.netWorkMinutes ? `${Math.floor(r.netWorkMinutes / 60)}h ${r.netWorkMinutes % 60}m` : "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === "leaves" && (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="thead-light">
                      <tr>
                        <th>Type</th>
                        <th>From</th>
                        <th>To</th>
                        <th>Days</th>
                        <th>Status</th>
                        <th>Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {leaveRows.length === 0 ? (
                        <tr><td colSpan={6} className="text-center text-muted py-4">No leave records found.</td></tr>
                      ) : leaveRows.map((r) => (
                        <tr key={r.id}>
                          <td className="fw-semibold">{r.policyName || "-"}</td>
                          <td>{fmtDate(r.fromDate)}</td>
                          <td>{fmtDate(r.toDate)}</td>
                          <td>{r.noOfDays ?? "-"}</td>
                          <td>{statusBadge(r.status)}</td>
                          <td className="text-muted">{r.reason || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {activeTab === "timesheets" && (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="thead-light">
                      <tr>
                        <th>Project</th>
                        <th>Work Date</th>
                        <th>Worked Hours</th>
                        <th>Total Hours</th>
                        <th>Remaining Hours</th>
                        <th>Deadline</th>
                      </tr>
                    </thead>
                    <tbody>
                      {timesheetRows.length === 0 ? (
                        <tr><td colSpan={6} className="text-center text-muted py-4">No timesheet records found.</td></tr>
                      ) : timesheetRows.map((r) => (
                        <tr key={r.id}>
                          <td className="fw-semibold">{r.projectName || "-"}</td>
                          <td>{fmtDate(r.workDate)}</td>
                          <td>{r.workedHours ?? "-"}</td>
                          <td>{r.totalHours ?? "-"}</td>
                          <td>{r.remainingHours ?? "-"}</td>
                          <td>{fmtDate(r.deadline)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {activeTab === "shift" && (
                <div>
                  {!activeShift ? (
                    <div className="text-center text-muted py-5">
                      <i className="ti ti-calendar-off display-4 d-block mb-3 opacity-50"></i>
                      No shift assigned yet.
                    </div>
                  ) : (
                    <div className="row g-3">
                      {shiftRows.map((s) => (
                        <div className="col-md-6" key={s.id}>
                          <div className="border rounded p-3 h-100" style={{ borderRadius: 12 }}>
                            <div className="d-flex align-items-center justify-content-between mb-2">
                              <h6 className="fw-bold mb-0">{s.shiftName || "Shift"}</h6>
                              <span className="badge bg-primary-transparent">{fmtDate(s.effectiveFrom)}{s.effectiveTo ? ` – ${fmtDate(s.effectiveTo)}` : " – Ongoing"}</span>
                            </div>
                            <div className="text-muted small mb-1">
                              <i className="ti ti-clock me-1"></i>
                              {fmtTime(s.shiftStartTime)} – {fmtTime(s.shiftEndTime)}
                            </div>
                            {s.locationName && (
                              <div className="text-muted small">
                                <i className="ti ti-map-pin me-1"></i>{s.locationName}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
