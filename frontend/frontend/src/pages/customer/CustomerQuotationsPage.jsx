import { useEffect, useState } from "react";
import { getCustomerQuotations } from "../../api/customerApi";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

export default function CustomerQuotationsPage() {
  const [quotations, setQuotations] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const data = await getCustomerQuotations();
        setQuotations(data || []);
      } catch (err) {
        console.error("Failed to load quotations:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const handleDownloadPdf = (quotation) => {
    if (!quotation) return;
    const doc = new jsPDF();
    
    // Header
    doc.setFontSize(22);
    doc.setTextColor(40, 40, 40);
    doc.text("Quotation", 14, 22);
    
    // Quotation Details
    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text(`Quote Ref: ${quotation.quotationNumber || `#QT-${quotation.id}`}`, 14, 34);
    doc.text(`Client: ${quotation.clientName || ""}`, 14, 42);
    doc.text(`Status: ${quotation.status || "Draft"}`, 14, 50);
    
    // Table
    autoTable(doc, {
      startY: 60,
      headStyles: { fillColor: [63, 81, 181] },
      head: [['Description', 'Amount']],
      body: [
        ['Total Quoted Amount', `Rs. ${(quotation.grandTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`],
      ],
      theme: 'grid'
    });
    
    doc.save(`${quotation.quotationNumber || `Quotation_QT-${quotation.id}`}.pdf`);
  };

  return (
    <div className="container-fluid py-4">
      <div className="card border-0 shadow-sm p-4 mb-4 bg-white" style={{ borderRadius: 12 }}>
        <h2 className="mb-1 fw-bold text-dark"><i className="ti ti-file-invoice me-2 text-primary"></i>Quotations</h2>
        <p className="text-muted mb-0">View, accept, or request revisions on your packaging quotations.</p>
      </div>

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
        </div>
      ) : (
        <div className="card border-0 shadow-sm" style={{ borderRadius: 12 }}>
          <div className="card-body p-0">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Quote Ref</th>
                    <th>Project</th>
                    <th>Requirement Type</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {quotations && quotations.length > 0 ? (
                    quotations.map((quotation) => (
                      <tr key={quotation.id}>
                        <td className="fw-semibold">{quotation.quotationNumber || `#QT-${quotation.id}`}</td>
                        <td>{quotation.clientName || "N/A"}</td>
                        <td>Custom Packaging</td>
                        <td className="fw-bold">₹{(quotation.grandTotal || 0).toLocaleString()}</td>
                        <td>
                          <span className={`badge p-2 ${quotation.status === 'ACCEPTED' ? 'bg-success-subtle text-success' : 'bg-primary-subtle text-primary'}`}>
                            {quotation.status || "DRAFT"}
                          </span>
                        </td>
                        <td className="text-end">
                          <button 
                            className="btn btn-sm btn-outline-primary me-2"
                            onClick={() => handleDownloadPdf(quotation)}
                          >
                            Download PDF
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="6" className="text-center py-4 text-muted">No quotations found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
