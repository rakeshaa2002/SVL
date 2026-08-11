import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import LoadingSpinner from "../../components/common/LoadingSpinner";
import { getPublicPaymentLink, submitPaymentLinkReceipt } from "../../api/leadsApi";
import { extractApiErrorMessage } from "../../utils/errorMessage";

const METHODS = {
  UPI: {
    key: "UPI",
    title: "UPI",
    subtitle: "Scan the QR or pay to our UPI ID",
    icon: "ti-qrcode",
    methods: ["UPI"],
    referenceLabel: "UPI Reference / Transaction ID"
  },
  BANK: {
    key: "BANK",
    title: "Bank Transfer / NEFT",
    subtitle: "NEFT, RTGS, IMPS or internet banking",
    icon: "ti-building-bank",
    methods: ["Bank Transfer", "NEFT/RTGS/IMPS"],
    referenceLabel: "UTR / Transaction Reference Number"
  },
  CHEQUE: {
    key: "CHEQUE",
    title: "Cheque",
    subtitle: "Handed over or couriered",
    icon: "ti-file-invoice",
    methods: ["Cheque"],
    referenceLabel: "Cheque Number"
  }
};

const STEPS = ["Payment method", "Make the payment", "Send receipt"];

/**
 * Public page a payment link points at. The payer picks a method, gets every account we accept
 * on that method (UPI QR + ID, or bank account details), pays in their own app, then uploads the
 * receipt. Nothing is charged here — the accounts team verifies what comes in.
 */
export default function PublicPaymentLinkPage() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [link, setLink] = useState(null);
  const [loadError, setLoadError] = useState("");

  const [step, setStep] = useState(1);
  const [methodKey, setMethodKey] = useState(null);
  const [selectedAccountId, setSelectedAccountId] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("");
  const [amount, setAmount] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [copiedField, setCopiedField] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getPublicPaymentLink(token);
        if (cancelled) return;
        setLink(data);
        setAmount(data.amount ?? "");
        setSubmitted(data.status === "SUBMITTED" || data.status === "VERIFIED");
      } catch (e) {
        if (!cancelled) setLoadError("This payment link is invalid or is no longer available.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const upiAccounts = useMemo(
    () => (link?.accounts || []).filter((a) => a.accountType === "UPI"),
    [link]
  );
  const bankAccounts = useMemo(
    () => (link?.accounts || []).filter((a) => a.accountType !== "UPI"),
    [link]
  );

  // Only offer methods we can actually give details for; cheque never needs an account.
  const availableMethods = useMemo(() => {
    const list = [];
    if (upiAccounts.length > 0) list.push(METHODS.UPI);
    if (bankAccounts.length > 0) list.push(METHODS.BANK);
    list.push(METHODS.CHEQUE);
    return list;
  }, [upiAccounts, bankAccounts]);

  const method = methodKey ? METHODS[methodKey] : null;
  const methodAccounts = methodKey === "UPI" ? upiAccounts : methodKey === "BANK" ? bankAccounts : [];
  const selectedAccount = methodAccounts.find((a) => a.id === selectedAccountId) || null;

  const buildUpiUri = (account) =>
    `upi://pay?pa=${encodeURIComponent(account.upiId || "")}` +
    `&pn=${encodeURIComponent(account.accountName || link?.payeeName || "")}` +
    `&am=${encodeURIComponent(amount || link?.amount || 0)}&cu=INR` +
    `&tn=${encodeURIComponent(`Payment for ${link?.orderReference || "order"}`)}`;

  const copyValue = async (field, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(""), 2000);
    } catch (e) {
      // Clipboard is unavailable (insecure context) - the value stays visible for manual copying.
    }
  };

  const chooseMethod = (entry) => {
    setMethodKey(entry.key);
    setPaymentMethod(entry.methods[0]);
    const accounts = entry.key === "UPI" ? upiAccounts : entry.key === "BANK" ? bankAccounts : [];
    setSelectedAccountId(accounts.length > 0 ? accounts[0].id : null);
    setStep(2);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError("");
    if (!amount || Number(amount) <= 0) {
      setSubmitError("Enter the amount you paid.");
      return;
    }
    if (!referenceNo.trim()) {
      setSubmitError(`Enter the ${method?.referenceLabel?.toLowerCase() || "reference number"}.`);
      return;
    }
    if (!receipt) {
      setSubmitError("Upload the payment receipt or screenshot.");
      return;
    }

    setSubmitting(true);
    try {
      await submitPaymentLinkReceipt(token, {
        amount: Number(amount),
        paymentMethod,
        referenceNo: referenceNo.trim(),
        paymentAccountId: selectedAccountId,
        receipt
      });
      setSubmitted(true);
    } catch (err) {
      setSubmitError(extractApiErrorMessage(err, "Could not submit the receipt. Please try again."));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingSpinner />;

  const copyButton = (field, value) => (
    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => copyValue(field, value)}>
      {copiedField === field ? "Copied" : "Copy"}
    </button>
  );

  const detailRow = (label, value, field) => (
    <div className="mb-2" key={label}>
      <span className="text-muted d-block small">{label}</span>
      <div className="d-flex align-items-center flex-wrap gap-2">
        <span className="fw-semibold">{value}</span>
        {copyButton(field, value)}
      </div>
    </div>
  );

  const amountLabel = `₹${Number(link?.amount || 0).toLocaleString()}`;

  return (
    <div className="d-flex align-items-start justify-content-center min-vh-100 bg-light p-3 p-md-4">
      <div className="card shadow-sm border-0 my-3" style={{ borderRadius: 14, maxWidth: 560, width: "100%" }}>
        <div className="card-body p-4">
          <h4 className="fw-bold mb-1">{link?.payeeName || "SVL Packaging"}</h4>
          <p className="text-muted small mb-4">Payment request</p>

          {!link || loadError ? (
            <div className="alert alert-danger mb-0">{loadError || "This payment link is invalid."}</div>
          ) : link.expired && !submitted ? (
            <div className="alert alert-warning mb-0">
              This payment link has expired. Please ask us for a fresh link.
            </div>
          ) : (
            <>
              <div className="p-3 bg-light rounded-3 mb-4">
                <div className="row g-3">
                  <div className="col-6">
                    <span className="text-muted d-block small">Order</span>
                    <span className="fw-semibold">{link.orderReference || "-"}</span>
                  </div>
                  {link.customerName && (
                    <div className="col-6">
                      <span className="text-muted d-block small">Billed To</span>
                      <span className="fw-semibold">{link.customerName}</span>
                    </div>
                  )}
                  <div className="col-12">
                    <span className="text-muted d-block small">Amount Requested</span>
                    <span className="fw-bold fs-3">{amountLabel}</span>
                  </div>
                </div>
              </div>

              {submitted ? (
                <div className="text-center py-3">
                  <i className="ti ti-circle-check text-success" style={{ fontSize: 48 }} />
                  <h5 className="fw-bold mt-3 mb-1">Receipt Submitted</h5>
                  <p className="text-muted mb-0">
                    Thank you. Our accounts team will verify your payment and update the order shortly.
                  </p>
                </div>
              ) : (
                <>
                  {/* Progress across the three steps */}
                  <div className="d-flex align-items-center gap-2 mb-4">
                    {STEPS.map((label, index) => {
                      const number = index + 1;
                      const done = step > number;
                      const active = step === number;
                      return (
                        <div key={label} className="d-flex align-items-center gap-2 flex-fill">
                          <span
                            className={`d-inline-flex align-items-center justify-content-center rounded-circle fw-semibold ${
                              active ? "bg-primary text-white" : done ? "bg-success text-white" : "bg-light text-muted"
                            }`}
                            style={{ width: 26, height: 26, fontSize: "0.8rem", flexShrink: 0 }}
                          >
                            {done ? <i className="ti ti-check" /> : number}
                          </span>
                          <span className={`small ${active ? "fw-semibold text-dark" : "text-muted"}`}>{label}</span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Step 1 - how do you want to pay */}
                  {step === 1 && (
                    <>
                      <h6 className="fw-bold mb-3">Select a payment method</h6>
                      <div className="d-grid gap-2">
                        {availableMethods.map((entry) => (
                          <button
                            key={entry.key}
                            type="button"
                            className="btn btn-outline-secondary text-start d-flex align-items-center gap-3 py-3"
                            style={{ borderRadius: 10 }}
                            onClick={() => chooseMethod(entry)}
                          >
                            <i className={`ti ${entry.icon} fs-4`} />
                            <span className="flex-grow-1">
                              <span className="fw-semibold d-block">{entry.title}</span>
                              <span className="text-muted small">{entry.subtitle}</span>
                            </span>
                            <i className="ti ti-chevron-right" />
                          </button>
                        ))}
                      </div>
                      {(link.accounts || []).length === 0 && (
                        <div className="alert alert-info small mt-3 mb-0">
                          Our payment accounts are not published yet — please use the UPI ID or bank details shared
                          with you, then send the receipt.
                        </div>
                      )}
                    </>
                  )}

                  {/* Step 2 - every account we accept on the chosen method */}
                  {step === 2 && method && (
                    <>
                      <h6 className="fw-bold mb-1">Pay {amountLabel} by {method.title}</h6>
                      <p className="text-muted small mb-3">
                        {methodAccounts.length > 1
                          ? "Pay into any one of the accounts below, then continue to send us the receipt."
                          : "Complete the payment in your own app or bank, then continue to send us the receipt."}
                      </p>

                      {methodKey === "UPI" && upiAccounts.map((account) => {
                        const chosen = account.id === selectedAccountId;
                        return (
                          <div
                            key={account.id}
                            className={`border rounded-3 p-3 mb-3 ${chosen ? "border-primary" : ""}`}
                            onClick={() => setSelectedAccountId(account.id)}
                            role="presentation"
                          >
                            <div className="d-flex align-items-center justify-content-between mb-2">
                              <span className="fw-semibold">{account.displayName || "UPI"}</span>
                              {upiAccounts.length > 1 && (
                                <div className="form-check mb-0">
                                  <input
                                    className="form-check-input"
                                    type="radio"
                                    name="upiAccount"
                                    checked={chosen}
                                    onChange={() => setSelectedAccountId(account.id)}
                                  />
                                </div>
                              )}
                            </div>

                            <div className="text-center p-3 bg-white">
                              <QRCodeSVG value={buildUpiUri(account)} size={172} level="M" marginSize={2} />
                              <div className="text-muted small mt-2">
                                Scan with any UPI app (GPay, PhonePe, Paytm, BHIM)
                              </div>
                            </div>

                            <div className="mt-3">
                              <span className="text-muted d-block small">UPI ID</span>
                              <div className="d-flex align-items-center flex-wrap gap-2">
                                <span className="fw-semibold">{account.upiId}</span>
                                {copyButton(`upi-${account.id}`, account.upiId)}
                              </div>
                            </div>
                            {account.accountName && (
                              <div className="mt-2">
                                <span className="text-muted d-block small">Payee Name</span>
                                <span className="fw-semibold">{account.accountName}</span>
                              </div>
                            )}

                            <a className="btn btn-primary w-100 mt-3" href={buildUpiUri(account)}>
                              <i className="ti ti-device-mobile me-1" />
                              Pay {amountLabel} with a UPI app
                            </a>
                            <div className="form-text">
                              On a phone this opens your UPI app with the amount pre-filled. On a desktop, scan the
                              QR above with your phone.
                            </div>

                            {account.notes && <div className="alert alert-info small mt-3 mb-0">{account.notes}</div>}
                          </div>
                        );
                      })}

                      {methodKey === "BANK" && bankAccounts.map((account) => {
                        const chosen = account.id === selectedAccountId;
                        return (
                          <div
                            key={account.id}
                            className={`border rounded-3 p-3 mb-3 ${chosen ? "border-primary" : ""}`}
                            onClick={() => setSelectedAccountId(account.id)}
                            role="presentation"
                          >
                            <div className="d-flex align-items-center justify-content-between mb-2">
                              <span className="fw-semibold">
                                {account.displayName || account.bankName || "Bank Account"}
                              </span>
                              {bankAccounts.length > 1 && (
                                <div className="form-check mb-0">
                                  <input
                                    className="form-check-input"
                                    type="radio"
                                    name="bankAccount"
                                    checked={chosen}
                                    onChange={() => setSelectedAccountId(account.id)}
                                  />
                                </div>
                              )}
                            </div>

                            {account.accountName && detailRow("Account Name", account.accountName, `an-${account.id}`)}
                            {account.accountNumber && detailRow("Account Number", account.accountNumber, `no-${account.id}`)}
                            {account.ifscCode && detailRow("IFSC Code", account.ifscCode, `ifsc-${account.id}`)}
                            {account.bankName && detailRow("Bank", account.bankName, `bank-${account.id}`)}
                            {account.branch && detailRow("Branch", account.branch, `br-${account.id}`)}

                            {account.notes && <div className="alert alert-info small mt-2 mb-0">{account.notes}</div>}
                          </div>
                        );
                      })}

                      {methodKey === "CHEQUE" && (
                        <div className="border rounded-3 p-3 mb-3">
                          <span className="text-muted d-block small">Draw the cheque in favour of</span>
                          <div className="d-flex align-items-center flex-wrap gap-2 mb-2">
                            <span className="fw-semibold">{link.payeeName || "SVL Packaging"}</span>
                            {copyButton("payee", link.payeeName || "SVL Packaging")}
                          </div>
                          <p className="text-muted small mb-0">
                            Hand over or courier the cheque to our office, then upload a photo of it below.
                          </p>
                        </div>
                      )}

                      <div className="d-flex gap-2">
                        <button type="button" className="btn btn-light" onClick={() => setStep(1)} style={{ borderRadius: 8 }}>
                          Back
                        </button>
                        <button
                          type="button"
                          className="btn btn-primary flex-grow-1"
                          onClick={() => setStep(3)}
                          style={{ borderRadius: 8, fontWeight: 600 }}
                        >
                          I have paid - send receipt
                        </button>
                      </div>
                    </>
                  )}

                  {/* Step 3 - proof of payment */}
                  {step === 3 && method && (
                    <>
                      <div className="d-flex align-items-center justify-content-between mb-3">
                        <h6 className="fw-bold mb-0">Send your receipt</h6>
                        <span className="small text-muted">
                          Paid by <span className="fw-semibold">{method.title}</span>{" "}
                          <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => setStep(1)}>
                            change
                          </button>
                        </span>
                      </div>

                      {selectedAccount && (
                        <p className="text-muted small mb-3">
                          Paid into{" "}
                          <span className="fw-semibold">
                            {selectedAccount.accountType === "UPI"
                              ? selectedAccount.upiId
                              : `${selectedAccount.displayName || selectedAccount.bankName || "account"} · ${selectedAccount.accountNumber}`}
                          </span>
                        </p>
                      )}

                      <form onSubmit={handleSubmit}>
                        <div className="row g-3">
                          <div className="col-sm-6">
                            <label className="form-label fw-semibold">Amount Paid (₹)</label>
                            <input
                              type="number"
                              className="form-control"
                              value={amount}
                              min="1"
                              step="0.01"
                              onChange={(e) => setAmount(e.target.value)}
                            />
                          </div>
                          <div className="col-sm-6">
                            <label className="form-label fw-semibold">Paid By</label>
                            {method.methods.length > 1 ? (
                              <select
                                className="form-select"
                                value={paymentMethod}
                                onChange={(e) => setPaymentMethod(e.target.value)}
                              >
                                {method.methods.map((m) => (
                                  <option key={m} value={m}>{m}</option>
                                ))}
                              </select>
                            ) : (
                              <input type="text" className="form-control" value={paymentMethod} readOnly />
                            )}
                          </div>
                          <div className="col-12">
                            <label className="form-label fw-semibold">{method.referenceLabel}</label>
                            <input
                              type="text"
                              className="form-control"
                              placeholder={method.referenceLabel}
                              value={referenceNo}
                              onChange={(e) => setReferenceNo(e.target.value)}
                            />
                          </div>
                          <div className="col-12">
                            <label className="form-label fw-semibold">Payment Receipt (screenshot or PDF)</label>
                            <input
                              type="file"
                              className="form-control"
                              accept="image/*,application/pdf"
                              onChange={(e) => setReceipt(e.target.files?.[0] || null)}
                            />
                          </div>

                          {submitError && (
                            <div className="col-12">
                              <div className="alert alert-danger py-2 mb-0">{submitError}</div>
                            </div>
                          )}

                          <div className="col-12 d-flex gap-2">
                            <button
                              type="button"
                              className="btn btn-light"
                              onClick={() => setStep(2)}
                              disabled={submitting}
                              style={{ borderRadius: 8 }}
                            >
                              Back
                            </button>
                            <button
                              type="submit"
                              className="btn btn-primary flex-grow-1 d-inline-flex align-items-center justify-content-center gap-2"
                              disabled={submitting}
                              style={{ borderRadius: 8, fontWeight: 600, padding: "12px 20px" }}
                            >
                              {submitting && <span className="spinner-border spinner-border-sm" />}
                              Submit Receipt for Verification
                            </button>
                          </div>
                        </div>
                      </form>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
