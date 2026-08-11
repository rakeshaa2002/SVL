import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getCustomerOrders } from "../../api/customerApi";

export default function CustomerOrdersPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      try {
        const data = await getCustomerOrders();
        setOrders(data || []);
      } catch (err) {
        console.error("Failed to load orders:", err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  return (
    <div className="container-fluid py-4">
      <div className="card border-0 shadow-sm p-4 mb-4 bg-white" style={{ borderRadius: 12 }}>
        <h2 className="mb-1 fw-bold text-dark"><i className="ti ti-box me-2 text-primary"></i>Orders</h2>
        <p className="text-muted mb-0">Track active and completed printing orders.</p>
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
                    <th>Order No</th>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Status</th>
                    <th>Progress</th>
                    <th className="text-end">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {orders && orders.length > 0 ? (
                    orders.map((order) => (
                      <tr key={order.id}>
                        <td className="fw-semibold">{order.soNumber || `#ORD-${order.id}`}</td>
                        <td>{order.projectName || "Standard Order"}</td>
                        <td>Custom Packaging</td>
                        <td>
                          <span className="badge bg-primary-subtle text-primary p-2">{order.status || "In Progress"}</span>
                        </td>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            <div className="progress flex-grow-1" style={{ height: 6 }}>
                              <div className="progress-bar bg-success" style={{ width: order.status === 'COMPLETED' ? "100%" : "40%" }}></div>
                            </div>
                            <span className="small text-muted">{order.status === 'COMPLETED' ? "100%" : "40%"}</span>
                          </div>
                        </td>
                        <td className="text-end">
                          <button 
                            className="btn btn-sm btn-outline-secondary"
                            onClick={() => navigate(`/portal/status?orderId=${order.id}`)}
                          >
                            Details
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="6" className="text-center py-4 text-muted">No orders found.</td>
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
