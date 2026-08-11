import React, { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import { getExpenses, createExpense, updateExpense, deleteExpense } from "../../api/expensesApi";
import { useToast } from "../../components/system/ToastProvider";
import { extractApiErrorMessage } from "../../utils/errorMessage";

function formatExpenseDate(val) {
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
  { key: "name", label: "Expense Name", get: (e) => e.name || "-" },
  { key: "date", label: "Date", get: (e) => formatExpenseDate(e.date) },
  { key: "method", label: "Payment Method", get: (e) => e.method || "-" },
  { key: "amount", label: "Amount", get: (e) => Number(e.amount || 0).toFixed(2) },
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

function exportExpensesExcel(rows, columns) {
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
        <x:Name>Expenses</x:Name>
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

  downloadTextFile(`expenses-${Date.now()}.xls`, template, "application/vnd.ms-excel;charset=utf-8;");
}

function exportExpensesPdf(rows, columns) {
  const doc = new jsPDF({ orientation: columns.length > 5 ? "landscape" : "portrait", unit: "pt", format: "a4" });
  doc.setFontSize(14);
  doc.text("Expenses List", 40, 40);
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

  doc.save(`expenses-${Date.now()}.pdf`);
}

const ExpensesPage = () => {
  const { showSuccess, showError } = useToast();
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formData, setFormData] = useState({ name: "", date: "", amount: "", method: "Cash" });
  const [editExpense, setEditExpense] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState("All");
  const [sortBy, setSortBy] = useState("Recent");
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFormat, setExportFormat] = useState("pdf");
  const [exportCols, setExportCols] = useState(() =>
    Object.fromEntries(EXPORT_COLUMNS.map((c) => [c.key, true]))
  );

  const loadExpenses = async () => {
    setLoading(true);
    try {
      const data = await getExpenses();
      setExpenses(Array.isArray(data) ? data : []);
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to load expenses"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadExpenses();
  }, []);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.date || !formData.amount) {
      showError("Please fill all required fields");
      return;
    }
    try {
      const payload = {
        name: formData.name.trim(),
        date: formData.date.trim(),
        method: formData.method.trim(),
        amount: Math.abs(Number(formData.amount) || 0)
      };
      await createExpense(payload);
      showSuccess("Expense added successfully");
      setFormData({ name: "", date: "", amount: "", method: "Cash" });
      const closeBtn = document.querySelector("#add_expenses [data-bs-dismiss='modal']");
      if (closeBtn) closeBtn.click();
      await loadExpenses();
    } catch (err) {
      showError(extractApiErrorMessage(err, "Failed to add expense"));
    }
  };

  const handleEditClick = (exp) => {
    setEditExpense({ ...exp, amount: String(exp.amount) });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editExpense.name || !editExpense.date || !editExpense.amount) {
      showError("Please fill all required fields");
      return;
    }
    try {
      const payload = {
        name: editExpense.name.trim(),
        date: editExpense.date.trim(),
        method: editExpense.method.trim(),
        amount: Math.abs(Number(editExpense.amount) || 0)
      };
      await updateExpense(editExpense.id, payload);
      showSuccess("Expense updated successfully");
      const closeBtn = document.querySelector("#edit_expenses [data-bs-dismiss='modal']");
      if (closeBtn) closeBtn.click();
      await loadExpenses();
    } catch (err) {
      showError(extractApiErrorMessage(err, "Failed to update expense"));
    }
  };

  const handleDeleteClick = (exp) => {
    setEditExpense(exp);
  };

  const confirmDelete = async () => {
    if (!editExpense) return;
    try {
      await deleteExpense(editExpense.id);
      showSuccess("Expense deleted successfully");
      const closeBtn = document.querySelector("#delete_modal [data-bs-dismiss='modal']");
      if (closeBtn) closeBtn.click();
      await loadExpenses();
    } catch (err) {
      showError(extractApiErrorMessage(err, "Failed to delete expense"));
    }
  };

  const formatDate = (val) => {
    if (!val) return "-";
    return new Date(val).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const methodOptions = useMemo(() => {
    const set = new Set(expenses.map((e) => e.method).filter(Boolean));
    return ["All", ...Array.from(set).sort()];
  }, [expenses]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return expenses
      .filter((e) => {
        const nameStr = String(e.name || "").toLowerCase();
        const methodStr = String(e.method || "").toLowerCase();
        const matchesSearch = q === "" || nameStr.includes(q) || methodStr.includes(q);
        const matchesMethod = methodFilter === "All" || e.method === methodFilter;
        return matchesSearch && matchesMethod;
      })
      .sort((a, b) => {
        if (sortBy === "AmountHigh") return (Number(b.amount) || 0) - (Number(a.amount) || 0);
        if (sortBy === "AmountLow") return (Number(a.amount) || 0) - (Number(b.amount) || 0);
        if (sortBy === "Ascending") return String(a.name || "").localeCompare(String(b.name || ""));
        if (sortBy === "Descending") return String(b.name || "").localeCompare(String(a.name || ""));
        return new Date(b.date || 0) - new Date(a.date || 0); // Recent (default)
      });
  }, [expenses, searchQuery, methodFilter, sortBy]);

  const toggleExportCol = (key) => {
    setExportCols((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const activeExportColumns = EXPORT_COLUMNS.filter((c) => exportCols[c.key]);

  const runCustomExport = () => {
    if (activeExportColumns.length === 0) return;
    if (exportFormat === "excel") {
      exportExpensesExcel(filteredRows, activeExportColumns);
    } else {
      exportExpensesPdf(filteredRows, activeExportColumns);
    }
    setShowExportModal(false);
  };

  return (
    <>
      <div className="content">
        {/* Breadcrumb section matching standard UI */}
        <div className="d-md-flex d-block align-items-center justify-content-between page-breadcrumb mb-3">
          <div className="my-auto mb-2">
            <h2 className="mb-1">Expenses</h2>
            <nav>
              <ol className="breadcrumb mb-0">
                <li className="breadcrumb-item">
                  <Link to="/admin-dashboard">
                    <i className="ti ti-smart-home"></i>
                  </Link>
                </li>
                <li className="breadcrumb-item">
                  <span className="text-muted">Application</span>
                </li>
                <li className="breadcrumb-item active">Expenses</li>
              </ol>
            </nav>
          </div>
        </div>

        {/* Expenses List Header Card */}
        <div className="card border-0 shadow-sm p-4 mb-4 bg-white" style={{ borderRadius: 12 }}>
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-3">
            <div>
              <h2 className="leads-header-title mb-1" style={{ fontSize: "1.4rem", fontWeight: "700", color: "#0f172a" }}>Expenses List</h2>
              <p className="leads-header-subtitle text-muted mb-0" style={{ fontSize: "0.9rem" }}>Add, view and manage all business operation expenditures.</p>
            </div>
            <div className="d-flex align-items-center gap-2">
              <Link
                to="#"
                data-bs-toggle="modal"
                data-bs-target="#add_expenses"
                className="btn btn-primary d-flex align-items-center gap-2"
                style={{ backgroundColor: "#3b82f6", borderColor: "#3b82f6", fontWeight: "600", padding: "10px 20px", borderRadius: "10px" }}
              >
                <i className="ti ti-plus" />
                Add Expenses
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
                  placeholder="Search name, method..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="d-flex align-items-center gap-2 flex-wrap">
              {/* Payment Method Filter */}
              <div className="dropdown">
                <button className="btn btn-white border d-flex align-items-center gap-1" type="button" data-bs-toggle="dropdown">
                  <i className="ti ti-credit-card text-muted" />
                  Method: <span className="fw-medium">{methodFilter}</span>
                </button>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  {methodOptions.map((m) => (
                    <li key={m}>
                      <button
                        type="button"
                        className={`dropdown-item rounded-1 ${methodFilter === m ? "active bg-primary text-white" : ""}`}
                        onClick={() => setMethodFilter(m)}
                      >
                        {m}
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
                    {sortBy === "Ascending" && "Name (A-Z)"}
                    {sortBy === "Descending" && "Name (Z-A)"}
                    {sortBy === "AmountHigh" && "Amount (High-Low)"}
                    {sortBy === "AmountLow" && "Amount (Low-High)"}
                  </span>
                </button>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  {[
                    { key: "Recent", label: "Recently Added" },
                    { key: "Ascending", label: "Name (A-Z)" },
                    { key: "Descending", label: "Name (Z-A)" },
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
                    <button type="button" className="dropdown-item rounded-1" onClick={() => exportExpensesPdf(filteredRows, EXPORT_COLUMNS)}>
                      <i className="ti ti-file-type-pdf me-1 text-danger" />Export as PDF
                    </button>
                  </li>
                  <li>
                    <button type="button" className="dropdown-item rounded-1" onClick={() => exportExpensesExcel(filteredRows, EXPORT_COLUMNS)}>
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

        {/* List UI wrapper matching Lead list page */}
        {loading ? (
          <div className="p-5 text-center bg-white shadow-sm" style={{ borderRadius: 12 }}>
            <LoadingSpinner />
          </div>
        ) : expenses.length === 0 ? (
          <div className="p-5 text-center text-muted bg-white shadow-sm" style={{ borderRadius: 12 }}>No expenses found.</div>
        ) : filteredRows.length === 0 ? (
          <div className="p-5 text-center text-muted bg-white shadow-sm" style={{ borderRadius: 12 }}>
            No expenses match your search/filters.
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
                    <input className="form-check-input" type="checkbox" id="select-all" />
                  </th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Expense Name</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Date</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Payment Method</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Amount</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((exp) => (
                  <tr key={exp.id}>
                    <td className="col-select">
                      <input className="form-check-input" type="checkbox" />
                    </td>
                    <td style={{ fontSize: "0.9rem", color: "#1e293b", fontWeight: "500" }}>{exp.name}</td>
                    <td style={{ fontSize: "0.9rem", color: "#475569" }}>{formatDate(exp.date)}</td>
                    <td style={{ fontSize: "0.9rem", color: "#475569" }}>
                      <span className="badge bg-light text-dark">{exp.method}</span>
                    </td>
                    <td className="fw-semibold text-danger" style={{ fontSize: "0.9rem" }}>
                      ₹{Number(exp.amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </td>
                    <td className="col-actions">
                      <div className="action-icon d-inline-flex gap-2">
                        <Link
                          to="#"
                          className="d-flex align-items-center justify-content-center"
                          style={{ width: 32, height: 32, borderRadius: "50%", border: "none", backgroundColor: "transparent", color: "#64748b" }}
                          data-bs-toggle="modal"
                          data-bs-target="#edit_expenses"
                          onClick={() => handleEditClick(exp)}
                        >
                          <i className="ti ti-edit" style={{ fontSize: "1.1rem" }}></i>
                        </Link>
                        <Link
                          to="#"
                          data-bs-toggle="modal"
                          data-bs-target="#delete_modal"
                          className="d-flex align-items-center justify-content-center text-danger"
                          style={{ width: 32, height: 32, borderRadius: "50%", border: "none", backgroundColor: "transparent" }}
                          onClick={() => handleDeleteClick(exp)}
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

      {/* Add Expense Modal */}
      <div className="modal fade" id="add_expenses">
        <div className="modal-dialog modal-dialog-centered modal-md">
          <div className="modal-content">
            <div className="modal-header">
              <h4 className="modal-title">Add Expenses</h4>
              <button type="button" className="btn-close custom-btn-close" data-bs-dismiss="modal" aria-label="Close">
                <i className="ti ti-x"></i>
              </button>
            </div>
            <form onSubmit={handleAddSubmit}>
              <div className="modal-body pb-0">
                <div className="row">
                  <div className="col-md-12 mb-3">
                    <label className="form-label">Expense Name</label>
                    <input
                      type="text"
                      className="form-control"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </div>
                  <div className="col-md-12 mb-3">
                    <label className="form-label">Date</label>
                    <input
                      type="date"
                      className="form-control"
                      value={formData.date}
                      onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    />
                  </div>
                  <div className="col-md-12 mb-3">
                    <label className="form-label">Amount</label>
                    <input
                      type="number"
                      min="0"
                      className="form-control"
                      value={formData.amount}
                      onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    />
                  </div>
                  <div className="col-md-12 mb-3">
                    <label className="form-label">Payment Method</label>
                    <select
                      className="form-select"
                      value={formData.method}
                      onChange={(e) => setFormData({ ...formData, method: e.target.value })}
                    >
                      <option value="Cash">Cash</option>
                      <option value="Cheque">Cheque</option>
                      <option value="Online">Online</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-white border me-2" data-bs-dismiss="modal">Cancel</button>
                <button type="submit" className="btn btn-primary">Add Expenses</button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Edit Expense Modal */}
      <div className="modal fade" id="edit_expenses">
        <div className="modal-dialog modal-dialog-centered modal-md">
          <div className="modal-content">
            <div className="modal-header">
              <h4 className="modal-title">Edit Expenses</h4>
              <button type="button" className="btn-close custom-btn-close" data-bs-dismiss="modal" aria-label="Close">
                <i className="ti ti-x"></i>
              </button>
            </div>
            {editExpense && (
              <form onSubmit={handleEditSubmit}>
                <div className="modal-body pb-0">
                  <div className="row">
                    <div className="col-md-12 mb-3">
                      <label className="form-label">Expense Name</label>
                      <input
                        type="text"
                        className="form-control"
                        value={editExpense.name}
                        onChange={(e) => setEditExpense({ ...editExpense, name: e.target.value })}
                      />
                    </div>
                    <div className="col-md-12 mb-3">
                      <label className="form-label">Date</label>
                      <input
                        type="date"
                        className="form-control"
                        value={editExpense.date}
                        onChange={(e) => setEditExpense({ ...editExpense, date: e.target.value })}
                      />
                    </div>
                    <div className="col-md-12 mb-3">
                      <label className="form-label">Amount</label>
                      <input
                        type="number"
                        min="0"
                        className="form-control"
                        value={editExpense.amount}
                        onChange={(e) => setEditExpense({ ...editExpense, amount: e.target.value })}
                      />
                    </div>
                    <div className="col-md-12 mb-3">
                      <label className="form-label">Payment Method</label>
                      <select
                        className="form-select"
                        value={editExpense.method}
                        onChange={(e) => setEditExpense({ ...editExpense, method: e.target.value })}
                      >
                        <option value="Cash">Cash</option>
                        <option value="Cheque">Cheque</option>
                        <option value="Online">Online</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-white border me-2" data-bs-dismiss="modal">Cancel</button>
                  <button type="submit" className="btn btn-primary">Save Changes</button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <div className="modal fade" id="delete_modal">
        <div className="modal-dialog modal-dialog-centered">
          <div className="modal-content">
            <div className="modal-body text-center">
              <span className="avatar avatar-xl bg-transparent-danger text-danger mb-3">
                <i className="ti ti-trash-x fs-36"></i>
              </span>
              <h4 className="mb-1">Confirm Delete</h4>
              <p className="mb-3">Are you sure you want to delete this expense record? This action cannot be undone.</p>
              <div className="d-flex justify-content-center">
                <button type="button" className="btn btn-light me-3" data-bs-dismiss="modal">Cancel</button>
                <button type="button" className="btn btn-danger" onClick={confirmDelete}>Yes, Delete</button>
              </div>
            </div>
          </div>
        </div>
      </div>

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

export default ExpensesPage;
