import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import { useToast } from "../../components/system/ToastProvider";
import { extractApiErrorMessage } from "../../utils/errorMessage";
import {
  getPaymentAccounts,
  createPaymentAccount,
  updatePaymentAccount,
  deletePaymentAccount
} from "../../api/paymentAccountsApi";

const EMPTY_FORM = {
  accountType: "BANK",
  displayName: "",
  upiId: "",
  accountName: "",
  accountNumber: "",
  ifscCode: "",
  bankName: "",
  branch: "",
  notes: "",
  active: true,
  sortOrder: 0
};

export default function PaymentAccountsPage() {
  const { showSuccess, showError } = useToast();
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    loadAccounts();
  }, []);

  const loadAccounts = async () => {
    setLoading(true);
    try {
      setAccounts(await getPaymentAccounts());
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to load payment accounts"));
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setForm({ ...EMPTY_FORM, sortOrder: accounts.length });
    setEditingId(null);
    setShowForm(true);
  };

  const openEdit = (account) => {
    setForm({
      accountType: account.accountType || "BANK",
      displayName: account.displayName || "",
      upiId: account.upiId || "",
      accountName: account.accountName || "",
      accountNumber: account.accountNumber || "",
      ifscCode: account.ifscCode || "",
      bankName: account.bankName || "",
      branch: account.branch || "",
      notes: account.notes || "",
      active: account.active !== false,
      sortOrder: account.sortOrder || 0
    });
    setEditingId(account.id);
    setShowForm(true);
  };

  const setField = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await updatePaymentAccount(editingId, form);
        showSuccess("Payment account updated");
      } else {
        await createPaymentAccount(form);
        showSuccess("Payment account added");
      }
      setShowForm(false);
      setEditingId(null);
      loadAccounts();
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to save payment account"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setDeletingId(null);
    try {
      await deletePaymentAccount(id);
      showSuccess("Payment account removed");
      loadAccounts();
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to remove payment account"));
    }
  };

  const toggleActive = async (account) => {
    try {
      await updatePaymentAccount(account.id, { ...account, active: !account.active });
      loadAccounts();
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to update payment account"));
    }
  };

  const isUpi = form.accountType === "UPI";

  return (
    <div className="content">
      <div className="card border-0 shadow-sm p-4 mb-4 bg-white" style={{ borderRadius: 12 }}>
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-3">
          <div>
            <h2 className="mb-1" style={{ fontSize: "1.4rem", fontWeight: 700, color: "#0f172a" }}>Payment Accounts</h2>
            <nav className="mb-0">
              <ol className="breadcrumb mb-0" style={{ fontSize: "0.9rem" }}>
                <li className="breadcrumb-item">
                  <Link to="/admin-dashboard" style={{ color: "#64748b", textDecoration: "none" }}>
                    <i className="ti ti-smart-home"></i>
                  </Link>
                </li>
                <li className="breadcrumb-item active" style={{ color: "#0f172a", fontWeight: 500 }}>Payment Accounts</li>
              </ol>
            </nav>
          </div>
          <button
            type="button"
            className="btn btn-primary d-flex align-items-center gap-2"
            onClick={openCreate}
            style={{ fontWeight: 600, padding: "10px 20px", borderRadius: 10 }}
          >
            <i className="ti ti-plus" /> Add Account
          </button>
        </div>
        <p className="text-muted small mb-0 mt-3">
          Active accounts are offered to customers on the payment link page, in this order.
        </p>
      </div>

      {showForm && (
        <div className="card border-0 shadow-sm mb-4" style={{ borderRadius: 12 }}>
          <div className="card-body p-4">
            <h5 className="fw-bold mb-3">{editingId ? "Edit Account" : "Add Account"}</h5>
            <form onSubmit={handleSave}>
              <div className="row g-3">
                <div className="col-sm-4">
                  <label className="form-label fw-semibold">Type</label>
                  <select
                    className="form-select"
                    value={form.accountType}
                    onChange={(e) => setField("accountType", e.target.value)}
                  >
                    <option value="BANK">Bank Account</option>
                    <option value="UPI">UPI</option>
                  </select>
                </div>
                <div className="col-sm-8">
                  <label className="form-label fw-semibold">Label shown to the customer</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder={isUpi ? "e.g. Company UPI" : "e.g. HDFC Current Account"}
                    value={form.displayName}
                    onChange={(e) => setField("displayName", e.target.value)}
                  />
                </div>

                {isUpi ? (
                  <>
                    <div className="col-sm-6">
                      <label className="form-label fw-semibold">UPI ID <span className="text-danger">*</span></label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="name@bank"
                        required
                        value={form.upiId}
                        onChange={(e) => setField("upiId", e.target.value)}
                      />
                    </div>
                    <div className="col-sm-6">
                      <label className="form-label fw-semibold">Payee Name</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Name registered on the UPI ID"
                        value={form.accountName}
                        onChange={(e) => setField("accountName", e.target.value)}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="col-sm-6">
                      <label className="form-label fw-semibold">Account Name</label>
                      <input
                        type="text"
                        className="form-control"
                        value={form.accountName}
                        onChange={(e) => setField("accountName", e.target.value)}
                      />
                    </div>
                    <div className="col-sm-6">
                      <label className="form-label fw-semibold">Account Number <span className="text-danger">*</span></label>
                      <input
                        type="text"
                        className="form-control"
                        required
                        value={form.accountNumber}
                        onChange={(e) => setField("accountNumber", e.target.value)}
                      />
                    </div>
                    <div className="col-sm-4">
                      <label className="form-label fw-semibold">IFSC Code <span className="text-danger">*</span></label>
                      <input
                        type="text"
                        className="form-control"
                        required
                        value={form.ifscCode}
                        onChange={(e) => setField("ifscCode", e.target.value.toUpperCase())}
                      />
                    </div>
                    <div className="col-sm-4">
                      <label className="form-label fw-semibold">Bank</label>
                      <input
                        type="text"
                        className="form-control"
                        value={form.bankName}
                        onChange={(e) => setField("bankName", e.target.value)}
                      />
                    </div>
                    <div className="col-sm-4">
                      <label className="form-label fw-semibold">Branch</label>
                      <input
                        type="text"
                        className="form-control"
                        value={form.branch}
                        onChange={(e) => setField("branch", e.target.value)}
                      />
                    </div>
                  </>
                )}

                <div className="col-sm-8">
                  <label className="form-label fw-semibold">Note for the customer</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Optional, e.g. mention the order number in the payment remark"
                    value={form.notes}
                    onChange={(e) => setField("notes", e.target.value)}
                  />
                </div>
                <div className="col-sm-2">
                  <label className="form-label fw-semibold">Order</label>
                  <input
                    type="number"
                    className="form-control"
                    value={form.sortOrder}
                    onChange={(e) => setField("sortOrder", Number(e.target.value) || 0)}
                  />
                </div>
                <div className="col-sm-2 d-flex align-items-end">
                  <div className="form-check form-switch mb-2">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      id="accountActive"
                      checked={form.active}
                      onChange={(e) => setField("active", e.target.checked)}
                    />
                    <label className="form-check-label fw-semibold" htmlFor="accountActive">Active</label>
                  </div>
                </div>

                <div className="col-12 d-flex gap-2 mt-2">
                  <button type="submit" className="btn btn-primary" disabled={saving} style={{ borderRadius: 8, fontWeight: 600 }}>
                    {saving && <span className="spinner-border spinner-border-sm me-2" />}
                    {editingId ? "Save Changes" : "Add Account"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-light"
                    onClick={() => { setShowForm(false); setEditingId(null); }}
                    style={{ borderRadius: 8 }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="card border-0 shadow-sm" style={{ borderRadius: 12 }}>
        <div className="card-body p-0">
          {loading ? (
            <div className="text-center py-5"><LoadingSpinner /></div>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="thead-light">
                  <tr>
                    <th className="px-4">Type</th>
                    <th>Label</th>
                    <th>Details</th>
                    <th>Status</th>
                    <th className="text-end px-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center py-4 text-muted">
                        No payment accounts yet. Add a UPI ID or bank account so customers can pay.
                      </td>
                    </tr>
                  ) : (
                    accounts.map((account) => (
                      <tr key={account.id}>
                        <td className="px-4">
                          <span className={`badge ${account.accountType === "UPI" ? "bg-primary-subtle text-primary-emphasis" : "bg-secondary-subtle text-secondary-emphasis"}`}>
                            {account.accountType === "UPI" ? "UPI" : "Bank"}
                          </span>
                        </td>
                        <td className="fw-semibold text-dark">{account.displayName || "-"}</td>
                        <td className="text-muted small">
                          {account.accountType === "UPI" ? (
                            account.upiId
                          ) : (
                            <>
                              {account.accountName && <div>{account.accountName}</div>}
                              <div>{account.accountNumber} &middot; {account.ifscCode}</div>
                              {(account.bankName || account.branch) && (
                                <div>{[account.bankName, account.branch].filter(Boolean).join(", ")}</div>
                              )}
                            </>
                          )}
                        </td>
                        <td>
                          <div className="form-check form-switch mb-0">
                            <input
                              className="form-check-input"
                              type="checkbox"
                              checked={account.active !== false}
                              onChange={() => toggleActive(account)}
                            />
                          </div>
                        </td>
                        <td className="text-end px-4">
                          <div className="d-flex justify-content-end gap-1">
                            <button className="btn btn-sm btn-outline-primary" onClick={() => openEdit(account)}>
                              Edit
                            </button>
                            <button className="btn btn-sm btn-outline-danger" onClick={() => setDeletingId(account.id)}>
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {deletingId && (
        <div className="modal fade show d-block" tabIndex="-1" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
          <div className="modal-dialog modal-dialog-centered">
            <div className="modal-content border-0" style={{ borderRadius: 16 }}>
              <div className="modal-header border-bottom py-3 px-4">
                <h5 className="modal-title fw-bold">Remove Payment Account</h5>
                <button type="button" className="btn-close" onClick={() => setDeletingId(null)}></button>
              </div>
              <div className="modal-body p-4">
                Customers will no longer see this account on payment links. Existing payments are unaffected.
              </div>
              <div className="modal-footer border-top py-3 px-4">
                <button type="button" className="btn btn-light" onClick={() => setDeletingId(null)}>Cancel</button>
                <button type="button" className="btn btn-danger" onClick={() => handleDelete(deletingId)}>Remove</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
