import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  deleteSelectedSessions,
  deleteUser,
  getUserLogs,
  getUserSessions,
  getUsers,
  changeUserRole,
  setUserActive,
  updateUserProfile,
} from "../../api/userAdminApi";
import {
  getInstitutions,
} from "../../api/orgHierarchyApi";
import { getBranches } from "../../api/branchesApi";
import { getUserDepartments, getUserDesignations } from "../../api/userPermissionsApi";
import { extractApiErrorMessage } from "../../utils/errorMessage";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../components/system/ToastProvider";
import "./UserEditPage.css";

const ROLE_RANK = {
  SUPER_ADMIN: 4,
  ADMIN: 3,
  MANAGER: 2,
  TEAM_LEAD: 1,
  EMPLOYEE: 0,
};

const sameText = (left, right) =>
  String(left || "").trim().toLowerCase() === String(right || "").trim().toLowerCase();

async function findUserById(targetId) {
  let page = 0;
  const size = 50;
  let totalPages = 1;
  while (page < totalPages) {
    const payload = await getUsers(page, size);
    totalPages = Number(payload.totalPages || 0);
    const found = (payload.items || []).find(
      (row) => String(row.id) === String(targetId),
    );
    if (found) return found;
    page += 1;
  }
  return null;
}

export default function UserEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user: currentUser } = useAuth();
  const { showSuccess, showError } = useToast();
  const [user, setUser] = useState(location.state?.user || null);
  const [sessions, setSessions] = useState([]);
  const [sessionSelection, setSessionSelection] = useState(new Set());
  const [logs, setLogs] = useState([]);
  const [activeTab, setActiveTab] = useState("general");
  const [loading, setLoading] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    username: "",
    newPassword: "",
    confirmPassword: "",
    teamName: "",
    departmentName: "",
    institutionName: "",
  });
  const [orgTeams, setOrgTeams] = useState([]);
  const [orgDepartments, setOrgDepartments] = useState([]);
  const [orgInstitutions, setOrgInstitutions] = useState([]);
  const [orgInstId, setOrgInstId] = useState("");
  const [orgDeptId, setOrgDeptId] = useState("");
  const [loadingOrgInstitutions, setLoadingOrgInstitutions] = useState(false);
  const [loadingUserDepartments, setLoadingUserDepartments] = useState(false);
  const [loadingUserDesignations, setLoadingUserDesignations] = useState(false);

  const currentRole = String(currentUser?.role || "").toUpperCase();
  const isAdmin = currentRole === "ADMIN";
  const isManager = currentRole === "MANAGER";
  const isTeamLead = currentRole === "TEAM_LEAD";
  const isSuperAdmin = currentRole === "SUPER_ADMIN";
  const canManageRole = isAdmin || isSuperAdmin;
  const canEditTeam = isAdmin || isSuperAdmin || isManager;
  const canEditDepartment = isSuperAdmin || isAdmin;
  const canEditOrgScope = isSuperAdmin;
  const canEditUsername = isSuperAdmin;
  const currentInstitutionName = currentUser?.institution || currentUser?.institutionName || currentUser?.branch || "";
  const currentDepartmentName = currentUser?.departmentName || "";

  const canSeeUser = (row) => {
    if (!row) return false;
    if (currentRole === "SUPER_ADMIN") return true;
    if (currentRole === "ADMIN") {
      return (
        !currentUser?.institution ||
        row.institution === currentUser?.institution
      );
    }
    if (currentRole === "MANAGER") {
      return (
        (!currentUser?.departmentName ||
          row.departmentName === currentUser?.departmentName) &&
        ["TEAM_LEAD", "EMPLOYEE"].includes(String(row.role || "").toUpperCase())
      );
    }
    if (currentRole === "TEAM_LEAD") {
      return (
        (!currentUser?.team || row.team === currentUser?.team) &&
        String(row.role || "").toUpperCase() === "EMPLOYEE"
      );
    }
    return false;
  };

  const canEdit = useMemo(() => canSeeUser(user), [user, currentRole]);

  const allowedRoleOptions = useMemo(() => {
    const currentRank = ROLE_RANK[currentRole] || 0;
    return Object.keys(ROLE_RANK).filter(
      (role) => ROLE_RANK[role] < currentRank,
    );
  }, [currentRole]);

  useEffect(() => {
    let isMounted = true;
    const loadUser = async () => {
      if (user) {
        setForm({
          firstName: user.firstName || "",
          lastName: user.lastName || "",
          username: user.username || "",
          newPassword: "",
          confirmPassword: "",
          teamName: user.team || "",
          departmentName: user.departmentName || "",
          institutionName: user.institution || "",
        });
        return;
      }
      setLoading(true);
      try {
        const found = await findUserById(id);
        if (isMounted) {
          setUser(found);
          setForm({
            firstName: found?.firstName || "",
            lastName: found?.lastName || "",
            username: found?.username || "",
            newPassword: "",
            confirmPassword: "",
            teamName: found?.team || "",
            departmentName: found?.departmentName || "",
            institutionName: found?.institution || "",
          });
        }
      } catch (e) {
        if (isMounted) {
          showError(extractApiErrorMessage(e, "Failed to load user"));
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    loadUser();
    return () => {
      isMounted = false;
    };
  }, [id]);

  useEffect(() => {
    if (!user?.id) return;
    const loadDetails = async () => {
      try {
        const [sessionRows, logRows] = await Promise.all([
          getUserSessions(user.id),
          getUserLogs(user.id),
        ]);
        setSessions(sessionRows || []);
        setLogs(logRows || []);
      } catch (e) {
        showError(extractApiErrorMessage(e, "Failed to load user details"));
      }
    };
    loadDetails();
  }, [user?.id]);

  useEffect(() => {
    if (!isAdmin && !isSuperAdmin && !isManager) return;
    let isMounted = true;
    const load = async () => {
      setLoadingOrgInstitutions(true);
      try {
        const insts = isSuperAdmin ? await getBranches() : await getInstitutions();
        if (!isMounted) return;
        const institutionRows = Array.isArray(insts) ? insts : [];
        if (isSuperAdmin) {
          setOrgInstitutions(institutionRows);
        }
        if ((isAdmin || isManager) && currentUser) {
          const instMatch = institutionRows.find((i) => sameText(i.name, currentInstitutionName));
          const instId = instMatch ? String(instMatch.id) : "";
          if (!instId) return;
          setOrgInstId(instId);
          const depts = await getUserDepartments(instId);
          if (!isMounted) return;
          const departmentRows = Array.isArray(depts) ? depts : [];
          setOrgDepartments(departmentRows);
          const deptMatch = departmentRows.find((d) => sameText(d.name, currentDepartmentName));
          const deptId = deptMatch ? String(deptMatch.id) : "";
          if (!deptId) return;
          setOrgDeptId(deptId);
          const teams = await getUserDesignations(deptId);
          if (!isMounted) return;
          setOrgTeams(Array.isArray(teams) ? teams : []);
        }
      } catch (e) {
        if (isMounted) showError(extractApiErrorMessage(e, "Failed to load user branch hierarchy"));
      } finally {
        if (isMounted) setLoadingOrgInstitutions(false);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, [isAdmin, isSuperAdmin, isManager, currentUser, currentInstitutionName, currentDepartmentName, showError]);

  useEffect(() => {
    if (!isSuperAdmin) return;
    if (!orgInstId) {
      setOrgDepartments([]);
      setOrgTeams([]);
      setOrgDeptId("");
      return;
    }
    setOrgTeams([]);
    setLoadingUserDepartments(true);
    getUserDepartments(orgInstId)
      .then((d) => setOrgDepartments(Array.isArray(d) ? d : []))
      .catch((e) => showError(extractApiErrorMessage(e, "Failed to load user departments")))
      .finally(() => setLoadingUserDepartments(false));
  }, [isSuperAdmin, orgInstId, showError]);

  useEffect(() => {
    if (!orgInstId || !orgDeptId) {
      setOrgTeams([]);
      return;
    }
    setLoadingUserDesignations(true);
    getUserDesignations(orgDeptId)
      .then((d) => setOrgTeams(Array.isArray(d) ? d : []))
      .catch((e) => showError(extractApiErrorMessage(e, "Failed to load user designations")))
      .finally(() => setLoadingUserDesignations(false));
  }, [orgInstId, orgDeptId, showError]);

  useEffect(() => {
    if (!isSuperAdmin || orgInstId || !form.institutionName || orgInstitutions.length === 0) return;
    const match = orgInstitutions.find(
      (item) => sameText(item.name, form.institutionName),
    );
    if (match?.id != null) {
      setOrgInstId(String(match.id));
    }
  }, [isSuperAdmin, orgInstId, form.institutionName, orgInstitutions]);

  useEffect(() => {
    if (!isSuperAdmin || orgDeptId || !form.departmentName || orgDepartments.length === 0) return;
    const match = orgDepartments.find(
      (item) => sameText(item.name, form.departmentName),
    );
    if (match?.id != null) {
      setOrgDeptId(String(match.id));
    }
  }, [isSuperAdmin, orgDeptId, form.departmentName, orgDepartments]);

  const handleSave = async () => {
    if (!user?.id) return;
    if (!form.firstName.trim() || !form.lastName.trim()) {
      showError("First name and last name are required");
      return;
    }
    if (form.newPassword || form.confirmPassword) {
      if (form.newPassword !== form.confirmPassword) {
        showError("Passwords do not match");
        return;
      }
    }
    setLoading(true);
    try {
      const updated = await updateUserProfile(user.id, {
        // Identity
        firstName: form.firstName,
        lastName: form.lastName,
        // Username – only sent when the logged-in user has permission to change it
        ...(canEditUsername && form.username ? { username: form.username } : {}),
        // Org hierarchy – each field sent only if the user has permission to change it
        institutionName: canEditOrgScope ? form.institutionName : undefined,
        departmentName: canEditDepartment ? form.departmentName : undefined,
        teamName: canEditTeam ? form.teamName : undefined,
        // Password – only sent when provided
        newPassword: form.newPassword,
        confirmPassword: form.confirmPassword,
      });
      setUser((prev) => ({ ...prev, ...updated }));
      showSuccess("User updated");
      setForm((prev) => ({
        ...prev,
        newPassword: "",
        confirmPassword: "",
      }));
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to update user"));
    } finally {
      setLoading(false);
    }
  };

  const handleToggleActive = async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      await setUserActive(user.id, !user.active);
      setUser((prev) => ({ ...prev, active: !prev.active }));
      showSuccess(user.active ? "User banned" : "User activated");
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to update status"));
    } finally {
      setLoading(false);
    }
  };

  const handleRoleChange = async (nextRole) => {
    if (!user?.id || !canManageRole) return;
    if (!allowedRoleOptions.includes(nextRole)) {
      showError("You are not allowed to assign this role");
      return;
    }
    setLoading(true);
    try {
      await changeUserRole(user.id, nextRole);
      setUser((prev) => ({ ...prev, role: nextRole }));
      showSuccess("Role updated");
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to update role"));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      await deleteUser(user.id);
      showSuccess("User deleted");
      navigate("/useradmin", { replace: true });
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to delete user"));
    } finally {
      setLoading(false);
    }
  };

  const toggleSessionSelection = (sessionId) => {
    setSessionSelection((prev) => {
      const next = new Set(prev);
      if (next.has(sessionId)) {
        next.delete(sessionId);
      } else {
        next.add(sessionId);
      }
      return next;
    });
  };

  const handleDeleteSessions = async () => {
    if (!user?.id || sessionSelection.size === 0) return;
    setLoading(true);
    try {
      await deleteSelectedSessions(user.id, Array.from(sessionSelection));
      showSuccess("Sessions deleted");
      const sessionRows = await getUserSessions(user.id);
      setSessions(sessionRows || []);
      setSessionSelection(new Set());
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to delete sessions"));
    } finally {
      setLoading(false);
    }
  };

  if (loading && !user) {
    return (
      <div className="content">
        <div className="card">
          <div className="card-body">Loading...</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="content">
        <div className="card">
          <div className="card-body">
            <h4 className="mb-1">User Not Found</h4>
            <p className="mb-0">Please go back and select a user.</p>
          </div>
        </div>
      </div>
    );
  }

  if (!canEdit) {
    return (
      <div className="content">
        <div className="card">
          <div className="card-body">
            <h4 className="mb-1">Unauthorized</h4>
            <p className="mb-0">You do not have permission to edit this user.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="content user-edit-page">


      {/* ─── Page Header ─── */}
      <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-3">
        <div>
          <p className="uep-bc mb-1"><span className="seg">User Management</span></p>
          <h4 className="mb-0 fw-bold uep-page-title">Edit User</h4>
          <p className="uep-bc mb-0 mt-1">Home • <span className="seg">User Management</span> • Edit User</p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <button type="button" className="btn btn-light d-flex align-items-center gap-1" onClick={() => navigate(-1)}>
            <i className="ti ti-arrow-left" /> Back
          </button>
          <button type="button" className="btn btn-outline-warning d-flex align-items-center gap-1" onClick={handleToggleActive}>
            <i className={`ti ${user.active ? "ti-ban" : "ti-check"}`} />
            {user.active ? "Ban User" : "Activate User"}
          </button>
          <button type="button" className="btn btn-danger d-flex align-items-center gap-1" onClick={handleDelete}>
            <i className="ti ti-trash" /> Delete User
          </button>
        </div>
      </div>

      {/* ─── Hero Banner ─── */}
      <div className="uep-hero">
        <div className="d-flex align-items-start gap-3">
          <div className="uep-avatar">
            {(user.firstName || user.username || "U").charAt(0).toUpperCase()}
            {user.active && <span className="uep-avatar-dot" />}
          </div>
          <div className="flex-grow-1 min-w-0">
            <div className="d-flex align-items-center flex-wrap gap-2 mb-1">
              <span className="uep-name">{[user.firstName, user.lastName].filter(Boolean).join(" ") || user.username}</span>
              <span className="uep-role-badge">{user.role || "USER"}</span>
            </div>
            <div className="d-flex align-items-center flex-wrap gap-3 mb-3">
              {user.email && (
                <span className="uep-meta-item"><i className="ti ti-mail" />{user.email}</span>
              )}
              {user.registeredAt && (
                <span className="uep-meta-item"><i className="ti ti-calendar" />Joined on {user.registeredAt}</span>
              )}
            </div>
            <div className="d-flex flex-wrap gap-2">
              {user.institution && (
                <div className="uep-chip">
                  <span className="uep-chip-label"><i className="ti ti-building me-1" />Branch</span>
                  <span className="uep-chip-value">{user.institution}</span>
                </div>
              )}
              {user.departmentName && (
                <div className="uep-chip">
                  <span className="uep-chip-label"><i className="ti ti-layout me-1" />Department</span>
                  <span className="uep-chip-value">{user.departmentName}</span>
                </div>
              )}
              {user.team && (
                <div className="uep-chip">
                  <span className="uep-chip-label"><i className="ti ti-briefcase me-1" />Designation</span>
                  <span className="uep-chip-value">{user.team}</span>
                </div>
              )}
              <div className="uep-chip">
                <span className="uep-chip-label"><i className="ti ti-activity me-1" />Status</span>
                <span className={`uep-chip-value ${user.active ? "uep-status-active" : "uep-status-inactive"}`}>
                  <span className={`uep-status-dot ${user.active ? "uep-status-dot--active" : "uep-status-dot--inactive"}`} />
                  {user.active ? "Active" : "Inactive"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Tab Navigation ─── */}
      <ul className="nav uep-tabs mb-4" role="tablist">
        {[
          {
            key: "general",
            label: "General Info",
            icon: "ti ti-user",
            iconClass: "bg-primary-subtle text-primary"
          },
          {
            key: "sessions",
            label: "Active Sessions",
            icon: "ti ti-device-laptop",
            iconClass: "bg-warning-subtle text-warning"
          },
          {
            key: "logs",
            label: "View Activity Logs",
            icon: "ti ti-activity",
            iconClass: "bg-success-subtle text-success"
          }
        ].map(({ key, label, icon, iconClass }) => (
          <li className="nav-item" key={key} role="presentation">
            <button
              className={`nav-link ${activeTab === key ? "active" : ""}`}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => setActiveTab(key)}
            >
              <span className={`uep-qa-icon ${iconClass}`}>
                <i className={icon} />
              </span>
              {label}
            </button>
          </li>
        ))}
      </ul>

      {/* ─── Tab Content ─── */}
      <div className="tab-content">

        {/* ── General Info ── */}
        {activeTab === "general" && (
          <div className="tab-pane fade show active">
            <div className="row g-4">
              {/* Col 2 – Edit Account */}
              <div className="col-lg-8">
                <div className="card h-95">
                  <div className="card-body">
                    <div className="uep-panel-title">
                      <i className="ti ti-edit" /> Edit Account
                    </div>

                    <div className="row">
                      {/* Left Column - Personal Information */}
                      <div className="col-xl-6">


                        {!canEditOrgScope && (
                          <>
                            <div className="mb-3">
                              <label className="form-label">User Department</label>
                              {canEditDepartment ? (
                                <select
                                  className="form-select"
                                  value={orgDeptId}
                                  onChange={(e) => {
                                    const nextId = e.target.value;
                                    const selected = orgDepartments.find((item) => String(item.id) === String(nextId));
                                    setOrgDeptId(nextId);
                                    setForm((prev) => ({ ...prev, departmentName: selected?.name || "", teamName: "" }));
                                  }}
                                  disabled={!canEditDepartment || loadingUserDepartments}
                                >
                                  <option value="">{loadingUserDepartments ? "Loading..." : "Select Department"}</option>
                                  {orgDepartments.map((item) => (<option key={item.id} value={item.id}>{item.name}</option>))}
                                </select>
                              ) : (
                                <input className="form-control" value={form.departmentName} readOnly disabled />
                              )}
                            </div>
                            <div className="mb-3">
                              <label className="form-label">User Designation</label>
                              {canEditTeam ? (
                                <select
                                  className="form-select"
                                  value={form.teamName}
                                  onChange={(e) => setForm((prev) => ({ ...prev, teamName: e.target.value }))}
                                  disabled={!canEditTeam || !orgDeptId || loadingUserDesignations}
                                >
                                  <option value="">{loadingUserDesignations ? "Loading..." : "Select Designation"}</option>
                                  {orgTeams.map((team) => (<option key={team.id} value={team.name}>{team.name}</option>))}
                                </select>
                              ) : (
                                <input className="form-control" value={form.teamName} readOnly disabled />
                              )}
                            </div>
                          </>
                        )}

                        {canEditOrgScope && (
                          <>
                            <div className="mb-3">
                              <label className="form-label">User Branch</label>
                              <select
                                className="form-select"
                                value={orgInstId}
                                onChange={(e) => {
                                  const nextId = e.target.value;
                                  const selected = orgInstitutions.find((item) => String(item.id) === String(nextId));
                                  setOrgInstId(nextId);
                                  setOrgDeptId("");
                                  setForm((prev) => ({ ...prev, institutionName: selected?.name || "", departmentName: "", teamName: "" }));
                                }}
                                disabled={loadingOrgInstitutions}
                              >
                                <option value="">{loadingOrgInstitutions ? "Loading..." : "Select Branch"}</option>
                                {orgInstitutions.map((item) => (<option key={item.id} value={item.id}>{item.name}</option>))}
                              </select>
                            </div>
                            <div className="mb-3">
                              <label className="form-label">User Department</label>
                              <select
                                className="form-select"
                                value={orgDeptId}
                                onChange={(e) => {
                                  const nextId = e.target.value;
                                  const selected = orgDepartments.find((item) => String(item.id) === String(nextId));
                                  setOrgDeptId(nextId);
                                  setForm((prev) => ({ ...prev, departmentName: selected?.name || "", teamName: "" }));
                                }}
                                disabled={!orgInstId || loadingUserDepartments}
                              >
                                <option value="">{loadingUserDepartments ? "Loading..." : "Select Department"}</option>
                                {orgDepartments.map((item) => (<option key={item.id} value={item.id}>{item.name}</option>))}
                              </select>
                            </div>
                            <div className="mb-3">
                              <label className="form-label">User Designation</label>
                              <select
                                className="form-select"
                                value={form.teamName}
                                onChange={(e) => setForm((prev) => ({ ...prev, teamName: e.target.value }))}
                                disabled={!orgDeptId || loadingUserDesignations}
                              >
                                <option value="">{loadingUserDesignations ? "Loading..." : "Select Designation"}</option>
                                {orgTeams.map((team) => (<option key={team.id} value={team.name}>{team.name}</option>))}
                              </select>
                            </div>
                          </>
                        )}
                      </div>


                      {/* Right Column - Password & Actions */}
                      <div className="col-xl-6">

                        {/* Username Field */}
                        <div className="mb-3">
                          <label className="form-label">Username</label>
                          <input
                            className="form-control"
                            placeholder="Enter username"
                            value={form.username || user.username || ""}
                            onChange={(e) => setForm((prev) => ({ ...prev, username: e.target.value }))}
                            disabled={!canEditUsername} // Optional: add permission check
                          />
                        </div>

                        <div className="mb-3">
                          <label className="form-label">New Password</label>
                          <div className="position-relative">
                            <input
                              type={showNewPassword ? "text" : "password"}
                              className="form-control"
                              placeholder="Enter new password"
                              value={form.newPassword}
                              onChange={(e) => setForm((prev) => ({ ...prev, newPassword: e.target.value }))}
                            />
                            <button
                              type="button"
                              className="btn btn-link p-0 text-muted uep-pw-toggle"
                              onClick={() => setShowNewPassword((prev) => !prev)}
                            >
                              <i className={`ti ${showNewPassword ? "ti-eye-off" : "ti-eye"}`} />
                            </button>
                          </div>
                        </div>

                        <div className="mb-4">
                          <label className="form-label">Confirm Password</label>
                          <div className="position-relative">
                            <input
                              type={showConfirmPassword ? "text" : "password"}
                              className="form-control"
                              placeholder="Confirm new password"
                              value={form.confirmPassword}
                              onChange={(e) => setForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                            />
                            <button
                              type="button"
                              className="btn btn-link p-0 text-muted uep-pw-toggle"
                              onClick={() => setShowConfirmPassword((prev) => !prev)}
                            >
                              <i className={`ti ${showConfirmPassword ? "ti-eye-off" : "ti-eye"}`} />
                            </button>
                          </div>
                        </div>

                        <div className="mt-4">
                          <button
                            className="uep-submit-btn"
                            type="button"
                            onClick={handleSave}
                            disabled={loading}
                          >
                            <i className="ti ti-check" /> Submit Changes
                          </button>
                        </div>

                      </div>

                    </div>
                  </div>
                </div>
              </div>

              {/* Col 3 – Right Sidebar */}
              <div className="col-lg-4 d-flex flex-column gap-4">

                {/* Account Overview */}
                <div className="card">
                  <div className="card-body">
                    <div className="uep-panel-title">
                      <i className="ti ti-dots-vertical" /> Account Overview
                    </div>
                    <div className="uep-meta-row uep-status-row">
                      <span className="uep-meta-key uep-status-key">Status</span>
                      <span className="uep-meta-val uep-status-val">
                        {/* Highlighted role badge */}

                        {/* Role change select (admins only) */}
                        {canManageRole && (
                          <select
                            className="form-select form-select-sm profile-role-select"
                            value={allowedRoleOptions.includes(user.role) ? user.role : ""}
                            onChange={(e) => handleRoleChange(e.target.value)}
                          >
                            <option value="" disabled>Change role…</option>
                            {allowedRoleOptions.map((role) => (
                              <option key={role} value={role}>{role}</option>
                            ))}
                          </select>
                        )}
                      </span>
                    </div>
                    <div className="uep-meta-row">
                      <span className="uep-meta-key">Username</span>
                      <span className="uep-meta-val">{user.username || "-"}</span>
                    </div>

                    <div className="uep-meta-row">
                      <span className="uep-meta-key">User ID</span>
                      <span className="uep-meta-val uep-user-id fw-bold">
                        USR-{String(user.id || "000000").padStart(6, "0")}
                      </span>
                    </div>
                    <div className="uep-meta-row">
                      <span className="uep-meta-key">Role</span>
                      <span className={`uep-role-pill role-${(user.role || "").replace(/ /g, "_")} ${["SUPER_ADMIN", "ADMIN", "MANAGER", "TEAM_LEAD", "EMPLOYEE"].includes(user.role) ? "" : "role-default"}`}>
                        <span className="uep-role-dot" />
                        {user.role || "—"}
                      </span>
                    </div>
                    <div className="uep-meta-row">
                      <span className="uep-meta-key">Account Type</span>
                      <span className="uep-meta-val">System User</span>
                    </div>
                    <div className="uep-meta-row">
                      <span className="uep-meta-key">Account Created</span>
                      <span className="uep-meta-val">{user.registeredAt || "-"}</span>
                    </div>
                    <div className="uep-meta-row">
                      <span className="uep-meta-key">Last Login</span>
                      <span className="uep-meta-val">{user.lastLoginAt || "-"}</span>
                    </div>
                    <div className="uep-meta-row">
                      <span className="uep-meta-key">Reg. IP</span>
                      <span className="uep-meta-val"><i className="ti ti-device-desktop" />{user.registeredIp || "-"}</span>
                    </div>
                    <div className="uep-meta-row">
                      <span className="uep-meta-key">Last IP</span>
                      <span className="uep-meta-val"><i className="ti ti-device-desktop" />{user.lastActiveIp || "-"}</span>
                    </div>
                  </div>
                </div>


              </div>
            </div>
          </div>
        )}

        {/* ── Sessions Tab ── */}
        {activeTab === "sessions" && (
          <div className="tab-pane fade show active">
            <div className="card">
              <div className="card-header d-flex align-items-center justify-content-between">
                <h6 className="mb-0">Active Sessions</h6>
                <button
                  className="btn btn-sm btn-danger"
                  onClick={handleDeleteSessions}
                  disabled={sessionSelection.size === 0 || loading}
                >Delete Selected</button>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th className="ps-3">&nbsp;</th>
                        <th>IP Address</th>
                        <th>Persistent</th>
                        <th>Last Update</th>
                        <th>Expires</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sessions.length === 0 ? (
                        <tr><td colSpan={5} className="text-center py-4 text-muted">No sessions found</td></tr>
                      ) : (
                        sessions.map((session) => (
                          <tr key={session.id}>
                            <td className="ps-3">
                              <input
                                type="checkbox"
                                className="form-check-input"
                                checked={sessionSelection.has(session.id)}
                                onChange={() => toggleSessionSelection(session.id)}
                              />
                            </td>
                            <td>{session.ipAddress || "-"}</td>
                            <td>
                              <span className={`badge ${session.persistent ? "bg-success-subtle text-success" : "bg-secondary-subtle text-secondary"}`}>
                                {session.persistent ? "Yes" : "No"}
                              </span>
                            </td>
                            <td>{session.lastUpdateAt || "-"}</td>
                            <td>{session.expiresAt || "-"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Logs Tab ── */}
        {activeTab === "logs" && (
          <div className="tab-pane fade show active">
            <div className="card">
              <div className="card-header">
                <h6 className="mb-0">Activity Logs</h6>
              </div>
              <div className="card-body p-0">
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th className="ps-3">#</th>
                        <th>Event</th>
                        <th>IP Address</th>
                        <th>Time</th>
                      </tr>
                    </thead>
                    <tbody>
                      {logs.length === 0 ? (
                        <tr><td colSpan={4} className="text-center py-4 text-muted">No logs found</td></tr>
                      ) : (
                        logs.map((log, i) => (
                          <tr key={log.id}>
                            <td className="ps-3 text-muted">{i + 1}</td>
                            <td>{log.event || "-"}</td>
                            <td>{log.ipAddress || "-"}</td>
                            <td>{log.eventAt || "-"}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
