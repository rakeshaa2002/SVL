import { useEffect, useState } from "react";
import { getCustomerLead } from "../../api/customerApi";

export default function CustomerDocumentsPage() {
  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const data = await getCustomerLead();
        setLead(data);
      } catch (err) {
        console.error("Failed to load documents list:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  return (
    <div className="container-fluid py-4">
      <div className="card border-0 shadow-sm p-4 mb-4 bg-white" style={{ borderRadius: 12 }}>
        <h2 className="mb-1 fw-bold text-dark"><i className="ti ti-file-text me-2 text-primary"></i>Documents</h2>
        <p className="text-muted mb-0">View or download all your packaging order documents (Quotations, Invoices, Delivery Challans).</p>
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
                    <th>Document Name</th>
                    <th>Type</th>
                    <th>Associated Project</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {lead ? (
                    <>
                      <tr>
                        <td className="fw-semibold">Invoice #INV-{lead.id}</td>
                        <td>Invoice</td>
                        <td>{lead.projectName || lead.name}</td>
                        <td className="text-end">
                          <button className="btn btn-sm btn-outline-primary">Download</button>
                        </td>
                      </tr>
                      <tr>
                        <td className="fw-semibold">Quotation #QT-{lead.id}</td>
                        <td>Quotation</td>
                        <td>{lead.projectName || lead.name}</td>
                        <td className="text-end">
                          <button className="btn btn-sm btn-outline-primary">Download</button>
                        </td>
                      </tr>
                    </>
                  ) : (
                    <tr>
                      <td colSpan="4" className="text-center py-4 text-muted">No documents found.</td>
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
