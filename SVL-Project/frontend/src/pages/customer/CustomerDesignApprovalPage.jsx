import { useEffect, useState } from "react";
import { getCustomerLead } from "../../api/customerApi";

export default function CustomerDesignApprovalPage() {
  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const data = await getCustomerLead();
        setLead(data);
      } catch (err) {
        console.error("Failed to load design approval:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  return (
    <div className="container-fluid py-4">
      <div className="card border-0 shadow-sm p-4 mb-4 bg-white" style={{ borderRadius: 12 }}>
        <h2 className="mb-1 fw-bold text-dark"><i className="ti ti-brush me-2 text-primary"></i>Artwork & Design Approval</h2>
        <p className="text-muted mb-0">Review and approve designs before printing production begins.</p>
      </div>

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
        </div>
      ) : (
        <div className="card border-0 shadow-sm p-4 text-center text-muted" style={{ borderRadius: 12 }}>
          <i className="ti ti-clock display-4 d-block mb-3 text-muted opacity-50"></i>
          <h5>No Artwork Draft Uploaded Yet</h5>
          <p className="small mb-0">Once the design team uploads the first packaging template/artwork proof, you can preview and approve it here.</p>
        </div>
      )}
    </div>
  );
}
