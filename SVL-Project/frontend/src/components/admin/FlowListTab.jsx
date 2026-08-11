import { useEffect, useState } from "react";
import { extractApiErrorMessage } from "../../utils/errorMessage";
import { listFlows } from "../../api/flowApi";
import { useToast } from "../../components/system/ToastProvider";
import PageLoader from "../../components/common/PageLoader";

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString();
}

export default function FlowListTab({ onSelectFlow }) {
  const { showError } = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const data = await listFlows();
        if (active) setRows(Array.isArray(data) ? data : []);
      } catch (err) {
        if (active) {
          showError(extractApiErrorMessage(err, "Failed to load flow list"), { title: "Flow List" });
          setRows([]);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) return <PageLoader />;

  return (
    <div>
      <h6 className="mb-3">Configured Flows</h6>
      <div className="table-responsive">
        <table className="table table-bordered align-middle">
          <thead className="table-light">
            <tr>
              <th>Branch</th>
              <th>Statuses</th>
              <th>Default Group</th>
              <th>Updated By</th>
              <th>Updated At</th>
              <th className="text-end">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center text-muted py-4">
                  No flows configured yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.scopeKey}>
                  <td className="fw-medium">
                    {row.branchName}
                    {row.isGlobal && <span className="badge bg-secondary ms-2">Global</span>}
                  </td>
                  <td>{row.statusCount ?? 0}</td>
                  <td>{row.defaultGroupName || "-"}</td>
                  <td>{row.updatedBy || "-"}</td>
                  <td>{formatDateTime(row.updatedAt)}</td>
                  <td className="text-end">
                    <button
                      type="button"
                      className="btn btn-outline-primary btn-sm"
                      onClick={() => onSelectFlow?.(row)}
                    >
                      View / Edit
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
