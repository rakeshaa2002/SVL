import React from "react";
import { usePageAccess } from "../../context/PageAccessContext";

export default function LeadExportDropdown({ exportExcel, exportCsv, exportPdf, pageKey }) {
  const { canPerformAction } = usePageAccess();

  // If a pageKey is provided, hide entirely when the user lacks the export permission.
  // No pageKey = always visible (backward-compatible for pages not yet opted in).
  if (pageKey && !canPerformAction(pageKey, "export")) {
    return null;
  }

  return (
    <div className="dropdown">
      <button
        className="btn btn-outline-export dropdown-toggle d-flex align-items-center gap-2"
        type="button"
        id="exportDropdown"
        data-bs-toggle="dropdown"
        aria-expanded="false"
        style={{ height: 42, padding: "0 18px", borderRadius: 10, fontWeight: "500", fontSize: "0.9rem" }}
      >
        <i className="ti ti-download" style={{ fontSize: "1rem" }} />
        Export
      </button>
      <ul className="dropdown-menu shadow border-0" aria-labelledby="exportDropdown">
        <li>
          <button className="dropdown-item py-2 text-start" onClick={exportExcel}>
            Excel
          </button>
        </li>
        <li>
          <button className="dropdown-item py-2 text-start" onClick={exportCsv}>
            CSV
          </button>
        </li>
        <li>
          <button className="dropdown-item py-2 text-start" onClick={exportPdf}>
            PDF
          </button>
        </li>
      </ul>
    </div>
  );
}
