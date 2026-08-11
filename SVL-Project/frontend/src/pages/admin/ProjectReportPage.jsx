import { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { getProjects } from "../../api/projectApi";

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

function exportProjectsExcel(rows) {
  const headers = ["Project ID", "Project Name", "Location", "Type", "Status", "Created Date", "Description"];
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
        <td>${escapeXml(row.projectId)}</td>
        <td>${escapeXml(row.projectName)}</td>
        <td>${escapeXml(row.projectLocation)}</td>
        <td>${escapeXml(row.projectType)}</td>
        <td>${escapeXml(row.projectStatus)}</td>
        <td>${escapeXml(formatDate(row.createdDate))}</td>
        <td>${escapeXml(row.description)}</td>
      </tr>`
  ).join("\n");

  const template = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<!--[if gte mso 9]>
<xml>
  <x:ExcelWorkbook>
    <x:ExcelWorksheets>
      <x:ExcelWorksheet>
        <x:Name>Project Report</x:Name>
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

  downloadTextFile(`project-report-${Date.now()}.xls`, template, "application/vnd.ms-excel;charset=utf-8;");
}

function exportProjectsPdf(rows) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFontSize(14);
  doc.text("Project Report", 40, 40);
  doc.setFontSize(10);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 40, 58);

  autoTable(doc, {
    startY: 70,
    head: [["Project ID", "Project Name", "Location", "Type", "Status", "Created Date"]],
    body: rows.map((row) => [row.projectId, row.projectName, row.projectLocation, row.projectType, row.projectStatus, formatDate(row.createdDate)]),
    theme: "striped",
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [59, 130, 246] },
  });

  doc.save(`project-report-${Date.now()}.pdf`);
}

function statusVariant(status) {
  const s = String(status || "").toLowerCase();
  if (s.includes("complet") || s.includes("done")) return { badge: "success", icon: "ti-check" };
  if (s.includes("progress") || s.includes("ongoing") || s.includes("active")) return { badge: "info", icon: "ti-loader" };
  if (s.includes("hold") || s.includes("pending") || s.includes("planning")) return { badge: "warning", icon: "ti-clock" };
  if (s.includes("cancel") || s.includes("fail")) return { badge: "danger", icon: "ti-x" };
  return { badge: "secondary", icon: "ti-flag" };
}

const ProjectReportPage = () => {
  const [projectsData, setProjectsData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sortBy, setSortBy] = useState("Recent");
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    let isMounted = true;
    async function fetchProjects() {
      setLoading(true);
      try {
        const data = await getProjects();
        if (isMounted) setProjectsData(Array.isArray(data) ? data : []);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    fetchProjects();
    return () => { isMounted = false; };
  }, []);

  const typeOptions = useMemo(() => {
    const set = new Set(projectsData.map((r) => r.projectType).filter(Boolean));
    return ["All", ...Array.from(set).sort()];
  }, [projectsData]);

  const statusOptions = useMemo(() => {
    const set = new Set(projectsData.map((r) => r.projectStatus).filter(Boolean));
    return ["All", ...Array.from(set).sort()];
  }, [projectsData]);

  const stats = useMemo(() => {
    const total = projectsData.length;
    let completed = 0, ongoing = 0, pending = 0;
    projectsData.forEach((r) => {
      const variant = statusVariant(r.projectStatus).badge;
      if (variant === "success") completed += 1;
      else if (variant === "info") ongoing += 1;
      else if (variant === "warning") pending += 1;
    });
    return { total, completed, ongoing, pending };
  }, [projectsData]);

  const filteredRows = useMemo(() => {
    return projectsData.filter((row) => {
      const nameStr = String(row.projectName || "").toLowerCase();
      const idStr = String(row.projectId || "").toLowerCase();
      const locationStr = String(row.projectLocation || "").toLowerCase();
      const q = searchQuery.toLowerCase();
      const matchesSearch = q === "" || nameStr.includes(q) || idStr.includes(q) || locationStr.includes(q);
      const matchesType = typeFilter === "All" || row.projectType === typeFilter;
      const matchesStatus = statusFilter === "All" || row.projectStatus === statusFilter;
      return matchesSearch && matchesType && matchesStatus;
    }).sort((a, b) => {
      if (sortBy === "Ascending") return String(a.projectName || "").localeCompare(String(b.projectName || ""));
      if (sortBy === "Descending") return String(b.projectName || "").localeCompare(String(a.projectName || ""));
      if (sortBy === "Oldest") return new Date(a.createdDate || 0) - new Date(b.createdDate || 0);
      return new Date(b.createdDate || 0) - new Date(a.createdDate || 0); // Recent (default)
    });
  }, [projectsData, searchQuery, typeFilter, statusFilter, sortBy]);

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
            <h2 className="mb-1">Project Report</h2>
            <nav>
              <ol className="breadcrumb mb-0">
                <li className="breadcrumb-item">
                  <Link to="/dashboard"><i className="ti ti-smart-home"></i></Link>
                </li>
                <li className="breadcrumb-item">Projects</li>
                <li className="breadcrumb-item active" aria-current="page">Project Report</li>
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
                    <Link to="#" className="dropdown-item rounded-1" onClick={(e) => { e.preventDefault(); exportProjectsPdf(filteredRows); }}>
                      <i className="ti ti-file-type-pdf me-1 text-danger"></i>Export as PDF
                    </Link>
                  </li>
                  <li>
                    <Link to="#" className="dropdown-item rounded-1" onClick={(e) => { e.preventDefault(); exportProjectsExcel(filteredRows); }}>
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
                    <span className="fs-14 fw-normal text-truncate mb-1">Total Projects</span>
                    <h5>{stats.total}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-primary border border-primary">
                    <span className="text-primary"><i className="ti ti-briefcase"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0 text-muted">
                  Across all types &amp; statuses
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
                    <span className="fs-14 fw-normal text-truncate mb-1">In Progress</span>
                    <h5>{stats.ongoing}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-info border border-info">
                    <span className="text-info"><i className="ti ti-loader"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0 text-muted">
                  Currently active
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
                    <span className="fs-14 fw-normal text-truncate mb-1">Pending / On Hold</span>
                    <h5>{stats.pending}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-warning border border-warning">
                    <span className="text-warning"><i className="ti ti-clock-hour-4"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0 text-muted">
                  Awaiting action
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
              <h5 className="me-3 mb-0">Projects</h5>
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
                    placeholder="Search name, ID, location..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{ minWidth: "220px" }}
                  />
                </div>
              </div>

              {/* Type Filter */}
              <div className="dropdown me-3">
                <Link to="#" className="dropdown-toggle btn btn-white d-inline-flex align-items-center" data-bs-toggle="dropdown">
                  <i className="ti ti-category me-1 text-muted"></i>
                  Type: <span className="fw-medium ms-1">{typeFilter}</span>
                </Link>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  {typeOptions.map((type) => (
                    <li key={type}>
                      <Link
                        to="#"
                        className={`dropdown-item rounded-1 ${typeFilter === type ? "active bg-primary text-white" : ""}`}
                        onClick={(e) => { e.preventDefault(); setTypeFilter(type); }}
                      >
                        {type}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Status Filter */}
              <div className="dropdown me-3">
                <Link to="#" className="dropdown-toggle btn btn-white d-inline-flex align-items-center" data-bs-toggle="dropdown">
                  <i className="ti ti-flag me-1 text-muted"></i>
                  Status: <span className="fw-medium ms-1">{statusFilter}</span>
                </Link>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  {statusOptions.map((status) => (
                    <li key={status}>
                      <Link
                        to="#"
                        className={`dropdown-item rounded-1 ${statusFilter === status ? "active bg-primary text-white" : ""}`}
                        onClick={(e) => { e.preventDefault(); setStatusFilter(status); }}
                      >
                        {status}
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
                    {sortBy === "Oldest" && "Oldest First"}
                    {sortBy === "Ascending" && "Name (A-Z)"}
                    {sortBy === "Descending" && "Name (Z-A)"}
                  </span>
                </Link>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  {[
                    { key: "Recent", label: "Recently Added" },
                    { key: "Oldest", label: "Oldest First" },
                    { key: "Ascending", label: "Name (A-Z)" },
                    { key: "Descending", label: "Name (Z-A)" },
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
                    <th>Project ID</th>
                    <th>Project Name</th>
                    <th>Location</th>
                    <th>Type</th>
                    <th>Status</th>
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
                          <span className="text-muted fw-medium">Loading project records from backend...</span>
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
                          <h6 className="fw-medium text-dark mb-1">No projects found</h6>
                          <p className="text-muted fs-13 mb-0">Try adjusting your search query or filters.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => {
                      const variant = statusVariant(row.projectStatus);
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
                            <Link to="/projects-grid" className="fw-semibold text-primary d-inline-flex align-items-center">
                              <i className="ti ti-briefcase me-1"></i>
                              {row.projectId}
                            </Link>
                          </td>
                          <td>
                            <div className="d-flex align-items-center">
                              <span className="avatar avatar-sm avatar-rounded bg-primary-subtle text-primary me-2 fw-bold">
                                {String(row.projectName || "?").charAt(0).toUpperCase()}
                              </span>
                              <div>
                                <h6 className="fs-14 fw-medium mb-0">{row.projectName}</h6>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="text-muted">{row.projectLocation || "-"}</span>
                          </td>
                          <td>
                            <span className="text-dark fw-medium">{row.projectType || "-"}</span>
                          </td>
                          <td>
                            <span className={`badge bg-${variant.badge}-subtle text-${variant.badge} border border-${variant.badge}-subtle fw-medium`}>
                              <i className={`ti ${variant.icon} me-1`}></i>{row.projectStatus || "-"}
                            </span>
                          </td>
                          <td>
                            <span className="text-muted">{formatDate(row.createdDate)}</span>
                          </td>
                          <td className="text-end">
                            <div className="dropdown">
                              <Link to="#" className="btn btn-icon btn-sm btn-light rounded-circle" data-bs-toggle="dropdown">
                                <i className="ti ti-dots-vertical"></i>
                              </Link>
                              <ul className="dropdown-menu dropdown-menu-end p-2">
                                <li>
                                  <Link to="/projects-grid" className="dropdown-item rounded-1 d-flex align-items-center">
                                    <i className="ti ti-eye me-2 text-primary"></i>View Project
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
              <span className="fw-medium text-dark">{projectsData.length}</span> projects
            </span>
            {selectedIds.length > 0 && (
              <span className="badge bg-primary text-white py-2 px-3">
                {selectedIds.length} {selectedIds.length === 1 ? "project" : "projects"} selected
              </span>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default ProjectReportPage;
