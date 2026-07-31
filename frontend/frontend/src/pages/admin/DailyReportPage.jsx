import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import * as attendanceApi from "../../api/attendanceApi";

function fmtTime(dt) {
  if (!dt) return "-";
  return new Date(dt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
}

function fmtDuration(mins) {
  if (mins == null || mins <= 0) return "-";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function todayIso() {
  const d = new Date();
  const tzOffset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tzOffset).toISOString().slice(0, 10);
}

function rowStatus(row) {
  if (!row.checkInTime) return { key: "ABSENT", label: "Absent", variant: "danger" };
  switch (row.status) {
    case "CHECKED_IN": return { key: "CHECKED_IN", label: "Checked In", variant: "info" };
    case "CHECKED_OUT": return { key: "CHECKED_OUT", label: "Checked Out", variant: "success" };
    case "AUTO_CHECKOUT": return { key: "AUTO_CHECKOUT", label: "Auto Checkout", variant: "danger" };
    case "ON_BREAK": return { key: "ON_BREAK", label: "On Break", variant: "warning" };
    case "ON_LUNCH": return { key: "ON_LUNCH", label: "On Lunch", variant: "info" };
    default: return { key: row.status || "UNKNOWN", label: row.status || "-", variant: "secondary" };
  }
}

function downloadTextFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function exportDailyExcel(rows, date) {
  const headers = ["Employee", "Role", "Status", "Check In", "Check Out", "Shift", "Work Hours", "Late"];
  const escapeXml = (unsafe) =>
    String(unsafe ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");

  const headerHtml = `      <tr>${headers.map((h) => `<th>${escapeXml(h)}</th>`).join("")}</tr>`;
  const rowsHtml = rows.map((row) => {
    const status = rowStatus(row);
    return `      <tr>
        <td>${escapeXml(row.userName || `User ${row.userId}`)}</td>
        <td>${escapeXml(row.userRole)}</td>
        <td>${escapeXml(status.label)}</td>
        <td>${escapeXml(fmtTime(row.checkInTime))}</td>
        <td>${escapeXml(fmtTime(row.checkOutTime))}</td>
        <td>${escapeXml(row.shiftName)}</td>
        <td>${escapeXml(row.netWorkMinutes ? fmtDuration(row.netWorkMinutes) : "-")}</td>
        <td>${escapeXml(row.isLate ? `Yes (+${row.lateMinutes}m)` : "No")}</td>
      </tr>`;
  }).join("\n");

  const template = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<!--[if gte mso 9]>
<xml>
  <x:ExcelWorkbook>
    <x:ExcelWorksheets>
      <x:ExcelWorksheet>
        <x:Name>Daily Report</x:Name>
        <x:WorksheetOptions>
          <x:DisplayGridlines/>
        </x:WorksheetOptions>
      </x:ExcelWorksheet>
    </x:ExcelWorksheets>
  </x:ExcelWorkbook>
</xml>
<![endif]-->
<meta http-equiv="content-type" content="text/plain; charset=UTF-8"/>
</head>
<body>
  <table>
    <thead>
${headerHtml}
    </thead>
    <tbody>
${rowsHtml}
    </tbody>
  </table>
</body>
</html>`;

  downloadTextFile(`daily-report-${date}.xls`, template, "application/vnd.ms-excel;charset=utf-8;");
}

function exportDailyPdf(rows, date) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFontSize(14);
  doc.text(`Daily Report - ${date}`, 40, 40);
  doc.setFontSize(10);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 40, 58);

  autoTable(doc, {
    startY: 70,
    head: [["Employee", "Role", "Status", "Check In", "Check Out", "Shift", "Work Hours", "Late"]],
    body: rows.map((row) => {
      const status = rowStatus(row);
      return [
        row.userName || `User ${row.userId}`,
        row.userRole || "-",
        status.label,
        fmtTime(row.checkInTime),
        fmtTime(row.checkOutTime),
        row.shiftName || "-",
        row.netWorkMinutes ? fmtDuration(row.netWorkMinutes) : "-",
        row.isLate ? `Yes (+${row.lateMinutes}m)` : "No",
      ];
    }),
    theme: "striped",
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [59, 130, 246] },
  });

  doc.save(`daily-report-${date}.pdf`);
}

const DailyReportPage = () => {
  const [selectedDate, setSelectedDate] = useState(todayIso());
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sortBy, setSortBy] = useState("Name");

  useEffect(() => {
    let isMounted = true;
    async function fetchDay() {
      setLoading(true);
      setError("");
      try {
        const data = await attendanceApi.getAdminView(selectedDate);
        if (isMounted) setRecords(Array.isArray(data) ? data : []);
      } catch (e) {
        if (isMounted) setError(e?.response?.data?.message || e.message || "Failed to load attendance");
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    fetchDay();
    return () => { isMounted = false; };
  }, [selectedDate]);

  const stats = useMemo(() => {
    const present = records.filter((r) => ["CHECKED_IN", "ON_BREAK", "ON_LUNCH", "CHECKED_OUT", "AUTO_CHECKOUT"].includes(r.status)).length;
    const late = records.filter((r) => r.isLate).length;
    const absent = records.filter((r) => !r.checkInTime).length;
    return { total: records.length, present, late, absent };
  }, [records]);

  const filteredRows = useMemo(() => {
    return records.filter((row) => {
      const q = searchQuery.toLowerCase();
      const name = (row.userName || `User ${row.userId}`).toLowerCase();
      const role = (row.userRole || "").toLowerCase();
      const matchesSearch = q === "" || name.includes(q) || role.includes(q);
      const status = rowStatus(row);
      const matchesStatus = statusFilter === "All" || status.key === statusFilter;
      return matchesSearch && matchesStatus;
    }).sort((a, b) => {
      if (sortBy === "CheckInEarliest") {
        if (!a.checkInTime) return 1;
        if (!b.checkInTime) return -1;
        return new Date(a.checkInTime) - new Date(b.checkInTime);
      }
      if (sortBy === "CheckInLatest") {
        if (!a.checkInTime) return 1;
        if (!b.checkInTime) return -1;
        return new Date(b.checkInTime) - new Date(a.checkInTime);
      }
      return (a.userName || "").localeCompare(b.userName || ""); // Name (default)
    });
  }, [records, searchQuery, statusFilter, sortBy]);

  return (
    <>
      <div className="content">
        {/* Breadcrumb */}
        <div className="d-md-flex d-block align-items-center justify-content-between page-breadcrumb mb-3">
          <div className="my-auto mb-2">
            <h2 className="mb-1">Daily Report</h2>
            <nav>
              <ol className="breadcrumb mb-0">
                <li className="breadcrumb-item">
                  <Link to="/dashboard"><i className="ti ti-smart-home"></i></Link>
                </li>
                <li className="breadcrumb-item">Attendance</li>
                <li className="breadcrumb-item active" aria-current="page">Daily Report</li>
              </ol>
            </nav>
          </div>
          <div className="d-flex my-xl-auto right-content align-items-center flex-wrap">
            <div className="mb-2">
              <div className="dropdown">
                <Link to="#" className="dropdown-toggle btn btn-white d-inline-flex align-items-center" data-bs-toggle="dropdown">
                  <i className="ti ti-file-export me-1"></i>Export
                </Link>
                <ul className="dropdown-menu dropdown-menu-end p-3">
                  <li>
                    <Link to="#" className="dropdown-item rounded-1" onClick={(e) => { e.preventDefault(); exportDailyPdf(filteredRows, selectedDate); }}>
                      <i className="ti ti-file-type-pdf me-1 text-danger"></i>Export as PDF
                    </Link>
                  </li>
                  <li>
                    <Link to="#" className="dropdown-item rounded-1" onClick={(e) => { e.preventDefault(); exportDailyExcel(filteredRows, selectedDate); }}>
                      <i className="ti ti-file-type-xls me-1 text-success"></i>Export as Excel
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
            <div className="head-icons ms-2">
              <Link
                to="#"
                className=""
                data-bs-toggle="tooltip"
                data-bs-placement="top"
                data-bs-original-title="Collapse"
                id="collapse-header"
                onClick={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.toggle("active");
                  document.body.classList.toggle("header-collapse");
                }}
              >
                <i className="ti ti-chevrons-up"></i>
              </Link>
            </div>
          </div>
        </div>
        {/* /Breadcrumb */}

        {error && (
          <div className="alert alert-danger alert-dismissible fade show" role="alert">
            {error}
            <button type="button" className="btn-close" onClick={() => setError("")}></button>
          </div>
        )}

        {/* Stats Row */}
        <div className="row collapsible-stats-row">
          <div className="col-xl-3 col-md-6 d-flex">
            <div className="card flex-fill position-relative">
              <span className="position-absolute start-0 bottom-0">
                <img src="/assets/img/reports-img/total-expense.svg" alt="img" className="img-fluid" />
              </span>
              <div className="card-body">
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <div>
                    <span className="fs-14 fw-normal text-truncate mb-1">Total Employees</span>
                    <h5>{stats.total}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-primary border border-primary">
                    <span className="text-primary"><i className="ti ti-users"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0 text-muted">
                  Tracked for {selectedDate}
                </p>
              </div>
            </div>
          </div>
          <div className="col-xl-3 col-md-6 d-flex">
            <div className="card flex-fill position-relative">
              <span className="position-absolute start-0 bottom-0">
                <img src="/assets/img/reports-img/approved-expense.svg" alt="img" className="img-fluid" />
              </span>
              <div className="card-body">
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <div>
                    <span className="fs-14 fw-normal text-truncate mb-1">Present</span>
                    <h5>{stats.present}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-success border border-success">
                    <span className="text-success"><i className="ti ti-check"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0 text-muted">
                  {stats.total ? Math.round((stats.present / stats.total) * 100) : 0}% attendance
                </p>
              </div>
            </div>
          </div>
          <div className="col-xl-3 col-md-6 d-flex">
            <div className="card flex-fill position-relative">
              <span className="position-absolute start-0 bottom-0">
                <img src="/assets/img/reports-img/pending-expense.svg" alt="img" className="img-fluid" />
              </span>
              <div className="card-body">
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <div>
                    <span className="fs-14 fw-normal text-truncate mb-1">Late Arrivals</span>
                    <h5>{stats.late}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-warning border border-warning">
                    <span className="text-warning"><i className="ti ti-clock-hour-4"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0 text-muted">
                  Checked in after shift start
                </p>
              </div>
            </div>
          </div>
          <div className="col-xl-3 col-md-6 d-flex">
            <div className="card flex-fill position-relative">
              <span className="position-absolute start-0 bottom-0">
                <img src="/assets/img/reports-img/reject-expense.svg" alt="img" className="img-fluid" />
              </span>
              <div className="card-body">
                <div className="d-flex align-items-center justify-content-between mb-2">
                  <div>
                    <span className="fs-14 fw-normal text-truncate mb-1">Absent</span>
                    <h5>{stats.absent}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-danger border border-danger">
                    <span className="text-danger"><i className="ti ti-x"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0 text-muted">
                  No check-in recorded
                </p>
              </div>
            </div>
          </div>
        </div>
        {/* /Stats Row */}

        {/* Main List Card */}
        <div className="card">
          <div className="card-header d-flex align-items-center justify-content-between flex-wrap row-gap-3">
            <div className="d-flex align-items-center">
              <h5 className="me-3 mb-0">Attendance</h5>
              <span className="badge bg-primary-subtle text-primary border border-primary-subtle rounded-pill">
                {filteredRows.length} {filteredRows.length === 1 ? "Record" : "Records"}
              </span>
            </div>
            <div className="d-flex my-xl-auto right-content align-items-center flex-wrap row-gap-3">
              {/* Date Picker */}
              <div className="me-3">
                <div className="input-icon-start position-relative">
                  <span className="input-icon-addon position-absolute top-50 start-0 translate-middle-y ms-3 text-muted">
                    <i className="ti ti-calendar"></i>
                  </span>
                  <input
                    type="date"
                    className="form-control ps-5"
                    value={selectedDate}
                    max={todayIso()}
                    onChange={(e) => setSelectedDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Search Box */}
              <div className="me-3">
                <div className="input-icon-start position-relative">
                  <span className="input-icon-addon position-absolute top-50 start-0 translate-middle-y ms-3 text-muted">
                    <i className="ti ti-search"></i>
                  </span>
                  <input
                    type="text"
                    className="form-control ps-5"
                    placeholder="Search employee, role..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{ minWidth: "200px" }}
                  />
                </div>
              </div>

              {/* Status Filter */}
              <div className="dropdown me-3">
                <Link to="#" className="dropdown-toggle btn btn-white d-inline-flex align-items-center" data-bs-toggle="dropdown">
                  <i className="ti ti-flag me-1 text-muted"></i>
                  Status: <span className="fw-medium ms-1">{statusFilter === "All" ? "All" : rowStatus({ status: statusFilter, checkInTime: statusFilter !== "ABSENT" ? "x" : null }).label}</span>
                </Link>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  {[
                    { key: "All", label: "All" },
                    { key: "CHECKED_IN", label: "Checked In" },
                    { key: "CHECKED_OUT", label: "Checked Out" },
                    { key: "ON_BREAK", label: "On Break" },
                    { key: "ON_LUNCH", label: "On Lunch" },
                    { key: "AUTO_CHECKOUT", label: "Auto Checkout" },
                    { key: "ABSENT", label: "Absent" },
                  ].map((option) => (
                    <li key={option.key}>
                      <Link
                        to="#"
                        className={`dropdown-item rounded-1 ${statusFilter === option.key ? "active bg-primary text-white" : ""}`}
                        onClick={(e) => { e.preventDefault(); setStatusFilter(option.key); }}
                      >
                        {option.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Sort By Dropdown */}
              <div className="dropdown">
                <Link to="#" className="dropdown-toggle btn btn-white d-inline-flex align-items-center" data-bs-toggle="dropdown">
                  <i className="ti ti-arrows-sort me-1 text-muted"></i>
                  Sort By: <span className="fw-medium ms-1">
                    {sortBy === "Name" && "Name (A-Z)"}
                    {sortBy === "CheckInEarliest" && "Check-in (Earliest)"}
                    {sortBy === "CheckInLatest" && "Check-in (Latest)"}
                  </span>
                </Link>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  {[
                    { key: "Name", label: "Name (A-Z)" },
                    { key: "CheckInEarliest", label: "Check-in (Earliest)" },
                    { key: "CheckInLatest", label: "Check-in (Latest)" },
                  ].map((option) => (
                    <li key={option.key}>
                      <Link
                        to="#"
                        className={`dropdown-item rounded-1 ${sortBy === option.key ? "active bg-primary text-white" : ""}`}
                        onClick={(e) => { e.preventDefault(); setSortBy(option.key); }}
                      >
                        {option.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="card-body p-0">
            <div className="custom-datatable-filter table-responsive">
              <table className="table datatable table-hover mb-0">
                <thead className="thead-light">
                  <tr>
                    <th>Employee</th>
                    <th>Status</th>
                    <th>Check In</th>
                    <th>Check Out</th>
                    <th>Shift</th>
                    <th>Work Hours</th>
                    <th>Late</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="7" className="text-center py-5">
                        <div className="d-flex flex-column align-items-center justify-content-center py-3">
                          <div className="spinner-border text-primary mb-2" role="status">
                            <span className="visually-hidden">Loading...</span>
                          </div>
                          <span className="text-muted fw-medium">Loading attendance for {selectedDate}...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="text-center py-5">
                        <div className="d-flex flex-column align-items-center justify-content-center">
                          <span className="avatar avatar-xl avatar-rounded bg-light text-muted mb-2">
                            <i className="ti ti-file-off fs-24"></i>
                          </span>
                          <h6 className="fw-medium text-dark mb-1">No attendance records found</h6>
                          <p className="text-muted fs-13 mb-0">Try a different date or adjust your filters.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const status = rowStatus(row);
                      return (
                        <tr key={row.id || row.userId}>
                          <td>
                            <div className="d-flex align-items-center">
                              <span className="avatar avatar-sm avatar-rounded bg-primary-subtle text-primary me-2 fw-bold">
                                {String(row.userName || "?").charAt(0).toUpperCase()}
                              </span>
                              <div>
                                <h6 className="fs-14 fw-medium mb-0">{row.userName || `User ${row.userId}`}</h6>
                                <span className="fs-12 text-muted">{row.userRole || "-"}</span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className={`badge bg-${status.variant}-subtle text-${status.variant} border border-${status.variant}-subtle fw-medium`}>
                              {status.label}
                            </span>
                          </td>
                          <td>
                            <span className="text-muted">{fmtTime(row.checkInTime)}</span>
                          </td>
                          <td>
                            <span className="text-muted">{fmtTime(row.checkOutTime)}</span>
                          </td>
                          <td>
                            <span className="text-dark fw-medium">{row.shiftName || "-"}</span>
                          </td>
                          <td>
                            <span className="text-muted">{row.netWorkMinutes ? fmtDuration(row.netWorkMinutes) : "-"}</span>
                          </td>
                          <td>
                            {row.isLate ? (
                              <span className="badge bg-danger-subtle text-danger border border-danger-subtle fw-medium">
                                +{row.lateMinutes}m
                              </span>
                            ) : (
                              <span className="text-muted small">No</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {/* Card Footer with summary */}
          <div className="card-footer d-flex align-items-center justify-content-between flex-wrap row-gap-2">
            <span className="text-muted fs-13">
              Showing <span className="fw-medium text-dark">{filteredRows.length}</span> of{" "}
              <span className="fw-medium text-dark">{records.length}</span> employees for{" "}
              <span className="fw-medium text-dark">{selectedDate}</span>
            </span>
            <Link to="/attendance-admin" className="btn btn-sm btn-white border d-inline-flex align-items-center">
              <i className="ti ti-edit me-1"></i>Edit attendance
            </Link>
          </div>
        </div>
      </div>
    </>
  );
};

export default DailyReportPage;
