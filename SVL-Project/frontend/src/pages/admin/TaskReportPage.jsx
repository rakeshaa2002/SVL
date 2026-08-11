import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { getTodoReport } from "../../api/todoApi";

const PRIORITY_CONFIG = {
  high: { label: "High", color: "#ef4444", bg: "rgba(239,68,68,0.1)", icon: "ti-urgent" },
  medium: { label: "Medium", color: "#f59e0b", bg: "rgba(245,158,11,0.1)", icon: "ti-trending-up" },
  low: { label: "Low", color: "#22c55e", bg: "rgba(34,197,94,0.1)", icon: "ti-trending-down" },
};

function PriorityBadge({ priority }) {
  const cfg = PRIORITY_CONFIG[priority?.toLowerCase()] || PRIORITY_CONFIG.medium;
  return (
    <span
      style={{
        background: cfg.bg,
        color: cfg.color,
        border: `1px solid ${cfg.color}40`,
        padding: "2px 10px",
        borderRadius: 20,
        fontSize: "0.75rem",
        fontWeight: 600,
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
      }}
    >
      <i className={`ti ${cfg.icon}`} style={{ fontSize: "0.7rem" }} />
      {cfg.label}
    </span>
  );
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

function formatDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

function isOverdue(task) {
  if (task.isCompleted || !task.dueDate) return false;
  return new Date(task.dueDate).getTime() < Date.now();
}

function exportTasksExcel(rows) {
  const headers = ["Task", "Assignee", "Priority", "Status", "Due Date", "Created Date"];
  const escapeXml = (unsafe) =>
    String(unsafe ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");

  const headerHtml = `      <tr>${headers.map((h) => `<th>${escapeXml(h)}</th>`).join("")}</tr>`;
  const rowsHtml = rows.map(
    (row) => `      <tr>
        <td>${escapeXml(row.title)}</td>
        <td>${escapeXml(row.assigneeName)}</td>
        <td>${escapeXml(row.priority)}</td>
        <td>${escapeXml(row.isCompleted ? "Completed" : isOverdue(row) ? "Overdue" : "Pending")}</td>
        <td>${escapeXml(formatDate(row.dueDate))}</td>
        <td>${escapeXml(formatDate(row.createdAt))}</td>
      </tr>`
  ).join("\n");

  const template = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<!--[if gte mso 9]>
<xml>
  <x:ExcelWorkbook>
    <x:ExcelWorksheets>
      <x:ExcelWorksheet>
        <x:Name>Task Report</x:Name>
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

  downloadTextFile(`task-report-${Date.now()}.xls`, template, "application/vnd.ms-excel;charset=utf-8;");
}

function exportTasksPdf(rows) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFontSize(14);
  doc.text("Task Report", 40, 40);
  doc.setFontSize(10);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 40, 58);

  autoTable(doc, {
    startY: 70,
    head: [["Task", "Assignee", "Priority", "Status", "Due Date", "Created Date"]],
    body: rows.map((row) => [
      row.title,
      row.assigneeName,
      row.priority,
      row.isCompleted ? "Completed" : isOverdue(row) ? "Overdue" : "Pending",
      formatDate(row.dueDate),
      formatDate(row.createdAt),
    ]),
    theme: "striped",
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [59, 130, 246] },
  });

  doc.save(`task-report-${Date.now()}.pdf`);
}

const TaskReportPage = () => {
  const [tasksData, setTasksData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sortBy, setSortBy] = useState("Recent");
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    let isMounted = true;
    async function fetchTasks() {
      setLoading(true);
      try {
        const data = await getTodoReport();
        if (isMounted) setTasksData(Array.isArray(data) ? data : []);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    fetchTasks();
    return () => { isMounted = false; };
  }, []);

  const stats = useMemo(() => {
    const total = tasksData.length;
    const completed = tasksData.filter((t) => t.isCompleted).length;
    const overdue = tasksData.filter((t) => isOverdue(t)).length;
    const pending = total - completed - overdue;
    return { total, completed, pending, overdue };
  }, [tasksData]);

  const filteredRows = useMemo(() => {
    return tasksData.filter((row) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        q === "" ||
        String(row.title || "").toLowerCase().includes(q) ||
        String(row.assigneeName || "").toLowerCase().includes(q);
      const matchesPriority = priorityFilter === "All" || String(row.priority || "").toLowerCase() === priorityFilter.toLowerCase();
      const status = row.isCompleted ? "Completed" : isOverdue(row) ? "Overdue" : "Pending";
      const matchesStatus = statusFilter === "All" || status === statusFilter;
      return matchesSearch && matchesPriority && matchesStatus;
    }).sort((a, b) => {
      if (sortBy === "Ascending") return String(a.title || "").localeCompare(String(b.title || ""));
      if (sortBy === "Descending") return String(b.title || "").localeCompare(String(a.title || ""));
      if (sortBy === "DueSoon") {
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return new Date(a.dueDate) - new Date(b.dueDate);
      }
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0); // Recent (default)
    });
  }, [tasksData, searchQuery, priorityFilter, statusFilter, sortBy]);

  const toggleSelectAll = (e) => {
    setSelectedIds(e.target.checked ? filteredRows.map((r) => r.id) : []);
  };

  const toggleSelectRow = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  return (
    <>
      <div className="content">
        {/* Breadcrumb */}
        <div className="d-md-flex d-block align-items-center justify-content-between page-breadcrumb mb-3">
          <div className="my-auto mb-2">
            <h2 className="mb-1">Task Report</h2>
            <nav>
              <ol className="breadcrumb mb-0">
                <li className="breadcrumb-item">
                  <Link to="/dashboard"><i className="ti ti-smart-home"></i></Link>
                </li>
                <li className="breadcrumb-item">Tasks</li>
                <li className="breadcrumb-item active" aria-current="page">Task Report</li>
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
                    <Link to="#" className="dropdown-item rounded-1" onClick={(e) => { e.preventDefault(); exportTasksPdf(filteredRows); }}>
                      <i className="ti ti-file-type-pdf me-1 text-danger"></i>Export as PDF
                    </Link>
                  </li>
                  <li>
                    <Link to="#" className="dropdown-item rounded-1" onClick={(e) => { e.preventDefault(); exportTasksExcel(filteredRows); }}>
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
                    <span className="fs-14 fw-normal text-truncate mb-1">Total Tasks</span>
                    <h5>{stats.total}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-primary border border-primary">
                    <span className="text-primary"><i className="ti ti-list-check"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0 text-muted">
                  Across all assignees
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
                    <span className="fs-14 fw-normal text-truncate mb-1">Completed</span>
                    <h5>{stats.completed}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-success border border-success">
                    <span className="text-success"><i className="ti ti-circle-check"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0 text-muted">
                  {stats.total ? Math.round((stats.completed / stats.total) * 100) : 0}% of total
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
                    <span className="fs-14 fw-normal text-truncate mb-1">Pending</span>
                    <h5>{stats.pending}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-info border border-info">
                    <span className="text-info"><i className="ti ti-clock-hour-4"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0 text-muted">
                  Not yet completed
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
                    <span className="fs-14 fw-normal text-truncate mb-1">Overdue</span>
                    <h5>{stats.overdue}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-danger border border-danger">
                    <span className="text-danger"><i className="ti ti-alert-triangle"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0 text-muted">
                  Past due date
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
              <h5 className="me-3 mb-0">Tasks</h5>
              <span className="badge bg-primary-subtle text-primary border border-primary-subtle rounded-pill">
                {filteredRows.length} {filteredRows.length === 1 ? "Record" : "Records"}
              </span>
            </div>
            <div className="d-flex my-xl-auto right-content align-items-center flex-wrap row-gap-3">
              {/* Search Box */}
              <div className="me-3">
                <div className="input-icon-start position-relative">
                  <span className="input-icon-addon position-absolute top-50 start-0 translate-middle-y ms-3 text-muted">
                    <i className="ti ti-search"></i>
                  </span>
                  <input
                    type="text"
                    className="form-control ps-5"
                    placeholder="Search task, assignee..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{ minWidth: "220px" }}
                  />
                </div>
              </div>

              {/* Priority Filter */}
              <div className="dropdown me-3">
                <Link to="#" className="dropdown-toggle btn btn-white d-inline-flex align-items-center" data-bs-toggle="dropdown">
                  <i className="ti ti-flag me-1 text-muted"></i>
                  Priority: <span className="fw-medium ms-1">{priorityFilter}</span>
                </Link>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  {["All", "High", "Medium", "Low"].map((p) => (
                    <li key={p}>
                      <Link
                        to="#"
                        className={`dropdown-item rounded-1 ${priorityFilter === p ? "active bg-primary text-white" : ""}`}
                        onClick={(e) => { e.preventDefault(); setPriorityFilter(p); }}
                      >
                        {p}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Status Filter */}
              <div className="dropdown me-3">
                <Link to="#" className="dropdown-toggle btn btn-white d-inline-flex align-items-center" data-bs-toggle="dropdown">
                  <i className="ti ti-status-change me-1 text-muted"></i>
                  Status: <span className="fw-medium ms-1">{statusFilter}</span>
                </Link>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  {["All", "Completed", "Pending", "Overdue"].map((s) => (
                    <li key={s}>
                      <Link
                        to="#"
                        className={`dropdown-item rounded-1 ${statusFilter === s ? "active bg-primary text-white" : ""}`}
                        onClick={(e) => { e.preventDefault(); setStatusFilter(s); }}
                      >
                        {s}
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
                    {sortBy === "Recent" && "Recently Added"}
                    {sortBy === "DueSoon" && "Due Soonest"}
                    {sortBy === "Ascending" && "Task (A-Z)"}
                    {sortBy === "Descending" && "Task (Z-A)"}
                  </span>
                </Link>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  {[
                    { key: "Recent", label: "Recently Added" },
                    { key: "DueSoon", label: "Due Soonest" },
                    { key: "Ascending", label: "Task (A-Z)" },
                    { key: "Descending", label: "Task (Z-A)" },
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
                    <th className="no-sort" style={{ width: "40px" }}>
                      <div className="form-check form-check-md">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          id="select-all"
                          checked={filteredRows.length > 0 && selectedIds.length === filteredRows.length}
                          onChange={toggleSelectAll}
                        />
                      </div>
                    </th>
                    <th>Task</th>
                    <th>Assignee</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th>Due Date</th>
                    <th>Created Date</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="8" className="text-center py-5">
                        <div className="d-flex flex-column align-items-center justify-content-center py-3">
                          <div className="spinner-border text-primary mb-2" role="status">
                            <span className="visually-hidden">Loading...</span>
                          </div>
                          <span className="text-muted fw-medium">Loading task records from backend...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="text-center py-5">
                        <div className="d-flex flex-column align-items-center justify-content-center">
                          <span className="avatar avatar-xl avatar-rounded bg-light text-muted mb-2">
                            <i className="ti ti-file-off fs-24"></i>
                          </span>
                          <h6 className="fw-medium text-dark mb-1">No tasks found</h6>
                          <p className="text-muted fs-13 mb-0">Try adjusting your search query or filters.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const overdue = isOverdue(row);
                      const statusBadge = row.isCompleted
                        ? { variant: "success", icon: "ti-check", label: "Completed" }
                        : overdue
                        ? { variant: "danger", icon: "ti-alert-triangle", label: "Overdue" }
                        : { variant: "warning", icon: "ti-clock", label: "Pending" };
                      return (
                        <tr key={row.id} className={selectedIds.includes(row.id) ? "table-active" : ""}>
                          <td>
                            <div className="form-check form-check-md">
                              <input
                                className="form-check-input"
                                type="checkbox"
                                checked={selectedIds.includes(row.id)}
                                onChange={() => toggleSelectRow(row.id)}
                              />
                            </div>
                          </td>
                          <td>
                            <Link to="/tasks" className="fw-semibold text-primary d-inline-flex align-items-center">
                              <i className="ti ti-checkbox me-1"></i>
                              {row.title}
                            </Link>
                          </td>
                          <td>
                            <div className="d-flex align-items-center">
                              <span className="avatar avatar-sm avatar-rounded bg-primary-subtle text-primary me-2 fw-bold">
                                {String(row.assigneeName || "?").charAt(0).toUpperCase()}
                              </span>
                              <div>
                                <h6 className="fs-14 fw-medium mb-0">{row.assigneeName}</h6>
                              </div>
                            </div>
                          </td>
                          <td>
                            <PriorityBadge priority={row.priority} />
                          </td>
                          <td>
                            <span className={`badge bg-${statusBadge.variant}-subtle text-${statusBadge.variant} border border-${statusBadge.variant}-subtle fw-medium`}>
                              <i className={`ti ${statusBadge.icon} me-1`}></i>{statusBadge.label}
                            </span>
                          </td>
                          <td>
                            <span className="text-muted">{formatDate(row.dueDate)}</span>
                          </td>
                          <td>
                            <span className="text-muted">{formatDate(row.createdAt)}</span>
                          </td>
                          <td className="text-end">
                            <div className="dropdown">
                              <Link to="#" className="btn btn-icon btn-sm btn-light rounded-circle" data-bs-toggle="dropdown">
                                <i className="ti ti-dots-vertical"></i>
                              </Link>
                              <ul className="dropdown-menu dropdown-menu-end p-2">
                                <li>
                                  <Link to="/tasks" className="dropdown-item rounded-1 d-flex align-items-center">
                                    <i className="ti ti-eye me-2 text-primary"></i>View Task
                                  </Link>
                                </li>
                              </ul>
                            </div>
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
              <span className="fw-medium text-dark">{tasksData.length}</span> tasks
            </span>
            {selectedIds.length > 0 && (
              <span className="badge bg-primary text-white py-2 px-3">
                {selectedIds.length} {selectedIds.length === 1 ? "task" : "tasks"} selected
              </span>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default TaskReportPage;
