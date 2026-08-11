import { useEffect, useState } from "react";
import { getCustomerLead } from "../../api/customerApi";

export default function CustomerProductionTrackingPage() {
  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const data = await getCustomerLead();
        setLead(data);
      } catch (err) {
        console.error("Failed to load tracking status:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  return (
    <div className="container-fluid py-4">
      <div className="card border-0 shadow-sm p-4 mb-4 bg-white" style={{ borderRadius: 12 }}>
        <h2 className="mb-1 fw-bold text-dark"><i className="ti ti-activity me-2 text-primary"></i>Live Production Tracking</h2>
        <p className="text-muted mb-0">Follow along with your custom box order through each stage of printing and post-press processing.</p>
      </div>

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
        </div>
      ) : (
        <div className="card border-0 shadow-sm p-4" style={{ borderRadius: 12 }}>
          <h5 className="fw-bold mb-4">Tracking Timeline</h5>
          <div className="position-relative">
            <div className="d-flex flex-column gap-4 border-start ps-4 ms-2 position-relative">
              <div className="position-relative">
                <span className="position-absolute start-0 translate-middle bg-success rounded-circle" style={{ width: 16, height: 16, left: "-32px !important", top: 12 }}></span>
                <h6 className="mb-1 fw-bold text-success">✔ Lead Converted to Project</h6>
                <p className="small text-muted mb-0">Order was successfully registered in ERP system.</p>
              </div>

              <div className="position-relative">
                <span className="position-absolute start-0 translate-middle bg-primary rounded-circle" style={{ width: 16, height: 16, left: "-32px !important", top: 12 }}></span>
                <h6 className="mb-1 fw-bold text-primary">✔ Design/Artwork Upload pending</h6>
                <p className="small text-muted mb-0">Currently awaiting design team or customer artwork upload.</p>
              </div>

              <div className="position-relative">
                <span className="position-absolute start-0 translate-middle bg-secondary rounded-circle" style={{ width: 16, height: 16, left: "-32px !important", top: 12 }}></span>
                <h6 className="mb-1 text-muted">Printing & Production Stage</h6>
                <p className="small text-muted mb-0">Production runs only after design is finalized and approved.</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
