import React, { useState, useMemo, useEffect } from "react";
import { Link } from "react-router-dom";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { getPaymentReport } from "../../api/paymentsApi";

function downloadTextFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function exportPaymentsExcel(rows) {
  const headers = ["Transaction ID", "Client / Vendor", "Invoice", "Date", "Payment Method", "Status", "Amount"];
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
        <td>${escapeXml(row.id)}</td>
        <td>${escapeXml(row.client)}</td>
        <td>${escapeXml(row.invoice)}</td>
        <td>${escapeXml(row.date)}</td>
        <td>${escapeXml(row.method)}</td>
        <td>${escapeXml(row.status)}</td>
        <td>${row.amount.toFixed(2)}</td>
      </tr>`
  ).join("\n");

  const template = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<!--[if gte mso 9]>
<xml>
  <x:ExcelWorkbook>
    <x:ExcelWorksheets>
      <x:ExcelWorksheet>
        <x:Name>Payment Report</x:Name>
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

  downloadTextFile(`payment-report-${Date.now()}.xls`, template, "application/vnd.ms-excel;charset=utf-8;");
}

function exportPaymentsPdf(rows) {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  doc.setFontSize(14);
  doc.text("Payment Report", 40, 40);
  doc.setFontSize(10);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 40, 58);

  autoTable(doc, {
    startY: 70,
    head: [["Transaction ID", "Client / Vendor", "Invoice", "Date", "Method", "Status", "Amount"]],
    body: rows.map((row) => [row.id, row.client, row.invoice, row.date, row.method, row.status, `$${row.amount.toFixed(2)}`]),
    theme: "striped",
    styles: { fontSize: 9, cellPadding: 6 },
    headStyles: { fillColor: [79, 70, 229] },
  });

  doc.save(`payment-report-${Date.now()}.pdf`);
}

const PaymentReportPage = () => {
  const [paymentsData, setPaymentsData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [methodFilter, setMethodFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [sortBy, setSortBy] = useState("Recent");
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    let isMounted = true;
    async function fetchPayments() {
      setLoading(true);
      const data = await getPaymentReport();
      if (isMounted) {
        setPaymentsData(data || []);
        setLoading(false);
      }
    }
    fetchPayments();
    return () => { isMounted = false; };
  }, []);

  // Calculate summary stats
  const stats = useMemo(() => {
    const totalAmount = paymentsData.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const completedAmount = paymentsData.filter((r) => r.status === "Completed").reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const pendingAmount = paymentsData.filter((r) => r.status === "Pending").reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    const issuesAmount = paymentsData.filter((r) => r.status === "Refunded" || r.status === "Failed").reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
    return { totalAmount, completedAmount, pendingAmount, issuesAmount };
  }, [paymentsData]);

  // Filter & sort rows
  const filteredRows = useMemo(() => {
    return paymentsData.filter((row) => {
      const clientStr = String(row.client || "").toLowerCase();
      const idStr = String(row.id || "").toLowerCase();
      const invoiceStr = String(row.invoice || "").toLowerCase();
      const matchesSearch =
        searchQuery === "" ||
        clientStr.includes(searchQuery.toLowerCase()) ||
        idStr.includes(searchQuery.toLowerCase()) ||
        invoiceStr.includes(searchQuery.toLowerCase());
      const matchesMethod = methodFilter === "All" || row.method === methodFilter;
      const matchesStatus = statusFilter === "All" || row.status === statusFilter;
      return matchesSearch && matchesMethod && matchesStatus;
    }).sort((a, b) => {
      const amtA = Number(a.amount) || 0;
      const amtB = Number(b.amount) || 0;
      if (sortBy === "AmountHigh") return amtB - amtA;
      if (sortBy === "AmountLow") return amtA - amtB;
      if (sortBy === "Ascending") return String(a.client || "").localeCompare(String(b.client || ""));
      if (sortBy === "Descending") return String(b.client || "").localeCompare(String(a.client || ""));
      return 0; // Default Recent
    });
  }, [paymentsData, searchQuery, methodFilter, statusFilter, sortBy]);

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

  const getStatusBadge = (status) => {
    switch (status) {
      case "Completed":
        return <span className="badge bg-success-subtle text-success border border-success-subtle fw-medium"><i className="ti ti-check me-1"></i>Completed</span>;
      case "Pending":
        return <span className="badge bg-warning-subtle text-warning border border-warning-subtle fw-medium"><i className="ti ti-clock me-1"></i>Pending</span>;
      case "Refunded":
        return <span className="badge bg-info-subtle text-info border border-info-subtle fw-medium"><i className="ti ti-arrow-back-up me-1"></i>Refunded</span>;
      case "Failed":
        return <span className="badge bg-danger-subtle text-danger border border-danger-subtle fw-medium"><i className="ti ti-x me-1"></i>Failed</span>;
      default:
        return <span className="badge bg-secondary-subtle text-secondary">{status}</span>;
    }
  };

  const getMethodIcon = (method) => {
    switch (method) {
      case "Bank Transfer":
        return <i className="ti ti-building-bank text-primary me-2 fs-16"></i>;
      case "Credit Card":
        return <i className="ti ti-credit-card text-success me-2 fs-16"></i>;
      case "UPI":
        return <i className="ti ti-device-mobile-message text-info me-2 fs-16"></i>;
      case "Cheque":
        return <i className="ti ti-file-dollar text-warning me-2 fs-16"></i>;
      default:
        return <i className="ti ti-cash text-secondary me-2 fs-16"></i>;
    }
  };

  return (
    <>
      <div className="content">
        {/* Breadcrumb */}
        <div className="d-md-flex d-block align-items-center justify-content-between page-breadcrumb mb-3">
          <div className="my-auto mb-2">
            <h2 className="mb-1">Payment Report</h2>
            <nav>
              <ol className="breadcrumb mb-0">
                <li className="breadcrumb-item">
                  <Link to="/dashboard"><i className="ti ti-smart-home"></i></Link>
                </li>
                <li className="breadcrumb-item">Finance</li>
                <li className="breadcrumb-item active" aria-current="page">Payment Report</li>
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
                    <Link to="#" className="dropdown-item rounded-1" onClick={(e) => { e.preventDefault(); exportPaymentsPdf(filteredRows); }}>
                      <i className="ti ti-file-type-pdf me-1 text-danger"></i>Export as PDF
                    </Link>
                  </li>
                  <li>
                    <Link to="#" className="dropdown-item rounded-1" onClick={(e) => { e.preventDefault(); exportPaymentsExcel(filteredRows); }}>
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
                    <span className="fs-14 fw-normal text-truncate mb-1">Total Payments</span>
                    <h5>${stats.totalAmount.toLocaleString()}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-primary border border-primary">
                    <span className="text-primary"><i className="ti ti-wallet"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0">
                  <span className="text-success fs-12 d-flex align-items-center me-1">
                    <i className="ti ti-arrow-wave-right-up me-1"></i>+15.30%
                  </span> from last month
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
                    <span className="fs-14 fw-normal text-truncate mb-1">Completed Payments</span>
                    <h5>${stats.completedAmount.toLocaleString()}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-success border border-success">
                    <span className="text-success"><i className="ti ti-circle-check"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0">
                  <span className="text-success fs-12 d-flex align-items-center me-1">
                    <i className="ti ti-arrow-wave-right-up me-1"></i>+18.10%
                  </span> from last month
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
                    <span className="fs-14 fw-normal text-truncate mb-1">Pending Payments</span>
                    <h5>${stats.pendingAmount.toLocaleString()}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-warning border border-warning">
                    <span className="text-warning"><i className="ti ti-clock-hour-4"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0">
                  <span className="text-warning fs-12 d-flex align-items-center me-1">
                    <i className="ti ti-arrow-wave-right-up me-1"></i>+5.20%
                  </span> from last month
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
                    <span className="fs-14 fw-normal text-truncate mb-1">Refunded / Failed</span>
                    <h5>${stats.issuesAmount.toLocaleString()}</h5>
                  </div>
                  <Link to="#" className="avatar avatar-md avatar-rounded bg-transparent-danger border border-danger">
                    <span className="text-danger"><i className="ti ti-alert-triangle"></i></span>
                  </Link>
                </div>
                <p className="fs-12 fw-normal d-flex align-items-center text-truncate mb-0">
                  <span className="text-danger fs-12 d-flex align-items-center me-1">
                    <i className="ti ti-arrow-wave-right-down me-1"></i>-2.40%
                  </span> from last month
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
              <h5 className="me-3 mb-0">Payment Transactions</h5>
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
                    placeholder="Search client, ID, invoice..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{ minWidth: "220px" }}
                  />
                </div>
              </div>

              {/* Payment Method Filter */}
              <div className="dropdown me-3">
                <Link to="#" className="dropdown-toggle btn btn-white d-inline-flex align-items-center" data-bs-toggle="dropdown">
                  <i className="ti ti-credit-card me-1 text-muted"></i>
                  Method: <span className="fw-medium ms-1">{methodFilter}</span>
                </Link>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  {["All", "Bank Transfer", "Credit Card", "UPI", "Cheque"].map((method) => (
                    <li key={method}>
                      <Link
                        to="#"
                        className={`dropdown-item rounded-1 ${methodFilter === method ? "active bg-primary text-white" : ""}`}
                        onClick={(e) => { e.preventDefault(); setMethodFilter(method); }}
                      >
                        {method}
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
                  {["All", "Completed", "Pending", "Refunded", "Failed"].map((status) => (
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
                    {sortBy === "Ascending" && "Client (A-Z)"}
                    {sortBy === "Descending" && "Client (Z-A)"}
                    {sortBy === "AmountHigh" && "Amount (High-Low)"}
                    {sortBy === "AmountLow" && "Amount (Low-High)"}
                  </span>
                </Link>
                <ul className="dropdown-menu dropdown-menu-end p-2">
                  {[
                    { key: "Recent", label: "Recently Added" },
                    { key: "Ascending", label: "Client (A-Z)" },
                    { key: "Descending", label: "Client (Z-A)" },
                    { key: "AmountHigh", label: "Amount (High to Low)" },
                    { key: "AmountLow", label: "Amount (Low to High)" },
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
                    <th>Transaction ID</th>
                    <th>Client / Vendor</th>
                    <th>Invoice No.</th>
                    <th>Date</th>
                    <th>Payment Method</th>
                    <th>Status</th>
                    <th className="text-end">Amount</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="9" className="text-center py-5">
                        <div className="d-flex flex-column align-items-center justify-content-center py-3">
                          <div className="spinner-border text-primary mb-2" role="status">
                            <span className="visually-hidden">Loading...</span>
                          </div>
                          <span className="text-muted fw-medium">Loading payment records from backend...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredRows.length === 0 ? (
                    <tr>
                      <td colSpan="9" className="text-center py-5">
                        <div className="d-flex flex-column align-items-center justify-content-center">
                          <span className="avatar avatar-xl avatar-rounded bg-light text-muted mb-2">
                            <i className="ti ti-file-off fs-24"></i>
                          </span>
                          <h6 className="fw-medium text-dark mb-1">No payments found</h6>
                          <p className="text-muted fs-13 mb-0">Try adjusting your search query or filters.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => (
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
                          <Link to="#" className="fw-semibold text-primary d-inline-flex align-items-center">
                            <i className="ti ti-receipt me-1"></i>
                            {row.id}
                          </Link>
                        </td>
                        <td>
                          <div className="d-flex align-items-center">
                            <span className="avatar avatar-sm avatar-rounded bg-primary-subtle text-primary me-2 fw-bold">
                              {row.client.charAt(0)}
                            </span>
                            <div>
                              <h6 className="fs-14 fw-medium mb-0">{row.client}</h6>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="text-dark fw-medium">{row.invoice}</span>
                        </td>
                        <td>
                          <span className="text-muted">{row.date}</span>
                        </td>
                        <td>
                          <div className="d-flex align-items-center">
                            {getMethodIcon(row.method)}
                            <span className="fs-13">{row.method}</span>
                          </div>
                        </td>
                        <td>{getStatusBadge(row.status)}</td>
                        <td className="text-end">
                          <span className="fw-bold text-dark fs-14">
                            ${row.amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </td>
                        <td className="text-end">
                          <div className="dropdown">
                            <Link to="#" className="btn btn-icon btn-sm btn-light rounded-circle" data-bs-toggle="dropdown">
                              <i className="ti ti-dots-vertical"></i>
                            </Link>
                            <ul className="dropdown-menu dropdown-menu-end p-2">
                              <li>
                                <Link to="#" className="dropdown-item rounded-1 d-flex align-items-center">
                                  <i className="ti ti-eye me-2 text-primary"></i>View Receipt
                                </Link>
                              </li>
                              <li>
                                <Link to="#" className="dropdown-item rounded-1 d-flex align-items-center">
                                  <i className="ti ti-download me-2 text-success"></i>Download Invoice
                                </Link>
                              </li>
                              <li>
                                <Link to="#" className="dropdown-item rounded-1 d-flex align-items-center">
                                  <i className="ti ti-send me-2 text-info"></i>Send Reminder
                                </Link>
                              </li>
                            </ul>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {/* Card Footer with simple pagination / summary */}
          <div className="card-footer d-flex align-items-center justify-content-between flex-wrap row-gap-2">
            <span className="text-muted fs-13">
              Showing <span className="fw-medium text-dark">{filteredRows.length}</span> of{" "}
              <span className="fw-medium text-dark">{paymentsData.length}</span> transactions
            </span>
            {selectedIds.length > 0 && (
              <span className="badge bg-primary text-white py-2 px-3">
                {selectedIds.length} {selectedIds.length === 1 ? "transaction" : "transactions"} selected
              </span>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default PaymentReportPage;


