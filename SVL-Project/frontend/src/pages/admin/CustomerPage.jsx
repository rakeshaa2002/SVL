import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence } from "motion/react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import CustomerWizardModal from "../../components/admin/CustomerWizardModal";
import { useCreateCustomerWizard } from "../../hooks/useCreateCustomerWizard";
import { getUsers, createUser, deleteUser } from "../../api/userAdminApi";
import { useToast } from "../../components/system/ToastProvider";
import { extractApiErrorMessage } from "../../utils/errorMessage";
import PageSizeSelector from "../../components/admin/PageSizeSelector";
import { validatePhoneNumber } from "../../utils/phoneUtils";
import api from "../../utils/api";

const EXPORT_COLUMNS = [
  { key: "customerId", label: "Customer ID", get: (r) => r.customerId || "-" },
  { key: "companyName", label: "Company Name", get: (r) => r.companyName || "-" },
  { key: "contactPerson", label: "Contact Person", get: (r) => r.contactPerson || "-" },
  { key: "emailAddress", label: "Email", get: (r) => r.emailAddress || "-" },
  { key: "mobileNumber", label: "Phone", get: (r) => r.mobileNumber || "-" },
  { key: "gstNumber", label: "GST Number", get: (r) => r.gstNumber || "-" },
  { key: "businessType", label: "Business Type", get: (r) => r.businessType || "-" },
  { key: "billingAddress", label: "Billing Address", get: (r) => r.billingAddress || "-" },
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

function exportCustomersExcel(rows, columns) {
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
        <x:Name>Customers</x:Name>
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

  downloadTextFile(`customers-${Date.now()}.xls`, template, "application/vnd.ms-excel;charset=utf-8;");
}

function exportCustomersPdf(rows, columns) {
  const doc = new jsPDF({ orientation: columns.length > 5 ? "landscape" : "portrait", unit: "pt", format: "a4" });
  doc.setFontSize(14);
  doc.text("Customers List", 40, 40);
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

  doc.save(`customers-${Date.now()}.pdf`);
}

export default function CustomerPage() {
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);

  // Search & Pagination states
  const [searchText, setSearchText] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [sortOrder, setSortOrder] = useState("id-desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFormat, setExportFormat] = useState("pdf");
  const [exportCols, setExportCols] = useState(() =>
    Object.fromEntries(EXPORT_COLUMNS.map((c) => [c.key, true]))
  );

  const {
    form,
    setForm,
    wizardStep,
    showModal,
    openModal,
    closeModal,
    nextStep,
    prevStep,
    resetForm,
  } = useCreateCustomerWizard();

  const load = async () => {
    setLoading(true);
    try {
      const response = await api.get("/api/v1/customers");
      setRows(Array.isArray(response.data) ? response.data : []);
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to load customers"));
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  // Reset page when search or filters change
  useEffect(() => {
    setPage(1);
  }, [searchText, typeFilter, sortOrder]);

  const availableTypes = useMemo(() => {
    const types = new Set();
    rows.forEach((r) => {
      if (r.businessType && r.businessType.trim()) {
        types.add(r.businessType.trim());
      }
    });
    return Array.from(types).sort();
  }, [rows]);

  const filteredRows = useMemo(() => {
    let list = [...rows];

    if (typeFilter !== "All") {
      list = list.filter((r) => (r.businessType || "").trim() === typeFilter);
    }

    const term = searchText.toLowerCase().trim();
    if (term) {
      list = list.filter((r) => {
        const company = String(r.companyName || "").toLowerCase();
        const contact = String(r.contactPerson || "").toLowerCase();
        const email = String(r.emailAddress || "").toLowerCase();
        const custId = String(r.customerId || "").toLowerCase();
        return company.includes(term) || contact.includes(term) || email.includes(term) || custId.includes(term);
      });
    }

    list.sort((a, b) => {
      if (sortOrder === "id-desc") return (b.id || 0) - (a.id || 0);
      if (sortOrder === "id-asc") return (a.id || 0) - (b.id || 0);
      if (sortOrder === "company-asc") return String(a.companyName || "").localeCompare(String(b.companyName || ""));
      if (sortOrder === "company-desc") return String(b.companyName || "").localeCompare(String(a.companyName || ""));
      if (sortOrder === "type-asc") return String(a.businessType || "").localeCompare(String(b.businessType || ""));
      return 0;
    });

    return list;
  }, [rows, typeFilter, searchText, sortOrder]);

  const handleResetFilters = () => {
    setSearchText("");
    setTypeFilter("All");
    setSortOrder("id-desc");
    setPage(1);
  };

  const isFiltered = searchText !== "" || typeFilter !== "All" || sortOrder !== "id-desc";

  const totalPages = Math.ceil(filteredRows.length / pageSize);
  const pagedRows = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, page, pageSize]);

  const toggleExportCol = (key) => {
    setExportCols((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const activeExportColumns = EXPORT_COLUMNS.filter((c) => exportCols[c.key]);

  const runCustomExport = () => {
    if (activeExportColumns.length === 0) return;
    if (exportFormat === "excel") {
      exportCustomersExcel(filteredRows, activeExportColumns);
    } else {
      exportCustomersPdf(filteredRows, activeExportColumns);
    }
    setShowExportModal(false);
  };

  const handleSave = async (e) => {
    e?.preventDefault?.();

    if (!form.firstName.trim()) {
      showError("First Name is required");
      return;
    }
    if (!form.lastName.trim()) {
      showError("Last Name is required");
      return;
    }
    if (!form.email.trim()) {
      showError("Email is required");
      return;
    }

    const phoneError = validatePhoneNumber(form.phone, form.countryCode);
    if (phoneError) {
      showError(phoneError);
      return;
    }

    setSaving(true);
    try {
      const fullName = `${form.firstName.trim()} ${form.lastName.trim()}`.trim();

      // Create the customer record first — this list reads from /api/v1/customers, so
      // without it the new customer never appears here regardless of the login account.
      await api.post("/api/v1/customers", {
        companyName: fullName,
        contactPerson: fullName,
        emailAddress: form.email.trim(),
        mobileNumber: `${form.countryCode || ""}${form.phone || ""}`.trim(),
      });

      // The portal login is secondary: if it fails the customer still exists, so say
      // so plainly rather than reporting a blanket failure for a partial success.
      let loginError = "";
      try {
        await createUser({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          username: form.email.trim(),
          email: form.email.trim(),
          password: form.password || "Customer@123", // fallback password
          confirmPassword: form.password || "Customer@123",
          role: "CUSTOMER",
        });
      } catch (loginErr) {
        loginError = extractApiErrorMessage(loginErr, "portal login could not be created");
      }

      // An account already existing for this email is the expected outcome, not a
      // failure — the customer has a working login either way, so don't alarm the user.
      // Be explicit that the password typed here was NOT applied to that existing
      // account, otherwise the admin hands the customer a password that won't work.
      const loginAlreadyExisted = /already exists|already registered|duplicate/i.test(loginError);
      const loginId = form.email.trim();
      if (!loginError) {
        showSuccess(`Customer created. They sign in with ${loginId}.`);
      } else if (loginAlreadyExisted) {
        showSuccess(
          `Customer saved. A login already existed for ${loginId}, so its existing password was kept — the password entered here was not applied.`,
        );
      } else {
        showError(`Customer saved, but ${loginError}`);
      }
      closeModal();
      await load();
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to create customer"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete?.id) return;
    setSaving(true);
    try {
      await api.delete(`/api/v1/customers/${pendingDelete.id}`);
      showSuccess("Customer deleted successfully");
      setPendingDelete(null);
      await load();
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to delete customer"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="container-fluid content">
      <div className="card border-0 shadow-sm p-4 mb-4 bg-white" style={{ borderRadius: 12 }}>
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-3">
          <div>
            <h2 className="leads-header-title mb-1" style={{ fontSize: "1.4rem", fontWeight: "700", color: "#0f172a" }}>Customers</h2>
            <p className="leads-header-subtitle text-muted mb-0" style={{ fontSize: "0.9rem" }}>
              Manage customer accounts, track registration info, and configure access settings.
            </p>
          </div>
          <button
            className="btn btn-primary d-flex align-items-center gap-2"
            style={{ backgroundColor: "#3b82f6", borderColor: "#3b82f6", fontWeight: "600", padding: "10px 20px", borderRadius: "10px" }}
            onClick={openModal}
          >
            <i className="ti ti-plus" />
            Add Customer
          </button>
        </div>
      </div>

      <div className="card table-list-card border-0 shadow-sm" style={{ borderRadius: 12 }}>
        <div className="card-body">
          {/* Controls Bar */}
          <div className="leads-controls-bar d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
            <div className="d-flex flex-wrap align-items-center gap-2 flex-grow-1">
              <div className="position-relative" style={{ width: "100%", maxWidth: 300 }}>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search customers..."
                  style={{ height: 42, borderRadius: 10, paddingLeft: 38, fontSize: "0.9rem", backgroundColor: "#fff", borderColor: "#dee2e6" }}
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                />
                <i className="ti ti-search position-absolute text-muted" style={{ left: 14, top: "50%", transform: "translateY(-50%)", fontSize: "1.1rem", pointerEvents: "none" }} />
              </div>

              {availableTypes.length > 0 && (
                <div className="d-flex align-items-center gap-1">
                  <span className="text-muted small fw-semibold">Type:</span>
                  <select
                    className="form-select form-select-sm"
                    style={{ width: "auto", minWidth: 130, height: 42, borderRadius: 10, borderColor: "#dee2e6" }}
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                  >
                    <option value="All">All Types</option>
                    {availableTypes.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="d-flex align-items-center gap-1">
                <span className="text-muted small fw-semibold">Sort:</span>
                <select
                  className="form-select form-select-sm"
                  style={{ width: "auto", minWidth: 160, height: 42, borderRadius: 10, borderColor: "#dee2e6" }}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                >
                  <option value="id-desc">ID (Newest First)</option>
                  <option value="id-asc">ID (Oldest First)</option>
                  <option value="company-asc">Company Name (A-Z)</option>
                  <option value="company-desc">Company Name (Z-A)</option>
                  <option value="type-asc">Business Type</option>
                </select>
              </div>

              {isFiltered && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger d-flex align-items-center gap-1"
                  style={{ height: 42, borderRadius: 10, padding: "0 14px", fontWeight: "500" }}
                  onClick={handleResetFilters}
                  title="Reset filters"
                >
                  <i className="ti ti-x" /> Reset
                </button>
              )}
            </div>

            <div className="dropdown">
              <button className="btn btn-white border d-flex align-items-center gap-1" type="button" data-bs-toggle="dropdown" style={{ height: 42, borderRadius: 10, padding: "0 16px", fontWeight: "500" }}>
                <i className="ti ti-download text-muted" />Export
              </button>
              <ul className="dropdown-menu dropdown-menu-end p-2">
                <li>
                  <button type="button" className="dropdown-item rounded-1" onClick={() => exportCustomersPdf(filteredRows, EXPORT_COLUMNS)}>
                    <i className="ti ti-file-type-pdf me-1 text-danger" />Export as PDF
                  </button>
                </li>
                <li>
                  <button type="button" className="dropdown-item rounded-1" onClick={() => exportCustomersExcel(filteredRows, EXPORT_COLUMNS)}>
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

          <div className="table-responsive leads-table-wrap border-0 shadow-sm mb-4" style={{ borderRadius: 12 }}>
            <table className="table table-hover align-middle leads-table mb-0">
              <thead>
                <tr>
                  <th className="text-muted" style={{ width: 60, fontWeight: "600", fontSize: "0.85rem" }}>#</th>
                  <th className="text-muted" style={{ width: 140, fontWeight: "600", fontSize: "0.85rem" }}>Customer ID</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Company / Contact</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Email & Phone</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>GST & Type</th>
                  <th className="text-muted" style={{ fontWeight: "600", fontSize: "0.85rem" }}>Billing Address</th>
                  <th className="text-muted" style={{ width: 120, fontWeight: "600", fontSize: "0.85rem" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} className="text-center py-4 text-muted">Loading...</td>
                  </tr>
                ) : pagedRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-4 text-muted">No records found</td>
                  </tr>
                ) : (
                  pagedRows.map((r, i) => (
                    <tr key={r.id}>
                      <td className="fw-semibold" style={{ color: "#1e293b", fontSize: "0.9rem" }}>{(page - 1) * pageSize + i + 1}</td>
                      <td className="fw-semibold text-primary" style={{ fontSize: "0.9rem" }}>
                        {r.customerId || "-"}
                      </td>
                      <td className="fw-semibold" style={{ color: "#0f172a", fontSize: "0.9rem" }}>
                        <div>{r.companyName || "-"}</div>
                        <span className="text-muted small fw-normal">{r.contactPerson || "-"}</span>
                      </td>
                      <td style={{ color: "#475569", fontSize: "0.9rem" }}>
                        <div>{r.emailAddress || "-"}</div>
                        <div className="text-muted small">{r.mobileNumber || "-"}</div>
                      </td>
                      <td style={{ color: "#475569", fontSize: "0.85rem" }}>
                        <div>{r.gstNumber || "-"}</div>
                        <span className="badge bg-light text-dark border">{r.businessType || "-"}</span>
                      </td>
                      <td style={{ color: "#475569", fontSize: "0.85rem", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {r.billingAddress || "-"}
                      </td>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          <button
                            className="btn btn-sm btn-outline-primary"
                            style={{ borderRadius: 8, fontWeight: "600" }}
                            onClick={() => navigate("/quotation", { state: { prefillCustomer: r } })}
                          >
                            Create Quotation
                          </button>
                          <button
                            className="btn btn-sm btn-outline-danger"
                            style={{ borderRadius: 8 }}
                            onClick={() => setPendingDelete(r)}
                          >
                            <i className="ti ti-trash" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {filteredRows.length > 0 && (
            <div className="leads-pagination-footer d-flex flex-wrap align-items-center justify-content-between gap-3 mt-4 pt-3 border-top">
              <span className="entries-info text-muted small">
                Showing {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, filteredRows.length)} of {filteredRows.length} entries
              </span>

              <div className="pagination-numbers-container d-flex align-items-center gap-1">
                <button
                  type="button"
                  className="btn-pagination-arrow btn btn-sm btn-light border-0 d-flex align-items-center justify-content-center"
                  style={{ width: 32, height: 32, borderRadius: 6 }}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                >
                  <i className="ti ti-chevron-left" />
                </button>

                {(() => {
                  const buttons = [];
                  const maxVisible = 5;
                  let startPage = Math.max(1, page - 2);
                  let endPage = Math.min(totalPages, startPage + maxVisible - 1);
                  if (maxVisible - 1 > endPage - startPage) {
                    startPage = Math.max(1, endPage - maxVisible + 1);
                  }

                  if (startPage > 1) {
                    buttons.push(
                      <button
                        key={1}
                        className={`btn-pagination-num btn btn-sm border-0 ${page === 1 ? 'btn-primary text-white' : 'btn-light'}`}
                        style={{ width: 32, height: 32, borderRadius: 6, fontWeight: "500", backgroundColor: page === 1 ? "#3b82f6" : undefined }}
                        onClick={() => setPage(1)}
                      >
                        1
                      </button>
                    );
                    if (startPage > 2) {
                      buttons.push(<span key="dots-start" className="pagination-dots px-1 text-muted">...</span>);
                    }
                  }

                  for (let i = startPage; endPage >= i; i++) {
                    buttons.push(
                      <button
                        key={i}
                        className={`btn-pagination-num btn btn-sm border-0 ${page === i ? 'btn-primary text-white' : 'btn-light'}`}
                        style={{ width: 32, height: 32, borderRadius: 6, fontWeight: "500", backgroundColor: page === i ? "#3b82f6" : undefined }}
                        onClick={() => setPage(i)}
                      >
                        {i}
                      </button>
                    );
                  }

                  if (totalPages > endPage) {
                    if (totalPages - 1 > endPage) {
                      buttons.push(<span key="dots-end" className="pagination-dots px-1 text-muted">...</span>);
                    }
                    buttons.push(
                      <button
                        key={totalPages}
                        className={`btn-pagination-num btn btn-sm border-0 ${page === totalPages ? 'btn-primary text-white' : 'btn-light'}`}
                        style={{ width: 32, height: 32, borderRadius: 6, fontWeight: "500", backgroundColor: page === totalPages ? "#3b82f6" : undefined }}
                        onClick={() => setPage(totalPages)}
                      >
                        {totalPages}
                      </button>
                    );
                  }

                  return buttons;
                })()}

                <button
                  type="button"
                  className="btn-pagination-arrow btn btn-sm btn-light border-0 d-flex align-items-center justify-content-center"
                  style={{ width: 32, height: 32, borderRadius: 6 }}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                >
                  <i className="ti ti-chevron-right" />
                </button>
              </div>

              <PageSizeSelector
                pageSize={pageSize}
                setPageSize={setPageSize}
                setPage={setPage}
              />
            </div>
          )}
        </div>
      </div>

      {/* Customer Creation Modal */}
      <AnimatePresence>
        {showModal && (
          <CustomerWizardModal
            wizardStep={wizardStep}
            form={form}
            setForm={setForm}
            onNext={nextStep}
            onPrev={prevStep}
            onSubmit={handleSave}
            onClose={closeModal}
            saving={saving}
          />
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      {pendingDelete && (
        <>
          <div
            className="modal fade show"
            style={{ display: "block", zIndex: 1060 }}
            tabIndex="-1"
          >
            <div className="modal-dialog modal-dialog-centered modal-sm">
              <div className="modal-content border-0 shadow-lg" style={{ borderRadius: 14 }}>
                <div className="modal-header bg-light">
                  <h5 className="modal-title fw-bold" style={{ color: "#334155" }}>Delete Customer</h5>
                  <button
                    className="btn-close"
                    onClick={() => setPendingDelete(null)}
                  />
                </div>
                <div className="modal-body p-4 text-center">
                  <i className="ti ti-alert-triangle text-danger mb-3" style={{ fontSize: "2rem" }}></i>
                  <p className="mb-0">
                    Are you sure you want to delete customer <strong>{pendingDelete.companyName || pendingDelete.contactPerson}</strong>?
                  </p>
                </div>
                <div className="modal-footer border-0 p-3 bg-light d-flex justify-content-center">
                  <button
                    className="btn btn-light px-3"
                    style={{ borderRadius: 8, fontWeight: "600" }}
                    onClick={() => setPendingDelete(null)}
                    disabled={saving}
                  >
                    Cancel
                  </button>
                  <button
                    className="btn btn-danger px-3"
                    style={{ borderRadius: 8, fontWeight: "600" }}
                    onClick={handleDelete}
                    disabled={saving}
                  >
                    {saving ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" style={{ zIndex: 1040 }} />
        </>
      )}
    </div>
  );
}
