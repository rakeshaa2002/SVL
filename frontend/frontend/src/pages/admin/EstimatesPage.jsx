import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { getQuotations, deleteQuotation } from "../../api/quotationApi";
import { setQuotationDraft } from "../../utils/quotationUtils";
import LoadingSpinner from "../../components/common/LoadingSpinner";

function formatDate(val) {
  if (!val) return "-";
  try {
    return new Date(val).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(val);
  }
}

const EXPORT_COLUMNS = [
  { key: "estimateId", label: "Estimate ID", get: (e) => e.quotationNumber || `EST-${e.id}` },
  { key: "clientName", label: "Client Name", get: (e) => e.clientName || "-" },
  { key: "clientEmail", label: "Client Email", get: (e) => e.clientEmail || "-" },
  { key: "companyName", label: "Company Name", get: (e) => e.clientCompany || "-" },
  { key: "estimateDate", label: "Estimate Date", get: (e) => formatDate(e.createdAt) },
  { key: "expiryDate", label: "Expiry Date", get: (e) => formatDate(e.validityDate) },
  { key: "amount", label: "Amount", get: (e) => Number(e.grandTotal || 0).toFixed(2) },
  { key: "status", label: "Status", get: (e) => e.status || "-" },
];

function downloadTextFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function exportEstimatesExcel(rows, columns) {
  const escapeXml = (unsafe) =>
    String(unsafe ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");

  const headerHtml = `      <tr>${columns.map((c) => `<th>${escapeXml(c.label)}</th>`).join("")}</tr>`;
  const rowsHtml = rows.map(
    (row) => `      <tr>${columns.map((c) => `<td>${escapeXml(c.get(row))}</td>`).join("")}</tr>`
  ).join("\n");

  const template = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<!--[if gte mso 9]>
<xml>
  <x:ExcelWorkbook>
    <x:ExcelWorksheets>
      <x:ExcelWorksheet>
        <x:Name>Estimates</x:Name>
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

  downloadTextFile(`estimates-${Date.now()}.xls`, template, "application/vnd.ms-excel;charset=utf-8;");
}

function exportEstimatesPdf(rows, columns) {
  const doc = new jsPDF({ orientation: columns.length > 5 ? "landscape" : "portrait", unit: "pt", format: "a4" });
  doc.setFontSize(14);
  doc.text("Estimates List", 40, 40);
  doc.setFontSize(10);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 40, 58);

  autoTable(doc, {
    startY: 70,
    head: [columns.map((c) => c.label)],
    body: rows.map((row) => columns.map((c) => c.get(row))),
    theme: "striped",
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [59, 130, 246] },
  });

  doc.save(`estimates-${Date.now()}.pdf`);
}

const EstimatesPage = () => {
  const navigate = useNavigate();
  const [estimates, setEstimates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedEstimate, setSelectedEstimate] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sortBy, setSortBy] = useState("Recent");
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFormat, setExportFormat] = useState("pdf");
  const [exportCols, setExportCols] = useState(() =>
    Object.fromEntries(EXPORT_COLUMNS.map((c) => [c.key, true]))
  );

  const fetchEstimates = async () => {
    setLoading(true);
    try {
      const data = await getQuotations();
      setEstimates(Array.isArray(data) ? data : []);
      setError("");
    } catch (err) {
      console.error("Error loading estimates:", err);
      setError("Failed to load estimates.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEstimates();
  }, []);

  const handleEdit = (estimate) => {
    setQuotationDraft(estimate);
    navigate("/quotation");
  };

  const handleDeleteClick = (estimate) => {
    setSelectedEstimate(estimate);
  };

  const confirmDelete = async () => {
    if (!selectedEstimate) return;
    setDeleting(true);
    try {
      await deleteQuotation(selectedEstimate.id);
      setEstimates((prev) => prev.filter((est) => est.id !== selectedEstimate.id));
      setSelectedEstimate(null);
      const closeBtn = document.querySelector("#delete_modal [data-bs-dismiss='modal']");
      if (closeBtn) closeBtn.click();
    } catch (err) {
      console.error("Error deleting estimate:", err);
      alert("Failed to delete estimate.");
    } finally {
      setDeleting(false);
    }
  };

  const getStatusBadgeClass = (status) => {
    switch (String(status).toLowerCase()) {
      case "accepted":
      case "approved":
        return "badge badge-success";
      case "sent":
        return "badge badge-soft-purple";
      case "expired":
        return "badge badge-soft-warning";
      case "declined":
      case "rejected":
        return "badge badge-danger";
      default:
        return "badge badge-secondary";
    }
  };

  const statusOptions = useMemo(() => {
    const set = new Set(estimates.map((e) => e.status).filter(Boolean));
    return ["All", ...Array.from(set).sort()];
  }, [estimates]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return estimates.filter((e) => {
      const idStr = String(e.quotationNumber || `EST-${e.id}`).toLowerCase();
      const nameStr = String(e.clientName || "").toLowerCase();
      const companyStr = String(e.clientCompany || "").toLowerCase();
      const matchesSearch = q === "" || idStr.includes(q) || nameStr.includes(q) || companyStr.includes(q);
      const matchesStatus = statusFilter === "All" || e.status === statusFilter;
      return matchesSearch && matchesStatus;
    }).sort((a, b) => {
      if (sortBy === "AmountHigh") return (Number(b.grandTotal) || 0) - (Number(a.grandTotal) || 0);
      if (sortBy === "AmountLow") return (Number(a.grandTotal) || 0) - (Number(b.grandTotal) || 0);
      if (sortBy === "Ascending") return String(a.clientName || "").localeCompare(String(b.clientName || ""));
      if (sortBy === "Descending") return String(b.clientName || "").localeCompare(String(a.clientName || ""));
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0); // Recent (default)
    });
  }, [estimates, searchQuery, statusFilter, sortBy]);

  const toggleExportCol = (key) => {
    setExportCols((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const activeExportColumns = EXPORT_COLUMNS.filter((c) => exportCols[c.key]);

  const runCustomExport = () => {
    if (activeExportColumns.length === 0) return;
    if (exportFormat === "excel") {
      exportEstimatesExcel(filteredRows, activeExportColumns);
    } else {
      exportEstimatesPdf(filteredRows, activeExportColumns);
    }
    setShowExportModal(false);
  };

  const toggleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(filteredRows.map((r) => r.id));
    } else {
      setSelectedIds([]);
    }
  };

  const toggleSelectRow = (id) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Are you sure you want to delete ${selectedIds.length} selected estimate(s)? This action cannot be undone.`)) {
      return;
    }
    setLoading(true);
    try {
      for (const id of selectedIds) {
        await deleteQuotation(id);
      }
      setEstimates((prev) => prev.filter((est) => !selectedIds.includes(est.id)));
      setSelectedIds([]);
      alert(`${selectedIds.length} estimate(s) deleted successfully.`);
    } catch (err) {
      console.error("Error during bulk delete:", err);
      alert("An error occurred while deleting estimates.");
    } finally {
      setLoading(false);
    }
  };

  const handleBulkExportPdf = () => {
    const rowsToExport = filteredRows.filter((r) => selectedIds.includes(r.id));
    if (rowsToExport.length === 0) return;
    exportEstimatesPdf(rowsToExport, EXPORT_COLUMNS);
  };

  const handleBulkExportExcel = () => {
    const rowsToExport = filteredRows.filter((r) => selectedIds.includes(r.id));
    if (rowsToExport.length === 0) return;
    exportEstimatesExcel(rowsToExport, EXPORT_COLUMNS);
  };

  return (
    <>
      <div className="content">
        {/* Breadcrumb section matching the user request */}
        {/* <div className="d-md-flex d-block align-items-center justify-content-between page-breadcrumb mb-3">
          <div className="my-auto mb-2">
            <h2 className="mb-1">Estimates</h2>
            <nav>
              <ol className="breadcrumb mb-0">
                <li className="breadcrumb-item">
                  <Link to="/admin-dashboard">
                    <i className="ti ti-smart-home"></i>
                  </Link>
                </li>
                <li className="breadcrumb-item">
                  <span className="text-muted">HR</span>
                </li>
                <li className="breadcrumb-item active">Estimates</li>
              </ol>
            </nav>
          </div>
        </div> */}

        {/* Premium Header Card with the Add button inside, matching lead list page */}
        <div className="card border-0 shadow-sm p-4 mb-4 bg-white" style={{ borderRadius: 12 }}>
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-3">
            <div>
              <h2 className="leads-header-title mb-1" style={{ fontSize: "1.4rem", fontWeight: "700", color: "#0f172a" }}>Estimates List</h2>
              <p className="leads-header-subtitle text-muted mb-0" style={{ fontSize: "0.9rem" }}>Add, view and manage all your estimates in one place.</p>
            </div>
            <div className="d-flex align-items-center gap-2">
              <Link
                to="/quotation"
                className="btn btn-primary d-flex align-items-center gap-2"
                style={{ backgroundColor: "#3b82f6", borderColor: "#3b82f6", fontWeight: "600", padding: "10px 20px", borderRadius: "10px" }}
              >
                <i className="ti ti-plus" />
                Add Estimates
              </Link>
            </div>
          </div>
        </div>

        {/* Search / Filter / Export controls bar */}
        <div className="card border-0 shadow-sm mb-4 bg-white" style={{ borderRadius: 12 }}>
          <div className="p-3 d-flex flex-wrap align-items-center justify-content-between gap-3">
            <div className="d-flex align-items-center gap-2 flex-grow-1" style={{ maxWidth: 340 }}>
              <div className="input-group">
                <span className="input-group-text bg-white border-end-0" style={{ borderRadius: "8px 0 0 8px" }}>
                  <i className="ti ti-search text-muted" />
                </span>
                <input
                  type="text"
                  className="form-control border-start-0"
                  style={{ borderRadius: "0 8px 8px 0" }}
                  placeholder="Search ID, client, company..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="d-flex align-items-center gap-2 flex-wrap">
              {/* Status Filter */}
              <div className="dropdown">
                <button className="btn btn-white border d-flex align-items-center gap-1" type="button" data-bs-toggle="dropdown">
                  <i className="ti ti-flag text-muted" />
                  Status: <span className="fw-medium">{statusFilter}</span>
                </button>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  {statusOptions.map((s) => (
                    <li key={s}>
                      <button
                        type="button"
                        className={`dropdown-item rounded-1 ${statusFilter === s ? "active bg-primary text-white" : ""}`}
                        onClick={() => setStatusFilter(s)}
                      >
                        {s}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Sort By */}
              <div className="dropdown">
                <button className="btn btn-white border d-flex align-items-center gap-1" type="button" data-bs-toggle="dropdown">
                  <i className="ti ti-arrows-sort text-muted" />
                  Sort:
                  <span className="fw-medium">
                    {sortBy === "Recent" && "Recently Added"}
                    {sortBy === "Ascending" && "Client (A-Z)"}
                    {sortBy === "Descending" && "Client (Z-A)"}
                    {sortBy === "AmountHigh" && "Amount (High-Low)"}
                    {sortBy === "AmountLow" && "Amount (Low-High)"}
                  </span>
                </button>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  {[
                    { key: "Recent", label: "Recently Added" },
                    { key: "Ascending", label: "Client (A-Z)" },
                    { key: "Descending", label: "Client (Z-A)" },
                    { key: "AmountHigh", label: "Amount (High to Low)" },
                    { key: "AmountLow", label: "Amount (Low to High)" },
                  ].map((option) => (
                    <li key={option.key}>
                      <button
                        type="button"
                        className={`dropdown-item rounded-1 ${sortBy === option.key ? "active bg-primary text-white" : ""}`}
                        onClick={() => setSortBy(option.key)}
                      >
                        {option.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Export */}
              <div className="dropdown">
                <button className="btn btn-white border d-flex align-items-center gap-1" type="button" data-bs-toggle="dropdown">
                  <i className="ti ti-download text-muted" />Export
                </button>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  <li>
                    <button type="button" className="dropdown-item rounded-1" onClick={() => exportEstimatesPdf(filteredRows, EXPORT_COLUMNS)}>
                      <i className="ti ti-file-type-pdf me-1 text-danger" />Export as PDF
                    </button>
                  </li>
                  <li>
                    <button type="button" className="dropdown-item rounded-1" onClick={() => exportEstimatesExcel(filteredRows, EXPORT_COLUMNS)}>
                      <i className="ti ti-file-type-xls me-1 text-success" />Export as Excel
                    </button>
                  </li>
                  <li><hr className="dropdown-divider" /></li>
                  <li>
                    <button type="button" className="dropdown-item rounded-1" onClick={() => setShowExportModal(true)}>
                      <i className="ti ti-columns me-1 text-primary" />Custom Column Export...
                    </button>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Bulk Actions Bar */}
        {selectedIds.length > 0 && (
          <div className="card border-0 shadow-sm mb-3" style={{ borderRadius: 12, backgroundColor: "#eff6ff", borderLeft: "4px solid #3b82f6" }}>
            <div className="p-3 d-flex flex-wrap align-items-center justify-content-between gap-3">
              <div className="d-flex align-items-center gap-2">
                <span className="badge bg-primary text-white py-2 px-3" style={{ fontSize: "0.85rem", fontWeight: "600" }}>
                  <i className="ti ti-check me-1" />
                  {selectedIds.length} {selectedIds.length === 1 ? "estimate" : "estimates"} selected
                </span>
              </div>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger bg-white d-flex align-items-center gap-1 fw-semibold shadow-sm"
                  style={{ borderRadius: "8px", padding: "6px 14px" }}
                  onClick={handleBulkDelete}
                >
                  <i className="ti ti-trash" />
                  Delete Selected
                </button>
                <div className="dropdown">
                  <button
                    className="btn btn-sm btn-outline-primary bg-white d-flex align-items-center gap-1 fw-semibold shadow-sm"
                    style={{ borderRadius: "8px", padding: "6px 14px" }}
                    type="button"
                    data-bs-toggle="dropdown"
                  >
                    <i className="ti ti-download" />
                    Export Selected
                  </button>
                  <ul className="dropdown-menu dropdown-menu-end p-2 shadow-sm" style={{ borderRadius: "10px" }}>
                    <li>
                      <button type="button" className="dropdown-item rounded-1 fs-13 py-2" onClick={handleBulkExportPdf}>
                        <i className="ti ti-file-type-pdf me-2 text-danger fs-16" />Export Selected as PDF
                      </button>
                    </li>
                    <li>
                      <button type="button" className="dropdown-item rounded-1 fs-13 py-2" onClick={handleBulkExportExcel}>
                        <i className="ti ti-file-type-xls me-2 text-success fs-16" />Export Selected as Excel
                      </button>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-link text-muted text-decoration-none fw-semibold"
                  onClick={() => setSelectedIds([])}
                >
                  Clear Selection
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Estimates Table List Wrapper matches Leads List style */}
        {loading ? (
          <div className="p-5 text-center bg-white shadow-sm" style={{ borderRadius: 12 }}>
            <LoadingSpinner />
          </div>
        ) : error ? (
          <div className="alert alert-danger m-3">{error}</div>
        ) : estimates.length === 0 ? (
          <div className="p-5 text-center text-muted bg-white shadow-sm" style={{ borderRadius: 12 }}>No estimates found.</div>
        ) : filteredRows.length === 0 ? (
          <div className="p-5 text-center text-muted bg-white shadow-sm" style={{ borderRadius: 12 }}>
            No estimates match your search/filters.
          </div>
        ) : (
          <div
            className="table-responsive leads-table-wrap border-0 shadow-sm mb-4 bg-white"
            style={{ overflowX: "auto", WebkitOverflowScrolling: "touch", touchAction: "pan-x", borderRadius: 12, minHeight: "260px" }}
          >
            <table className="table table-hover align-middle leads-table mb-0">
              <thead>
                <tr>
                  <th className="col-select" style={{ width: 36 }}>
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id="select-all"
                      checked={filteredRows.length > 0 && selectedIds.length === filteredRows.length}
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Estimate ID</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Client Name</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Company Name</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Estimate Date</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Expiry Date</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Amount</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Status</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((est) => (
                  <tr key={est.id} style={{ backgroundColor: selectedIds.includes(est.id) ? "#f1f5f9" : undefined }}>
                    <td className="col-select">
                      <input
                        className="form-check-input"
                        type="checkbox"
                        checked={selectedIds.includes(est.id)}
                        onChange={() => toggleSelectRow(est.id)}
                      />
                    </td>
                    <td style={{ fontSize: "0.9rem" }}>
                      <span className="text-info fw-medium">{est.quotationNumber || `EST-${est.id}`}</span>
                    </td>
                    <td style={{ fontSize: "0.9rem" }}>
                      <div>
                        <h6 className="fw-semibold mb-0" style={{ color: "#1e293b" }}>{est.clientName || "-"}</h6>
                        <span className="d-block text-muted fs-12">{est.clientEmail}</span>
                      </div>
                    </td>
                    <td style={{ fontSize: "0.9rem", color: "#475569" }}>{est.clientCompany || "-"}</td>
                    <td style={{ fontSize: "0.9rem", color: "#475569" }}>{formatDate(est.createdAt)}</td>
                    <td style={{ fontSize: "0.9rem", color: "#475569" }}>{formatDate(est.validityDate)}</td>
                    <td className="fw-semibold" style={{ fontSize: "0.9rem", color: "#1e293b" }}>
                      ₹{Number(est.grandTotal || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </td>
                    <td>
                      <span className={getStatusBadgeClass(est.status)}>
                        {est.status}
                      </span>
                    </td>
                    <td className="col-actions">
                      <div className="action-icon d-inline-flex gap-2">
                        <Link
                          to="#"
                          className="d-flex align-items-center justify-content-center"
                          style={{ width: 32, height: 32, borderRadius: "50%", border: "none", backgroundColor: "transparent", color: "#64748b" }}
                          onClick={(e) => {
                            e.preventDefault();
                            handleEdit(est);
                          }}
                        >
                          <i className="ti ti-edit" style={{ fontSize: "1.1rem" }}></i>
                        </Link>
                        <Link
                          to="#"
                          data-bs-toggle="modal"
                          data-bs-target="#delete_modal"
                          className="d-flex align-items-center justify-content-center text-danger"
                          style={{ width: 32, height: 32, borderRadius: "50%", border: "none", backgroundColor: "transparent" }}
                          onClick={() => handleDeleteClick(est)}
                        >
                          <i className="ti ti-trash" style={{ fontSize: "1.1rem" }}></i>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Modal */}
      <div className="modal fade" id="delete_modal">
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content">
            <div className="modal-body text-center">
              <span className="avatar avatar-xl bg-transparent-danger text-danger mb-3">
                <i className="ti ti-trash-x fs-36"></i>
              </span>
              <h4 className="mb-1">Confirm Delete</h4>
              <p className="mb-3">
                Are you sure you want to delete Estimate <strong>{selectedEstimate?.quotationNumber || `EST-${selectedEstimate?.id}`}</strong>? This action cannot be undone.
              </p>
              <div className="d-flex justify-content-center">
                <button type="button" className="btn btn-light me-3" data-bs-dismiss="modal">Cancel</button>
                <button type="button" className="btn btn-danger" onClick={confirmDelete} disabled={deleting}>
                  {deleting ? "Deleting..." : "Yes, Delete"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* /Delete Modal */}

      {/* Custom Column Export Modal */}
      {showExportModal && (
        <>
          <div className="modal fade show" style={{ display: "block" }} tabIndex="-1">
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content">
                <div className="modal-header">
                  <h4 className="modal-title fw-bold">Custom Column Export</h4>
                  <button type="button" className="btn-close" onClick={() => setShowExportModal(false)} />
                </div>
                <div className="modal-body">
                  <p className="text-muted fs-13 mb-3">Choose which columns to include, then export the current filtered list ({filteredRows.length} {filteredRows.length === 1 ? "row" : "rows"}).</p>

                  <div className="row mb-3">
                    {EXPORT_COLUMNS.map((col) => (
                      <div className="col-6 mb-2" key={col.key}>
                        <div className="form-check">
                          <input
                            className="form-check-input"
                            type="checkbox"
                            id={`export-col-${col.key}`}
                            checked={!!exportCols[col.key]}
                            onChange={() => toggleExportCol(col.key)}
                          />
                          <label className="form-check-label" htmlFor={`export-col-${col.key}`}>
                            {col.label}
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>

                  <label className="form-label fw-semibold">Format</label>
                  <div className="d-flex gap-3">
                    <div className="form-check">
                      <input className="form-check-input" type="radio" name="exportFormat" id="export-format-pdf" checked={exportFormat === "pdf"} onChange={() => setExportFormat("pdf")} />
                      <label className="form-check-label" htmlFor="export-format-pdf">PDF</label>
                    </div>
                    <div className="form-check">
                      <input className="form-check-input" type="radio" name="exportFormat" id="export-format-excel" checked={exportFormat === "excel"} onChange={() => setExportFormat("excel")} />
                      <label className="form-check-label" htmlFor="export-format-excel">Excel</label>
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-white border me-2" onClick={() => setShowExportModal(false)}>Cancel</button>
                  <button type="button" className="btn btn-primary" onClick={runCustomExport} disabled={activeExportColumns.length === 0}>
                    <i className="ti ti-download me-1" />Export
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" />
        </>
      )}
    </>
  );
};

export default EstimatesPage;
