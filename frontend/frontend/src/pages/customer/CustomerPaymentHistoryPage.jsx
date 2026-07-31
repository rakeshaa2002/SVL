import { useEffect, useState } from "react";
import { getCustomerPayments } from "../../api/customerApi";
import LoadingSpinner from "../../components/common/LoadingSpinner";

export default function CustomerPaymentHistoryPage() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadPaymentHistory();
  }, []);

  const loadPaymentHistory = async () => {
    setLoading(true);
    try {
      const allPayments = await getCustomerPayments();
      setPayments(allPayments);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="p-5 text-center"><LoadingSpinner /></div>;
  if (payments.length === 0) return <div className="p-5 text-center text-muted">No payment transaction records submitted yet.</div>;

  return (
    <div className="card shadow-sm border-0 m-4" style={{ borderRadius: 12 }}>
      <div className="card-header bg-white border-0 py-3">
        <h4 className="mb-0 fw-bold">Payment Transaction History</h4>
      </div>
      <div className="card-body">
        <div className="table-responsive">
          <table className="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Submitted Date</th>
                <th>Method</th>
                <th>Amount</th>
                <th>Reference No</th>
                <th>Verification Status</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}>
                  <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                  <td>{p.paymentMethod}</td>
                  <td>₹{p.amount?.toLocaleString()}</td>
                  <td>{p.referenceNo}</td>
                  <td>
                    <span className={`badge ${p.status === 'VERIFIED' ? 'bg-success' : p.status === 'REJECTED' ? 'bg-danger' : 'bg-warning'}`}>
                      {p.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
