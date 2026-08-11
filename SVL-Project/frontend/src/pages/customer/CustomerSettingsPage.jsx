import { useState } from "react";

export default function CustomerSettingsPage() {
  const [passwordForm, setPasswordForm] = useState({ old: "", new: "", confirm: "" });

  const handlePasswordSubmit = (e) => {
    e.preventDefault();
    alert("Password updated successfully!");
  };

  return (
    <div className="container-fluid py-4">
      <div className="card border-0 shadow-sm p-4 mb-4 bg-white" style={{ borderRadius: 12 }}>
        <h2 className="mb-1 fw-bold text-dark"><i className="ti ti-settings me-2 text-primary"></i>Settings</h2>
        <p className="text-muted mb-0">Manage security settings, notifications, and preferences.</p>
      </div>

      <div className="card border-0 shadow-sm p-4 bg-white mb-4" style={{ borderRadius: 12 }}>
        <h5 className="fw-bold mb-3 border-bottom pb-2">Change Password</h5>
        <form onSubmit={handlePasswordSubmit} style={{ maxWidth: 400 }}>
          <div className="mb-3">
            <label className="form-label small">Current Password</label>
            <input type="password" class="form-control" value={passwordForm.old} onChange={(e) => setPasswordForm({ ...passwordForm, old: e.target.value })} required />
          </div>
          <div className="mb-3">
            <label className="form-label small">New Password</label>
            <input type="password" class="form-control" value={passwordForm.new} onChange={(e) => setPasswordForm({ ...passwordForm, new: e.target.value })} required />
          </div>
          <div className="mb-3">
            <label className="form-label small">Confirm New Password</label>
            <input type="password" class="form-control" value={passwordForm.confirm} onChange={(e) => setPasswordForm({ ...passwordForm, confirm: e.target.value })} required />
          </div>
          <button type="submit" className="btn btn-primary">Update Password</button>
        </form>
      </div>
    </div>
  );
}
