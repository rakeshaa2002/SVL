import { useEffect, useRef, useState } from "react";
import { getSalesOrders, recordPayment, createPaymentLink, getPaymentLinkStatus } from "../../api/leadsApi";
import { uploadFileRecord } from "../../api/fileManagerApi";
import { useToast } from "../../components/system/ToastProvider";

const LINK_STATUS_LABELS = {
  PENDING: { text: "Awaiting payment", className: "bg-warning-subtle text-warning-emphasis" },
  SUBMITTED: { text: "Receipt submitted - pending verification", className: "bg-info-subtle text-info-emphasis" },
  VERIFIED: { text: "Verified by accounts", className: "bg-success-subtle text-success-emphasis" },
  REJECTED: { text: "Rejected by accounts", className: "bg-danger-subtle text-danger-emphasis" }
};

export default function CustomerPaymentPage() {
  const { showSuccess, showError } = useToast();
  const [salesOrders, setSalesOrders] = useState([]);
  const [salesOrder, setSalesOrder] = useState(null);
  const [linkAmount, setLinkAmount] = useState("");
  const [manualAmount, setManualAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [referenceNo, setReferenceNo] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [paymentLink, setPaymentLink] = useState(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const pollRef = useRef(null);

  useEffect(() => {
    loadActiveOrders();
    return () => clearInterval(pollRef.current);
  }, []);

  // Poll while the payer still has to act, so the card reflects their progress without a reload.
  useEffect(() => {
    clearInterval(pollRef.current);
    const token = paymentLink?.token;
    if (!token || paymentLink.status === "VERIFIED") return undefined;

    pollRef.current = setInterval(async () => {
      try {
        const latest = await getPaymentLinkStatus(token);
        if (latest.status && latest.status !== paymentLink.status) {
          setPaymentLink(latest);
          if (latest.status === "SUBMITTED") {
            showSuccess("Receipt received. The accounts team will verify it shortly.");
          } else if (latest.status === "VERIFIED") {
            showSuccess("Payment verified by the accounts team!");
            loadActiveOrders();
          }
        }
      } catch (e) {
        console.error(e);
      }
    }, 8000);

    return () => clearInterval(pollRef.current);
  }, [paymentLink?.token, paymentLink?.status]);

  const loadActiveOrders = async () => {
    try {
      const orders = await getSalesOrders();
      const activeOrders = Array.isArray(orders) ? orders : [];
      setSalesOrders(activeOrders);
      if (activeOrders.length > 0) {
        selectOrder(activeOrders[0]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const selectOrder = (order) => {
    setSalesOrder((prev) => {
      if (prev && prev.id !== order.id) {
        setPaymentLink(null);
        setLinkCopied(false);
      }
      return order;
    });
    const balance = order.totalAmount - order.paidAmount;
    setLinkAmount(balance > 0 ? balance : 0);
    setManualAmount(balance > 0 ? balance : 0);
  };

  const handleOrderChange = (e) => {
    const selectedId = Number(e.target.value);
    const found = salesOrders.find(o => o.id === selectedId);
    if (found) {
      selectOrder(found);
    }
  };

  const handleGeneratePaymentLink = async () => {
    if (!linkAmount || linkAmount <= 0) {
      showError("Please enter a valid amount.");
      return;
    }

    setGeneratingLink(true);
    setLinkCopied(false);
    try {
      const link = await createPaymentLink({
        amount: Number(linkAmount),
        leadId: salesOrder.leadId,
        salesOrderId: salesOrder.id
      });
      if (!link.url) {
        showError("Could not generate the payment link.");
        return;
      }
      setPaymentLink(link);
      showSuccess("Payment link generated. Open it to pay and upload your receipt.");
    } catch (err) {
      showError("Failed to generate payment link.");
    } finally {
      setGeneratingLink(false);
    }
  };

  const handleCopyLink = async () => {
    if (!paymentLink?.url) return;
    try {
      await navigator.clipboard.writeText(paymentLink.url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch (err) {
      showError("Could not copy the link. Please copy it manually.");
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!manualAmount || manualAmount <= 0) {
      showError("Please enter a valid payment amount.");
      return;
    }
    if (paymentMethod === "Bank Transfer" && !referenceNo) {
      showError("Please enter the transaction reference number.");
      return;
    }

    setSubmitting(true);
    try {
      let attachmentName = "";
      let attachmentPath = "";

      if (selectedFile) {
        const uploadRes = await uploadFileRecord(selectedFile);
        attachmentName = uploadRes.originalFileName;
        attachmentPath = uploadRes.filePath;
      }

      await recordPayment({
        leadId: salesOrder.leadId,
        salesOrderId: salesOrder.id,
        amount: Number(manualAmount),
        paymentMethod,
        referenceNo,
        proofFileName: attachmentName,
        proofFilePath: attachmentPath,
        status: "PENDING"
      });
      showSuccess("Payment submission recorded! Status: PENDING Verification");
      setReferenceNo("");
      setSelectedFile(null);
      const fileInput = document.getElementById("paymentProofFile");
      if (fileInput) fileInput.value = "";
      loadActiveOrders();
    } catch (err) {
      showError("Failed to record payment.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!salesOrder) return <div className="p-5 text-center text-muted">No active orders available to submit payments.</div>;

  const linkStatus = LINK_STATUS_LABELS[paymentLink?.status] || LINK_STATUS_LABELS.PENDING;

  return (
    <div className="container-fluid py-4">
      {/* Selector dropdown for multiple orders */}
      {salesOrders.length > 1 && (
        <div className="card shadow-sm border-0 mb-4" style={{ borderRadius: 12, maxWidth: 1100 }}>
          <div className="card-body py-3 px-4 d-flex align-items-center gap-3">
            <span className="fw-semibold text-muted text-nowrap"><i className="ti ti-receipt me-1"></i>Select Sales Order to Pay:</span>
            <select
              className="form-select border-light shadow-none"
              style={{ maxWidth: 300, borderRadius: 8 }}
              value={salesOrder.id}
              onChange={handleOrderChange}
            >
              {salesOrders.map(o => (
                <option key={o.id} value={o.id}>
                  INV-{o.soNumber || o.id} (₹{o.totalAmount?.toLocaleString()})
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="row g-4" style={{ maxWidth: 1100 }}>
        {/* Order Details Panel */}
        <div className="col-md-5">
          <div className="card shadow-sm border-0 h-100" style={{ borderRadius: 12 }}>
            <div className="card-body p-4">
              <h5 className="fw-bold mb-3">Order Details</h5>
              <div className="mb-4">
                <span className="text-muted d-block small">Sales Order ID</span>
                <span className="fw-bold fs-5">#{salesOrder.id}</span>
              </div>
              <div className="row g-3 mb-4">
                <div className="col-6">
                  <span className="text-muted d-block small mb-1">Total Amount</span>
                  <span className="fw-bold text-dark fs-4">₹{salesOrder.totalAmount?.toLocaleString()}</span>
                </div>
                <div className="col-6">
                  <span className="text-muted d-block small mb-1">Amount Paid</span>
                  <span className="fw-bold text-success fs-4">₹{salesOrder.paidAmount?.toLocaleString()}</span>
                </div>
              </div>
              <div className="border-top pt-3">
                <span className="text-muted d-block small mb-1">Balance Due</span>
                <span className="fw-bold text-danger fs-3">
                  ₹{(salesOrder.totalAmount - salesOrder.paidAmount)?.toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Payment Methods Panel */}
        <div className="col-md-7">
          <div className="card shadow-sm border-0" style={{ borderRadius: 12 }}>
            <div className="card-body p-4">
              <h4 className="fw-bold mb-4">Make Payment</h4>

              {/* Payment link: pay outside the portal, then upload the receipt */}
              <div className="p-3 bg-light rounded-4 mb-4 border border-light">
                <h6 className="fw-bold text-dark mb-2">Pay via Payment Link</h6>
                <p className="text-muted small mb-3">
                  Generate a link, open or share it, pay by UPI or bank transfer, then upload the receipt on that page.
                  Our accounts team verifies it and updates your balance.
                </p>
                <div className="d-flex flex-wrap gap-2 align-items-center">
                  <div style={{ maxWidth: 150 }}>
                    <input
                      type="number"
                      className="form-control bg-white"
                      placeholder="Link Amount"
                      value={linkAmount}
                      onChange={(e) => setLinkAmount(e.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary d-inline-flex align-items-center gap-2"
                    onClick={handleGeneratePaymentLink}
                    disabled={generatingLink || linkAmount <= 0}
                    style={{ borderRadius: 8, fontWeight: "600", padding: "10px 20px" }}
                  >
                    {generatingLink ? <span className="spinner-border spinner-border-sm" /> : <i className="ti ti-link fs-5" />}
                    Generate Payment Link (₹{Number(linkAmount || 0)?.toLocaleString()})
                  </button>
                </div>

                {paymentLink && (
                  <div className="mt-3 p-3 bg-white rounded-3 border">
                    <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
                      <span className="fw-semibold small text-dark">
                        Payment link for ₹{Number(paymentLink.amount || 0)?.toLocaleString()}
                      </span>
                      <span className={`badge ${linkStatus.className}`}>{linkStatus.text}</span>
                    </div>
                    <div className="input-group">
                      <input type="text" className="form-control" value={paymentLink.url} readOnly />
                      <button type="button" className="btn btn-outline-secondary" onClick={handleCopyLink}>
                        {linkCopied ? "Copied" : "Copy"}
                      </button>
                      <a
                        className="btn btn-primary"
                        href={paymentLink.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Open Link
                      </a>
                    </div>
                    {paymentLink.expiresAt && (
                      <div className="form-text">
                        Valid until {new Date(paymentLink.expiresAt).toLocaleDateString()}.
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Offline payment entry form */}
              <form onSubmit={handleSubmit}>
                <h5 className="fw-bold mb-3 text-muted" style={{ fontSize: "0.95rem" }}>Or Record Manual Transfer</h5>
                <div className="row g-3">
                  <div className="col-sm-6">
                    <label className="form-label fw-semibold">Amount to Pay (₹)</label>
                    <input
                      type="number"
                      className="form-control"
                      placeholder="Enter amount"
                      required
                      value={manualAmount}
                      onChange={(e) => setManualAmount(e.target.value)}
                    />
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label fw-semibold">Payment Method</label>
                    <select
                      className="form-select"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                    >
                      <option value="UPI">UPI</option>
                      <option value="Bank Transfer">Bank Transfer / NEFT</option>
                    </select>
                  </div>

                  {paymentMethod === "Bank Transfer" && (
                    <div className="col-12">
                      <label className="form-label fw-semibold">Transaction Reference Number</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="UTR / Reference Number"
                        required
                        value={referenceNo}
                        onChange={(e) => setReferenceNo(e.target.value)}
                      />
                    </div>
                  )}

                  <div className="col-12">
                    <label className="form-label fw-semibold">Upload Payment Proof (Receipt / Screenshot)</label>
                    <input
                      type="file"
                      className="form-control"
                      id="paymentProofFile"
                      accept="image/*,application/pdf"
                      onChange={handleFileChange}
                    />
                  </div>

                  <div className="col-12 mt-4">
                    <button
                      type="submit"
                      className="btn btn-outline-primary d-inline-flex align-items-center gap-2"
                      disabled={submitting}
                      style={{ borderRadius: 8, fontWeight: "600", padding: "10px 20px" }}
                    >
                      {submitting && <span className="spinner-border spinner-border-sm me-1" />}
                      Submit Manual Receipt
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
