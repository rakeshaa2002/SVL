import { useEffect, useState } from "react";
import { getCustomerLead } from "../../api/customerApi";

export default function CustomerProfilePage() {
  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const data = await getCustomerLead();
        setLead(data);
      } catch (err) {
        console.error("Failed to load customer profile:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  return (
    <div className="container-fluid py-4">
      <div className="card border-0 shadow-sm p-4 mb-4 bg-white" style={{ borderRadius: 12 }}>
        <h2 className="mb-1 fw-bold text-dark"><i className="ti ti-building me-2 text-primary"></i>Company Profile</h2>
        <p className="text-muted mb-0">View your contact information, billing, and shipping details.</p>
      </div>

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
        </div>
      ) : (
        <div className="card border-0 shadow-sm p-4 bg-white" style={{ borderRadius: 12 }}>
          <h5 className="fw-bold mb-3 border-bottom pb-2">Business Information</h5>
          <div className="row g-3">
            <div className="col-12 col-sm-6">
              <label className="text-muted small">Company / Account Name</label>
              <div className="fw-semibold text-dark">{lead?.companyName || lead?.name || "SVL Partner"}</div>
            </div>
            <div className="col-12 col-sm-6">
              <label className="text-muted small">Contact Person</label>
              <div className="fw-semibold text-dark">{lead?.name || "N/A"}</div>
            </div>
            <div className="col-12 col-sm-6">
              <label className="text-muted small">Email Address</label>
              <div className="fw-semibold text-dark">{lead?.email || "N/A"}</div>
            </div>
            <div className="col-12 col-sm-6">
              <label className="text-muted small">Mobile Number</label>
              <div className="fw-semibold text-dark">{lead?.mobile || "N/A"}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
