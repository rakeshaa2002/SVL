import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getCustomerLead, getCustomerOrders } from "../../api/customerApi";

export default function CustomerDashboardPage() {
  const [lead, setLead] = useState(null);
  const [loading, setLoading] = useState(true);

  const [orders, setOrders] = useState([]);

  useEffect(() => {
    async function loadData() {
      try {
        const [leadData, ordersData] = await Promise.all([
          getCustomerLead(),
          getCustomerOrders()
        ]);
        setLead(leadData);
        setOrders(ordersData || []);
      } catch (err) {
        console.error("Failed to load lead dashboard data:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  // Compute stats or use defaults matching ERP requirements
  const outstandingBalance = lead?.remainingAmount || 0;
  const totalPaid = lead?.paidAmount || 0;
  const projectLimit = lead?.totalAmount || 0;
  const activeOrdersCount = orders.filter(o => o.status !== 'COMPLETED').length;
  const inProductionCount = orders.filter(o => o.status === 'IN_PRODUCTION').length;

  return (
    <div className="container-fluid py-4">
      {/* Welcome Banner */}
      <div className="card border-0 shadow-sm p-4 mb-4 bg-primary text-white" style={{ borderRadius: 16 }}>
        <div className="d-flex align-items-center justify-content-between flex-wrap gap-3">
          <div>
            <h2 className="mb-1 fw-bold text-white">Welcome back, {lead?.name || "Valued Customer"}!</h2>
            <p className="mb-0 opacity-75">Manage your packaging quotations, track production workflow, and process payments instantly.</p>
          </div>
          <div className="bg-white bg-opacity-25 px-3 py-2 rounded-3 text-white fw-semibold">
            {lead?.projectName || "SVL ERP Partner"}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
        </div>
      ) : (
        <>
          {/* Key Statistics Grid */}
          <div className="row g-3 mb-4">
            <div className="col-12 col-sm-6 col-lg-3">
              <div className="card border-0 shadow-sm p-3 h-100 bg-white" style={{ borderRadius: 12 }}>
                <div className="d-flex align-items-center justify-content-between">
                  <div>
                    <span className="text-muted small fw-semibold">Active Orders</span>
                    <h3 className="mb-0 mt-1 fw-bold text-dark">{activeOrdersCount}</h3>
                  </div>
                  <div className="p-3 bg-primary-subtle text-primary rounded-3">
                    <i className="ti ti-box" style={{ fontSize: "1.5rem" }}></i>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-12 col-sm-6 col-lg-3">
              <div className="card border-0 shadow-sm p-3 h-100 bg-white" style={{ borderRadius: 12 }}>
                <div className="d-flex align-items-center justify-content-between">
                  <div>
                    <span className="text-muted small fw-semibold">Outstanding Balance</span>
                    <h3 className="mb-0 mt-1 fw-bold text-danger">₹{outstandingBalance.toLocaleString()}</h3>
                  </div>
                  <div className="p-3 bg-danger-subtle text-danger rounded-3">
                    <i className="ti ti-cash-banknote" style={{ fontSize: "1.5rem" }}></i>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-12 col-sm-6 col-lg-3">
              <div className="card border-0 shadow-sm p-3 h-100 bg-white" style={{ borderRadius: 12 }}>
                <div className="d-flex align-items-center justify-content-between">
                  <div>
                    <span className="text-muted small fw-semibold">Total Paid</span>
                    <h3 className="mb-0 mt-1 fw-bold text-success">₹{totalPaid.toLocaleString()}</h3>
                  </div>
                  <div className="p-3 bg-success-subtle text-success rounded-3">
                    <i className="ti ti-circle-check" style={{ fontSize: "1.5rem" }}></i>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-12 col-sm-6 col-lg-3">
              <div className="card border-0 shadow-sm p-3 h-100 bg-white" style={{ borderRadius: 12 }}>
                <div className="d-flex align-items-center justify-content-between">
                  <div>
                    <span className="text-muted small fw-semibold">In Production</span>
                    <h3 className="mb-0 mt-1 fw-bold text-warning">{inProductionCount}</h3>
                  </div>
                  <div className="p-3 bg-warning-subtle text-warning rounded-3">
                    <i className="ti ti-progress" style={{ fontSize: "1.5rem" }}></i>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Actions & Recent Activities */}
          <div className="row g-4">
            <div className="col-12 col-lg-8">
              <div className="card border-0 shadow-sm p-4 bg-white h-100" style={{ borderRadius: 16 }}>
                <h4 className="fw-bold mb-3 text-dark">Quick Actions</h4>
                <div className="row g-3">
                  <div className="col-6 col-sm-4">
                    <Link to="/portal/payment" className="btn btn-outline-primary p-3 w-100 text-center h-100 d-flex flex-column align-items-center justify-content-center gap-2" style={{ borderRadius: 12 }}>
                      <i className="ti ti-credit-card fs-2"></i>
                      <span>Pay Invoice</span>
                    </Link>
                  </div>
                  <div className="col-6 col-sm-4">
                    <Link to="/portal/status" className="btn btn-outline-success p-3 w-100 text-center h-100 d-flex flex-column align-items-center justify-content-center gap-2" style={{ borderRadius: 12 }}>
                      <i className="ti ti-checklist fs-2"></i>
                      <span>Track Order</span>
                    </Link>
                  </div>
                  <div className="col-6 col-sm-4">
                    <Link to="/portal/invoice" className="btn btn-outline-info p-3 w-100 text-center h-100 d-flex flex-column align-items-center justify-content-center gap-2" style={{ borderRadius: 12 }}>
                      <i className="ti ti-file-text fs-2"></i>
                      <span>View Invoices</span>
                    </Link>
                  </div>
                </div>

                <hr className="my-4" />

                <h4 className="fw-bold mb-3 text-dark">Production Flow Tracker Summary</h4>
                <div className="p-3 rounded bg-light">
                  <div className="d-flex justify-content-between mb-2">
                    <span className="fw-semibold">Current State:</span>
                    <span className="badge bg-info">{lead?.status || "In Design"}</span>
                  </div>
                  <div className="progress" style={{ height: 8 }}>
                    <div className="progress-bar bg-success" role="progressbar" style={{ width: "40%" }} aria-valuenow="40" aria-valuemin="0" aria-valuemax="100"></div>
                  </div>
                </div>
              </div>
            </div>

            <div className="col-12 col-lg-4">
              <div className="card border-0 shadow-sm p-4 bg-white h-100" style={{ borderRadius: 16 }}>
                <h4 className="fw-bold mb-3 text-dark">Project Scope Info</h4>
                <div className="d-flex flex-column gap-3">
                  <div className="d-flex justify-content-between border-bottom pb-2">
                    <span className="text-muted">Requirement Type</span>
                    <span className="fw-semibold text-dark">{lead?.requirementType || "Custom Box Packaging"}</span>
                  </div>
                  <div className="d-flex justify-content-between border-bottom pb-2">
                    <span className="text-muted">Total Budget</span>
                    <span className="fw-semibold text-dark">₹{projectLimit.toLocaleString()}</span>
                  </div>
                  <div className="d-flex justify-content-between border-bottom pb-2">
                    <span className="text-muted">Primary Lead Source</span>
                    <span className="fw-semibold text-dark">{lead?.primarySource || "Client Direct"}</span>
                  </div>
                  <div className="d-flex justify-content-between pb-2">
                    <span className="text-muted">Conversion Status</span>
                    <span className="badge bg-success">Converted</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
