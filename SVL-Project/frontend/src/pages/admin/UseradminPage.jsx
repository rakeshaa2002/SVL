import { useEffect, useMemo, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { createPortal } from "react-dom";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import {
  changeUserRole,
  deleteSelectedSessions,
  deleteUser,
  getPendingUsers,
  getUserLogs,
  getUserSessions,
  getUsers,
  setUserActive,
} from "../../api/userAdminApi";
import { getUserDepartments, getUserDesignations } from "../../api/userPermissionsApi";
import { getInstitutions, getUserOrgSelection } from "../../api/orgHierarchyApi";
import { extractApiErrorMessage } from "../../utils/errorMessage";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../components/system/ToastProvider";
import "./LeadsPage.css";
import "./UseradminPage.css";
import PageSizeSelector from "../../components/admin/PageSizeSelector";
import ConfirmDialog from "../../components/system/ConfirmDialog";

const FALLBACK_ROLES = ["SUPER_ADMIN", "ADMIN", "MANAGER", "TEAM_LEAD", "EMPLOYEE"];
const ENV_ROLE_OPTIONS = String(import.meta.env.VITE_ROLE_OPTIONS || "").trim();
const ROLE_OPTIONS = ENV_ROLE_OPTIONS
  ? ENV_ROLE_OPTIONS.split(",").map((r) => r.trim()).filter(Boolean)
  : FALLBACK_ROLES;

const ROLE_ASSIGNMENT_OPTIONS = {
  SUPER_ADMIN: ["ADMIN", "MANAGER", "TEAM_LEAD", "EMPLOYEE"],
  ADMIN: ["MANAGER", "TEAM_LEAD", "EMPLOYEE"],
  MANAGER: ["TEAM_LEAD", "EMPLOYEE"],
  TEAM_LEAD: ["EMPLOYEE"],
};

const INITIAL_FILTERS = {
  search: "",
  role: "",
  status: "",
  institution: "",
  department: "",
  team: "",
};

const normalizeText = (value) => String(value || "").trim().toLowerCase();
const sameText = (left, right) => normalizeText(left) === normalizeText(right);

function UseradminPage() {
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();
  const { showSuccess, showError } = useToast();
  const currentRole = String(currentUser?.role || "").toUpperCase();

  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [loading, setLoading] = useState(false);

  const [saving, setSaving] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [sessionSelection, setSessionSelection] = useState(new Set());
  const [userLogs, setUserLogs] = useState([]);
  const [pendingRows, setPendingRows] = useState([]);
  const [pendingPage, setPendingPage] = useState(0);
  const [pendingSize, setPendingSize] = useState(10);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("users");

  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  const columnPreferencesKey = `useradmin_visible_cols_${currentUser?.id || currentUser?.username || 'default'}`;

  const [visibleCols, setVisibleCols] = useState(() => {
    try {
      const saved = localStorage.getItem(columnPreferencesKey);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn("Could not load column preferences:", e);
    }
    return {
      username: true,
      role: true,
      email: true,
      branch: true,
      department: true,
      team: true,
      actions: true
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(columnPreferencesKey, JSON.stringify(visibleCols));
    } catch (e) {
      console.warn("Could not save column preferences:", e);
    }
  }, [visibleCols, columnPreferencesKey]);


  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [orgLoading, setOrgLoading] = useState(false);

  const [institutionId, setInstitutionId] = useState("");
  const [userDepartmentId, setUserDepartmentId] = useState("");

  const [institutions, setInstitutions] = useState([]);
  const [userDepartments, setUserDepartments] = useState([]);
  const [userDesignations, setUserDesignations] = useState([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const payload = await getUsers(0, 5000); // Fetch all for client-side filtering/pagination
      setRows(payload.items || []);
      setPage(0);
      setSelectedIds(new Set());
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to load users"));
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  const loadPending = async () => {
    setPendingLoading(true);
    try {
      const payload = await getPendingUsers(0, 5000); // Fetch all for client-side filtering/pagination
      setPendingRows(payload.items || []);
      setPendingPage(0);
      setSelectedIds(new Set());
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to load pending users"));
      setPendingRows([]);
    } finally {
      setPendingLoading(false);
    }
  };

  useEffect(() => {
    load();
    loadPending();
  }, []);

  // Load Physical Branches
  useEffect(() => {
    let isMounted = true;
    const loadInstitutions = async () => {
      setOrgLoading(true);
      try {
        const data = await getInstitutions();
        if (!isMounted) return;
        setInstitutions(Array.isArray(data) ? data : []);

        const currentInstitutionName = currentUser?.institution || "";
        if (currentInstitutionName) {
          const match = data.find(
            (item) => String(item.name || "").toLowerCase() === String(currentInstitutionName).toLowerCase()
          );
          if (match) {
            setInstitutionId(String(match.id));
          }
        }
      } catch (e) {
        if (isMounted) showError(extractApiErrorMessage(e, "Failed to load branches"));
      } finally {
        if (isMounted) setOrgLoading(false);
      }
    };
    loadInstitutions();
    return () => {
      isMounted = false;
    };
  }, [currentUser?.institution]);

  // Load User Configuration Data Scopes on Mount
  useEffect(() => {
    let isMounted = true;
    const loadUserSelection = async () => {
      if (!currentUser?.id) return;
      try {
        const selection = await getUserOrgSelection(currentUser.id);
        if (!isMounted || !selection) return;
        if (selection.institutionId) setInstitutionId(String(selection.institutionId));
      } catch (e) {
        if (isMounted) showError(extractApiErrorMessage(e, "Failed to load org selections"));
      }
    };
    loadUserSelection();
    return () => {
      isMounted = false;
    };
  }, [currentUser?.id]);

  // Fetch departments when branch changes
  useEffect(() => {
    let isMounted = true;
    const loadUserDepartments = async () => {
      if (!institutionId) {
        setUserDepartments([]);
        return;
      }
      setOrgLoading(true);
      try {
        const data = await getUserDepartments(institutionId);
        if (!isMounted) return;
        setUserDepartments(Array.isArray(data) ? data : []);

        const currentDeptName = currentUser?.departmentName || "";
        if (currentDeptName && currentRole !== "SUPER_ADMIN") {
          const match = data.find((item) => sameText(item.name, currentDeptName));
          if (match) setUserDepartmentId(String(match.id));
        }
      } catch (e) {
        if (isMounted) showError(extractApiErrorMessage(e, "Failed to load user departments"));
      } finally {
        if (isMounted) setOrgLoading(false);
      }
    };
    loadUserDepartments();
    return () => {
      isMounted = false;
    };
  }, [institutionId, currentUser?.departmentName, currentRole]);

  // Fetch designations when department changes
  useEffect(() => {
    let isMounted = true;
    const loadUserDesignations = async () => {
      if (!institutionId || !userDepartmentId) {
        setUserDesignations([]);
        return;
      }
      setOrgLoading(true);
      try {
        const data = await getUserDesignations(userDepartmentId);
        if (!isMounted) return;
        setUserDesignations(Array.isArray(data) ? data : []);
      } catch (e) {
        if (isMounted) showError(extractApiErrorMessage(e, "Failed to load user designations"));
      } finally {
        if (isMounted) setOrgLoading(false);
      }
    };
    loadUserDesignations();
    return () => {
      isMounted = false;
    };
  }, [institutionId, userDepartmentId]);

  const canAccessPage = useMemo(() => {
    return currentRole && currentRole !== "EMPLOYEE";
  }, [currentRole]);

  const isSameBranch = (row) => !currentUser?.institution || sameText(row?.institution, currentUser?.institution);
  const isSameDepartment = (row) => !currentUser?.departmentName || sameText(row?.departmentName, currentUser?.departmentName);
  const isSameTeam = (row) => !currentUser?.team || sameText(row?.team, currentUser?.team);

  // Mapping roles to hierarchical rank for comparison
  const getRoleRank = (r) => {
    switch (String(r || "").toUpperCase()) {
      case "SUPER_ADMIN": return 5;
      case "ADMIN": return 4;
      case "MANAGER": return 3;
      case "TEAM_LEAD": return 2;
      case "EMPLOYEE": return 1;
      case "CUSTOMER": return 0;
      default: return 0;
    }
  };

  const getRoleBadgeClass = (role, active) => {
    const base = "badge rounded-pill px-3 py-2 fw-bold shadow-sm";
    if (!active) return `${base} bg-danger text-white`;

    const r = String(role || "").toUpperCase();
    if (r === "SUPER_ADMIN") return `${base} bg-dark text-white`;
    if (r === "ADMIN") return `${base} bg-primary text-white`;
    if (r === "MANAGER") return `${base} bg-info text-white`;
    if (r === "TEAM_LEAD") return `${base} bg-warning text-dark`; // Warning is typically light
    if (r === "EMPLOYEE") return `${base} bg-success text-white`;
    if (r === "CUSTOMER") return `${base} bg-secondary text-white`;
    return `${base} bg-light text-dark`;
  };

  const canSeeUser = (row) => {
    const role = String(currentUser?.role || "").toUpperCase();
    const targetRole = String(row?.role || "").toUpperCase();

    // SUPER_ADMIN accounts are excluded from the frontend list completely
    if (targetRole === "SUPER_ADMIN") return false;

    if (role === "SUPER_ADMIN") return true;

    // Core rule: Users can only see roles strictly *lower* than their own rank.
    if (getRoleRank(targetRole) >= getRoleRank(role)) {
      return false;
    }

    if (targetRole === "CUSTOMER") {
      return ["ADMIN", "MANAGER", "TEAM_LEAD"].includes(role);
    }
    if (role === "ADMIN") return isSameBranch(row);
    if (role === "MANAGER") return isSameDepartment(row);
    if (role === "TEAM_LEAD") return isSameTeam(row);

    return false;
  };

  const visibleRows = useMemo(() => rows.filter(canSeeUser), [rows, currentUser]);
  const visiblePendingRows = useMemo(() => pendingRows.filter(canSeeUser), [pendingRows, currentUser]);

  const ordered = useMemo(() => [...visibleRows].sort((a, b) => {
    const rankA = getRoleRank(a.role);
    const rankB = getRoleRank(b.role);
    if (rankA !== rankB) return rankB - rankA;
    return (b.id || 0) - (a.id || 0);
  }), [visibleRows]);

  const orderedPending = useMemo(() => [...visiblePendingRows].sort((a, b) => {
    const rankA = getRoleRank(a.role);
    const rankB = getRoleRank(b.role);
    if (rankA !== rankB) return rankB - rankA;
    return (b.id || 0) - (a.id || 0);
  }), [visiblePendingRows]);

  const roleOptions = useMemo(() => {
    if (currentRole === "SUPER_ADMIN") return [...FALLBACK_ROLES];
    return ROLE_ASSIGNMENT_OPTIONS[currentRole] || [];
  }, [currentRole]);

  const applyFilters = (targetRows) => {
    const searchTerm = filters.search.trim().toLowerCase();
    return targetRows.filter((row) => {
      if (searchTerm) {
        const haystack = [row.username, row.email, row.firstName, row.lastName].filter(Boolean).join(" ").toLowerCase();
        if (!haystack.includes(searchTerm)) return false;
      }

      if (filters.status) {
        if (Boolean(row.active) !== (filters.status === "ACTIVE")) return false;
      }

      if (currentRole === "SUPER_ADMIN" || currentRole === "ADMIN") {
        if (filters.institution && !sameText(row.institution, filters.institution)) return false;
        if (filters.role && row.role !== filters.role) return false;
        if (filters.department && !sameText(row.departmentName, filters.department)) return false;
        if (filters.team && !sameText(row.team, filters.team)) return false;
      } else if (currentRole === "MANAGER") {
        if (filters.team && !sameText(row.team, filters.team)) return false;
      }

      return true;
    });
  };

  const filteredRows = useMemo(() => applyFilters(ordered), [ordered, filters, currentRole]);
  const filteredPending = useMemo(() => applyFilters(orderedPending), [orderedPending, filters, currentRole]);

  const getActiveTabRows = () => {
    if (activeTab === "users") {
      return filteredRows.filter(r => r.role !== "CUSTOMER");
    } else if (activeTab === "customers") {
      return filteredRows.filter(r => r.role === "CUSTOMER");
    } else if (activeTab === "pending") {
      return filteredPending;
    }
    return [];
  };

  // Derived Pagination State
  const activeTabAllRows = getActiveTabRows();
  const currentTotalElements = activeTabAllRows.length;
  const currentTotalPages = Math.max(1, Math.ceil(currentTotalElements / size));
  const activeTabPaginatedRows = activeTabAllRows.slice(page * size, (page + 1) * size);

  const pendingTotalElements = filteredPending.length;
  const pendingTotalPages = Math.max(1, Math.ceil(pendingTotalElements / pendingSize));
  const pendingPaginatedRows = filteredPending.slice(pendingPage * pendingSize, (pendingPage + 1) * pendingSize);

  const baseFacetRows = useMemo(() => {
    if (activeTab === "users") return ordered.filter(r => r.role !== "CUSTOMER");
    if (activeTab === "customers") return ordered.filter(r => r.role === "CUSTOMER");
    if (activeTab === "pending") return orderedPending;
    return [];
  }, [activeTab, ordered, orderedPending]);

  const dynamicRoleCounts = useMemo(() => {
    const counts = {};
    baseFacetRows.forEach(row => {
      const r = row.role;
      if (r) counts[r] = (counts[r] || 0) + 1;
    });
    return counts;
  }, [baseFacetRows]);

  const dynamicBranchCounts = useMemo(() => {
    const counts = {};
    baseFacetRows.forEach(row => {
      const b = row.institution;
      if (b && typeof b === 'string' && b.trim()) counts[b.trim()] = (counts[b.trim()] || 0) + 1;
    });
    return Object.entries(counts).map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name));
  }, [baseFacetRows]);

  const dynamicDeptCounts = useMemo(() => {
    const counts = {};
    baseFacetRows.forEach(row => {
      const d = row.departmentName;
      if (d && typeof d === 'string' && d.trim()) counts[d.trim()] = (counts[d.trim()] || 0) + 1;
    });
    return Object.entries(counts).map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name));
  }, [baseFacetRows]);

  const dynamicTeamCounts = useMemo(() => {
    const counts = {};
    baseFacetRows.forEach(row => {
      const t = row.team;
      if (t && typeof t === 'string' && t.trim()) counts[t.trim()] = (counts[t.trim()] || 0) + 1;
    });
    return Object.entries(counts).map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name));
  }, [baseFacetRows]);

  const handleFilterChange = (key, value) => {
    setFilters(p => ({ ...p, [key]: value }));
    // When a facet is selected, it immediately filters itself out of the list and destroying the node,
    // thereby breaking the event bubble that Bootstrap relies on to auto-collapse the menu.
    // This timeout dispatches a safe cleanup click to force the collapse.
    setTimeout(() => {
      document.body.click();
    }, 10);
  };

  const allowedAssignRoles = useMemo(() => {
    const configured = new Set(ROLE_OPTIONS.map((role) => String(role || "").trim().toUpperCase()));
    return (ROLE_ASSIGNMENT_OPTIONS[currentRole] || []).filter((role) => configured.has(role));
  }, [currentRole]);

  const openCreate = () => navigate("/useradmin/create");
  const openEdit = (row) => row?.id && navigate(`/user-edit/${row.id}`, { state: { user: row } });

  const handleToggleActive = async (row) => {
    setSaving(true);
    try {
      await setUserActive(row.id, !row.active);
      showSuccess(row.active ? "User deactivated" : "User activated");
      await load();
      await loadPending();
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to update status"));
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (row, role) => {
    if (!allowedAssignRoles.includes(role)) {
      showError("You are not allowed to assign this role");
      return;
    }
    setSaving(true);
    try {
      await changeUserRole(row.id, role);
      showSuccess("Role updated");
      await load();
      await loadPending();
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to update role"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row) => {
    if (!row?.id) return;
    setUserToDelete(row);
    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = async () => {
    if (!userToDelete?.id) return;
    setSaving(true);
    try {
      await deleteUser(userToDelete.id);
      showSuccess("User deleted");
      await load();
      await loadPending();
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to delete user"));
    } finally {
      setSaving(false);
      setShowDeleteConfirm(false);
      setUserToDelete(null);
    }
  };

  // Selection Checkbox Logic
  const handleSelectAll = (checked) => {
    const list = getActiveTabRows();
    if (checked) {
      setSelectedIds(new Set(list.map(r => r.id)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleSelectRow = (id, checked) => {
    const next = new Set(selectedIds);
    if (checked) {
      next.add(id);
    } else {
      next.delete(id);
    }
    setSelectedIds(next);
  };

  // Bulk Actions
  const handleBulkToggleActive = async (active) => {
    setSaving(true);
    try {
      await Promise.all(Array.from(selectedIds).map(id => setUserActive(id, active)));
      showSuccess(active ? "Selected users activated" : "Selected users deactivated");
      setSelectedIds(new Set());
      await load();
      await loadPending();
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to update selected users"));
    } finally {
      setSaving(false);
    }
  };

  const handleBulkDelete = async () => {
    setSaving(true);
    try {
      await Promise.all(Array.from(selectedIds).map(id => deleteUser(id)));
      showSuccess("Selected users deleted");
      setSelectedIds(new Set());
      await load();
      await loadPending();
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to delete selected users"));
    } finally {
      setSaving(false);
      setShowBulkDeleteConfirm(false);
    }
  };

  // Export methods
  const getTargetRows = () => {
    const all = getActiveTabRows();
    return selectedIds.size > 0
      ? all.filter(r => selectedIds.has(r.id))
      : all;
  };

  const isUserOrCustomerTab = () => activeTab === "users" || activeTab === "customers";

  const exportExcel = () => {
    const targetRows = getTargetRows();
    const data = isUserOrCustomerTab()
      ? targetRows.map(r => ({
        Username: r.username,
        "System Role": r.role,
        "E-mail": r.email,
        Branch: r.institution,
        Department: r.departmentName,
        Team: r.team
      }))
      : targetRows.map(r => ({
        Username: r.username,
        Status: "Pending",
        "E-mail": r.email,
        Registered: r.registeredAt
      }));

    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Users");
    XLSX.writeFile(workbook, `users-${activeTab}-${Date.now()}.xlsx`);
  };

  const exportCsv = () => {
    const targetRows = getTargetRows();
    const headers = isUserOrCustomerTab()
      ? ["Username", "System Role", "E-mail", "Branch", "Department", "Team"]
      : ["Username", "Status", "E-mail", "Registered"];
    const csvContent = [
      headers.join(","),
      ...targetRows.map(r => isUserOrCustomerTab() ? [
        `"${(r.username || '').replace(/"/g, '""')}"`,
        `"${(r.role || '').replace(/"/g, '""')}"`,
        `"${(r.email || '').replace(/"/g, '""')}"`,
        `"${(r.institution || '').replace(/"/g, '""')}"`,
        `"${(r.departmentName || '').replace(/"/g, '""')}"`,
        `"${(r.team || '').replace(/"/g, '""')}"`
      ].join(",") : [
        `"${(r.username || '').replace(/"/g, '""')}"`,
        `"Pending"`,
        `"${(r.email || '').replace(/"/g, '""')}"`,
        `"${(r.registeredAt || '').replace(/"/g, '""')}"`
      ].join(","))
    ].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `users-${activeTab}-${Date.now()}.csv`;
    link.click();
  };

  const exportPdf = () => {
    const targetRows = getTargetRows();
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });

    // Premium Header Bar
    doc.setFillColor(30, 41, 59);
    doc.rect(0, 0, doc.internal.pageSize.width, 8, 'F');

    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.setTextColor(30, 41, 59);
    doc.text(isUserOrCustomerTab() ? "System Users Report" : "Pending Users Report", 40, 50);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 40, 70);
    doc.text(`Total Records: ${targetRows.length}`, 40, 85);

    const headers = isUserOrCustomerTab()
      ? [["Username", "System Role", "E-mail", "Branch", "Department", "Team"]]
      : [["Username", "Status", "E-mail", "Registered"]];

    const body = targetRows.map(r => isUserOrCustomerTab() ? [
      r.username || '-',
      (r.role || '').replace(/_/g, ' ') || '-',
      r.email || '-',
      r.institution || '-',
      r.departmentName || '-',
      r.team || '-'
    ] : [
      r.username || '-',
      'Pending',
      r.email || '-',
      r.registeredAt || '-'
    ]);

    autoTable(doc, {
      head: headers,
      body,
      startY: 110,
      theme: 'striped',
      styles: {
        font: "helvetica",
        fontSize: 9,
        cellPadding: 8,
        textColor: [51, 65, 85],
        lineColor: [226, 232, 240],
        lineWidth: 0.5,
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontSize: 10,
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      margin: { left: 40, right: 40, bottom: 40 }
    });

    // Pagination Footer
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFont("helvetica", "italic");
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `Page ${i} of ${pageCount}`,
        doc.internal.pageSize.width - 40,
        doc.internal.pageSize.height - 20,
        { align: 'right' }
      );
    }

    doc.save(`users-${activeTab}-${Date.now()}.pdf`);
  };

  const loadUserDetails = async (row) => {
    if (!row?.id) return;
    setSelectedUser(row);
    setSessions([]);
    setUserLogs([]);
    setSessionSelection(new Set());
    try {
      const [sessionsData, logsData] = await Promise.all([
        getUserSessions(row.id),
        getUserLogs(row.id),
      ]);
      setSessions(Array.isArray(sessionsData) ? sessionsData : []);
      setUserLogs(Array.isArray(logsData) ? logsData : []);
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to load user details"));
    }
  };

  const toggleSessionSelection = (id) => {
    setSessionSelection((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDeleteSessions = async () => {
    if (!selectedUser?.id || sessionSelection.size === 0) return;
    setSaving(true);
    try {
      await deleteSelectedSessions(selectedUser.id, Array.from(sessionSelection));
      showSuccess("Sessions deleted");
      await loadUserDetails(selectedUser);
    } catch (e) {
      showError(extractApiErrorMessage(e, "Failed to delete sessions"));
    } finally {
      setSaving(false);
    }
  };

  // Compute active badge counter for filters button indicator
  const activeFilterCount = useMemo(() => {
    return Object.keys(filters).filter(k => k !== "search" && filters[k] !== "").length;
  }, [filters]);

  if (!canAccessPage) {
    return (
      <div className="content">
        <div className="card">
          <div className="card-body">
            <h4 className="mb-1">Unauthorized</h4>
            <p className="mb-0">You do not have access to this page.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="content user-admin-page">


      {/* Slide Sidebar Backdrop Overlay */}
      <div
        className={`filter-sidebar-overlay ${isFilterOpen ? "is-visible" : ""}`}
        onClick={() => setIsFilterOpen(false)}
      />

      {/* Slide Filter Sidebar */}
      <div className={`filter-sidebar ${isFilterOpen ? "is-open" : ""}`}>
        <div className="filter-sidebar-header">
          <h5 className="mb-0 d-flex align-items-center gap-2">
            <i className="ti ti-filter icon-lg" /> Filter Criteria
          </h5>
          <button type="button" className="btn-close" onClick={() => setIsFilterOpen(false)} aria-label="Close" />
        </div>

        <div className="filter-sidebar-body d-flex flex-column gap-3">


          {currentRole === "SUPER_ADMIN" && (
            <div>
              <label className="form-label">Target Branch</label>
              <select
                className="form-select"
                value={filters.institution}
                onChange={(e) => {
                  const val = e.target.value;
                  setFilters((prev) => ({ ...prev, institution: val, department: "", team: "" }));
                  if (val) {
                    const inst = institutions.find((i) => sameText(i.name, val));
                    if (inst) setInstitutionId(String(inst.id));
                  } else {
                    setInstitutionId("");
                  }
                  setUserDepartmentId("");
                }}
              >
                <option value="">Select Branch</option>
                {institutions.map((inst) => (
                  <option key={inst.id} value={inst.name}>{inst.name}</option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="form-label">User Department</label>
            <select
              className="form-select"
              value={filters.department}
              onChange={(e) => {
                const val = e.target.value;
                setFilters((prev) => ({ ...prev, department: val, team: "" }));
                if (val) {
                  const dept = userDepartments.find((d) => sameText(d.name, val));
                  if (dept) setUserDepartmentId(String(dept.id));
                } else {
                  setUserDepartmentId("");
                }
              }}
              disabled={currentRole === "MANAGER" || (currentRole === "SUPER_ADMIN" ? !filters.institution : !institutionId)}
            >
              <option value="">Select User Department</option>
              {userDepartments.map((dept) => (
                <option key={dept.id} value={dept.name}>{dept.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">User Designation</label>
            <select
              className="form-select"
              value={filters.team}
              onChange={(e) => setFilters((prev) => ({ ...prev, team: e.target.value }))}
              disabled={currentRole === "SUPER_ADMIN" ? !filters.department : !userDepartmentId}
            >
              <option value="">Select User Designation</option>
              {userDesignations.map((desig) => (
                <option key={desig.id} value={desig.name}>{desig.name}</option>
              ))}
            </select>
          </div>

          {["SUPER_ADMIN", "ADMIN"].includes(currentRole) && (
            <div>
              <label className="form-label">System Role Access</label>
              <select
                className="form-select"
                value={filters.role}
                onChange={(e) => setFilters((prev) => ({ ...prev, role: e.target.value }))}
              >
                <option value="">All Roles</option>
                {roleOptions
                  .filter((val) => (currentRole === "ADMIN" ? val !== "SUPER_ADMIN" : true))
                  .map((value) => (
                    <option key={value} value={value}>{value.replace(/_/g, " ")}</option>
                  ))}
              </select>
            </div>
          )}
        </div>

        <div className="filter-sidebar-footer">
          <button
            type="button"
            className="btn btn-primary w-100"
            onClick={() => setIsFilterOpen(false)}
          >
            Apply Filters
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary w-100"
            onClick={() => {
              setFilters({ ...INITIAL_FILTERS, search: filters.search });
              if (currentRole === "SUPER_ADMIN") setInstitutionId("");
              setUserDepartmentId("");
            }}
          >
            Reset
          </button>
        </div>
      </div>

      {/* Custom Header Card */}
      <div className="card border-0 shadow-sm mb-4 bg-white admin-card">
        <div className="card-body p-4 d-flex justify-content-between align-items-center flex-wrap gap-3">
          <div>
            <h3 className="fw-bold mb-1 text-slate-800 admin-page-title">User Admin</h3>
            <nav aria-label="breadcrumb">
              <ol className="breadcrumb mb-0 admin-breadcrumb">
                <li className="breadcrumb-item">
                  <Link to="/admin-dashboard" className="text-muted text-decoration-none">
                    <i className="ti ti-smart-home" />
                  </Link>
                </li>
                <li className="breadcrumb-item text-muted">Admin</li>
                <li className="breadcrumb-item active text-primary" aria-current="page">User Admin</li>
              </ol>
            </nav>
          </div>
          <div className="d-flex align-items-center gap-2">
            <button
              type="button"
              className="btn btn-admin-primary d-flex align-items-center gap-2"

              onClick={openCreate}
            >
              <i className="ti ti-plus icon-md" />
              Add User
            </button>
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="card border-0 shadow-sm bg-white admin-card">
        {/* Category Tabs Interface */}
        <div className="border-bottom bg-light px-3 pt-2">
          <ul className="nav nav-tabs border-0" role="tablist">
            {["users", "customers", "pending"].map((tab) => (
              <li className="nav-item" key={tab}>
                <button
                  className={`nav-link nav-link-tab border-0 text-capitalize ${activeTab === tab ? "active bg-white fw-bold text-primary" : "text-muted"}`}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab);
                    setSelectedIds(new Set());
                  }}
                >
                  {tab === "users" ? "User Table" : tab === "customers" ? "Customer Users" : tab === "pending" ? "Awaiting Activation" : tab}
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* NEW Inline Filter Ribbon matching requested design */}
        <div className="px-3 py-2 border-bottom d-flex align-items-center flex-wrap gap-2 bg-white">

          <div className="d-flex align-items-center flex-shrink-0 filter-search-container">
            <span className="d-flex align-items-center filter-search-icon">
              <i className="ti ti-search icon-md" />
            </span>
            <input
              type="text"
              className="form-control flex-grow-1 filter-search-input px-2"
              placeholder="Search users..."
              value={filters.search}
              onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
            />
          </div>



          <div className="dropdown flex-shrink-0">
            <button className={`btn btn-white border d-flex align-items-center gap-2 filter-btn ${filters.role ? 'filter-active' : ''}`} data-bs-toggle="dropdown">
              {filters.role ? filters.role.replace(/_/g, " ") : "All Roles"}
              <span className="badge rounded-pill filter-badge">
                {filters.role ? (dynamicRoleCounts[filters.role] || 0) : Object.keys(dynamicRoleCounts).filter(val => currentRole === "ADMIN" ? val !== "SUPER_ADMIN" : true).length}
              </span>
            </button>
            <ul className="dropdown-menu shadow-sm border-0 dropdown-menu-scrollable-sm">
              <li><button className="dropdown-item text-danger" onClick={() => handleFilterChange("role", "")}>Clear Role</button></li>
              <li><hr className="dropdown-divider" /></li>
              {Object.entries(dynamicRoleCounts)
                .filter(([val]) => (currentRole === "ADMIN" ? val !== "SUPER_ADMIN" : true))
                .filter(([val]) => val !== filters.role)
                .sort(([valA], [valB]) => getRoleRank(valA) - getRoleRank(valB))
                .map(([value, count]) => (
                  <li key={value}>
                    <button className="dropdown-item d-flex justify-content-between align-items-center" onClick={() => handleFilterChange("role", value)}>
                      <span>{value.replace(/_/g, " ")}</span>
                      <span className="badge rounded-pill bg-light text-muted border border-secondary border-opacity-10">{count}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </div>

          <div className="dropdown flex-shrink-0">
            <button className={`btn btn-white border d-flex align-items-center gap-2 filter-btn ${filters.institution ? 'filter-active' : ''}`} data-bs-toggle="dropdown">
              {filters.institution ? filters.institution : "All Branches"}
              <span className="badge rounded-pill filter-badge">
                {filters.institution ? (dynamicBranchCounts.find(b => b.name === filters.institution)?.count || 0) : dynamicBranchCounts.length}
              </span>
            </button>
            <ul className="dropdown-menu shadow-sm border-0 dropdown-menu-scrollable">
              <li><button className="dropdown-item text-danger" onClick={() => handleFilterChange("institution", "")}>Clear Branch</button></li>
              <li><hr className="dropdown-divider" /></li>
              {dynamicBranchCounts
                .filter(b => b.name !== filters.institution)
                .map(({ name, count }) => (
                  <li key={name}>
                    <button className="dropdown-item d-flex justify-content-between align-items-center" onClick={() => handleFilterChange("institution", name)}>
                      <span className="text-truncate flex-grow-1 dropdown-item-text" title={name}>{name}</span>
                      <span className="badge rounded-pill bg-light text-muted border border-secondary border-opacity-10 ms-2">{count}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </div>

          <div className="dropdown flex-shrink-0">
            <button className={`btn btn-white border d-flex align-items-center gap-2 filter-btn ${filters.department ? 'filter-active' : ''}`} data-bs-toggle="dropdown">
              {filters.department ? filters.department : "All Depts"}
              <span className="badge rounded-pill filter-badge">
                {filters.department ? (dynamicDeptCounts.find(d => d.name === filters.department)?.count || 0) : dynamicDeptCounts.length}
              </span>
            </button>
            <ul className="dropdown-menu shadow-sm border-0 dropdown-menu-scrollable">
              <li><button className="dropdown-item text-danger" onClick={() => handleFilterChange("department", "")}>Clear Department</button></li>
              <li><hr className="dropdown-divider" /></li>
              {dynamicDeptCounts
                .filter(d => d.name !== filters.department)
                .map(({ name, count }) => (
                  <li key={name}>
                    <button className="dropdown-item d-flex justify-content-between align-items-center" onClick={() => handleFilterChange("department", name)}>
                      <span className="text-truncate flex-grow-1 dropdown-item-text" title={name}>{name}</span>
                      <span className="badge rounded-pill bg-light text-muted border border-secondary border-opacity-10 ms-2">{count}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </div>

          <div className="dropdown flex-shrink-0">
            <button className={`btn btn-white border d-flex align-items-center gap-2 filter-btn ${filters.team ? 'filter-active' : ''}`} data-bs-toggle="dropdown">
              {filters.team ? filters.team : "All Teams"}
              <span className="badge rounded-pill filter-badge">
                {filters.team ? (dynamicTeamCounts.find(t => t.name === filters.team)?.count || 0) : dynamicTeamCounts.length}
              </span>
            </button>
            <ul className="dropdown-menu shadow-sm border-0 dropdown-menu-scrollable">
              <li><button className="dropdown-item text-danger" onClick={() => handleFilterChange("team", "")}>Clear Team</button></li>
              <li><hr className="dropdown-divider" /></li>
              {dynamicTeamCounts
                .filter(t => t.name !== filters.team)
                .map(({ name, count }) => (
                  <li key={name}>
                    <button className="dropdown-item d-flex justify-content-between align-items-center" onClick={() => handleFilterChange("team", name)}>
                      <span className="text-truncate flex-grow-1 dropdown-item-text" title={name}>{name}</span>
                      <span className="badge rounded-pill bg-light text-muted border border-secondary border-opacity-10 ms-2">{count}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </div>

          <div className="ms-auto d-flex align-items-center gap-2">
            <div className="dropdown flex-shrink-0">
              <button className="btn btn-white border d-flex align-items-center gap-2 columns-btn" data-bs-toggle="dropdown" data-bs-auto-close="outside">
                <i className="ti ti-layout-columns" /> Columns <i className="ti ti-chevron-down text-muted icon-sm" />
              </button>
              <ul className="dropdown-menu dropdown-menu-end shadow-sm border-0 p-2 dropdown-menu-min-180">
                <li>
                  <button
                    className="dropdown-item text-primary fw-medium mb-1 d-flex align-items-center justify-content-center gap-2 reset-columns-btn"
                    onClick={() => setVisibleCols({ username: true, role: true, email: true, branch: true, department: true, team: true, actions: true })}
                  >
                    <i className="ti ti-refresh icon-md"></i> Reset Defaults
                  </button>
                </li>
                <li><hr className="dropdown-divider mb-2 mt-1" /></li>
                {Object.keys(visibleCols).map(colKey => (
                  <li key={colKey}>
                    <div className="form-check px-3 py-1 m-0 d-flex align-items-center gap-3">
                      <input
                        className="form-check-input m-0 shadow-none border-secondary border-opacity-25 column-checkbox"
                        type="checkbox"
                        checked={visibleCols[colKey]}
                        onChange={() => setVisibleCols(p => ({ ...p, [colKey]: !p[colKey] }))}
                        id={`col-${colKey}`}
                      />
                      <label className="form-check-label text-capitalize m-0 flex-grow-1 column-label" htmlFor={`col-${colKey}`}>
                        {colKey}
                      </label>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {(activeTab === "users" || activeTab === "customers" || activeTab === "pending") && (
              <div className="dropdown flex-shrink-0">
                <button
                  className="btn btn-white border d-flex align-items-center gap-2 dropdown-toggle btn-download-export" type="button" data-bs-toggle="dropdown" aria-expanded="false"

                >
                  <i className="ti ti-download" />
                </button>
                <ul className="dropdown-menu dropdown-menu-end shadow border-0">
                  <li><button className="dropdown-item" onClick={exportExcel}>Excel (.xlsx)</button></li>
                  <li><button className="dropdown-item" onClick={exportCsv}>CSV (.csv)</button></li>
                  <li><button className="dropdown-item" onClick={exportPdf}>PDF (.pdf)</button></li>
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Tab Content Panes Container */}
        <div className="tab-content">
          {(activeTab === "users" || activeTab === "customers") && (
            <div className="tab-pane fade show active">
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0 text-nowrap">
                  <thead className="table-light">
                    <tr>
                      <th className="w-40px ps-3 text-center">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={getActiveTabRows().length > 0 && getActiveTabRows().every(r => selectedIds.has(r.id))}
                          onChange={(e) => handleSelectAll(e.target.checked)}
                        />
                      </th>
                      <th style={{ minWidth: 60 }}>#</th>
                      {visibleCols.username && <th>Username</th>}
                      {visibleCols.role && <th>User Role</th>}
                      {visibleCols.email && <th>E-mail</th>}
                      {visibleCols.branch && <th>Branch</th>}
                      {visibleCols.department && <th>Department</th>}
                      {visibleCols.team && <th>Team</th>}
                      {visibleCols.actions && <th className="text-center">Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr><td colSpan={9} className="text-center py-4">Loading user metrics...</td></tr>
                    ) : activeTabPaginatedRows.length === 0 ? (
                      <tr><td colSpan={9} className="text-center py-4 text-muted">No users found matching selections</td></tr>
                    ) : (
                      activeTabPaginatedRows.map((row, index) => (
                        <tr key={row.id}>
                          <td className="ps-3 text-center">
                            <input
                              type="checkbox"
                              className="form-check-input"
                              checked={selectedIds.has(row.id)}
                              onChange={(e) => handleSelectRow(row.id, e.target.checked)}
                            />
                          </td>
                          <td className="text-center text-muted fw-medium">{(page * size) + index + 1}</td>
                          {visibleCols.username && <td className="fw-semibold text-slate-800">{row.username || "-"}</td>}
                          {visibleCols.role && <td>
                            <span className={`${getRoleBadgeClass(row.role, row.active)} tracking-wide`}>
                              {(row.role || "User").replace(/_/g, ' ')}
                            </span>
                          </td>}
                          {visibleCols.email && <td>{row.email || "-"}</td>}
                          {visibleCols.branch && <td>{row.institution || "-"}</td>}
                          {visibleCols.department && <td>{row.departmentName || "-"}</td>}
                          {visibleCols.team && <td>{row.team || "-"}</td>}
                          {visibleCols.actions && <td className="text-center">
                            <div className="d-flex align-items-center justify-content-center gap-2">
                              <button className="btn btn-sm btn-icon bg-primary-subtle text-primary border-primary border-opacity-25" onClick={() => openEdit(row)} title="Edit Details">
                                <i className="ti ti-edit" />
                              </button>

                              <button className={`btn btn-sm btn-icon border-opacity-25 ${row.active ? "bg-warning-subtle text-warning border-warning" : "bg-success-subtle text-success border-success"}`} onClick={() => handleToggleActive(row)} disabled={saving} title={row.active ? "Deactivate" : "Activate"}>
                                <i className="ti ti-power" />
                              </button>
                              <button className="btn btn-sm btn-icon bg-danger-subtle text-danger border-danger border-opacity-25" onClick={() => handleDelete(row)} disabled={saving} title="Delete User">
                                <i className="ti ti-trash" />
                              </button>
                            </div>
                          </td>}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Custom Pagination Footer */}
              {!loading && activeTabAllRows.length > 0 && (
                <div className="p-3 border-top d-flex flex-wrap align-items-center justify-content-between gap-3 bg-light">
                  <div className="text-muted small">
                    Showing {currentTotalElements > 0 ? page * size + 1 : 0} to {Math.min((page + 1) * size, currentTotalElements)} of {currentTotalElements} entries
                  </div>
                  <div className="d-flex align-items-center gap-2">
                    <button
                      type="button"
                      className="btn-pagination-arrow btn-pagination-square btn btn-sm btn-light border-0 d-flex align-items-center justify-content-center"
                      onClick={() => setPage(page - 1)}
                      disabled={page <= 0 || loading}
                    >
                      <i className="ti ti-chevron-left" />
                    </button>
                    {(() => {
                      const buttons = [];
                      for (let i = 0; i < currentTotalPages; i++) {
                        if (i === 0 || i === currentTotalPages - 1 || (i >= page - 2 && i <= page + 2)) {
                          buttons.push(
                            <button
                              key={i}
                              className={`btn-pagination-num btn-pagination-square btn btn-sm border-0 ${page === i ? "btn-primary text-white" : "btn-light"}`} onClick={() => setPage(i)}
                            >
                              {i + 1}
                            </button>
                          );
                        } else if (i === page - 3 || i === page + 3) {
                          buttons.push(<span key={`dots-${i}`} className="px-1 text-muted">...</span>);
                        }
                      }
                      return buttons;
                    })()}
                    <button
                      type="button"
                      className="btn-pagination-arrow btn-pagination-square btn btn-sm btn-light border-0 d-flex align-items-center justify-content-center"
                      onClick={() => setPage(page + 1)}
                      disabled={page + 1 >= currentTotalPages || loading}
                    >
                      <i className="ti ti-chevron-right" />
                    </button>
                    <PageSizeSelector
                      pageSize={size}
                      setPageSize={(newSize) => {
                        setSize(newSize);
                        setPage(0);
                      }}
                      setPage={(p) => setPage(p - 1)}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === "pending" && (
            <div className="tab-pane fade show active">
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0 text-nowrap">
                  <thead className="table-light">
                    <tr>
                      <th className="w-40px ps-3 text-center">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={filteredPending.length > 0 && filteredPending.every(r => selectedIds.has(r.id))}
                          onChange={(e) => handleSelectAll(e.target.checked)}
                        />
                      </th>
                      <th style={{ minWidth: 60 }}>#</th>
                      <th>Username</th>
                      <th>Status</th>
                      <th>E-mail</th>
                      <th>Registered</th>
                      <th>Assign Security Role</th>
                      <th className="text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingLoading ? (
                      <tr><td colSpan={8} className="text-center py-4">Loading pending queue...</td></tr>
                    ) : pendingPaginatedRows.length === 0 ? (
                      <tr><td colSpan={8} className="text-center py-4 text-muted">No pending user profiles found</td></tr>
                    ) : (
                      pendingPaginatedRows.map((row, index) => (
                        <tr key={row.id}>
                          <td className="ps-4">
                            <input
                              type="checkbox"
                              className="form-check-input"
                              checked={selectedIds.has(row.id)}
                              onChange={(e) => handleSelectRow(row.id, e.target.checked)}
                            />
                          </td>
                          <td className="text-muted fw-medium">{(pendingPage * pendingSize) + index + 1}</td>
                          <td className="fw-semibold text-slate-800">{row.username || "-"}</td>
                          <td><span className="badge bg-warning-subtle text-warning">Pending</span></td>
                          <td>{row.email || "-"}</td>
                          <td>{row.registeredAt || "-"}</td>
                          <td>
                            <select
                              className="form-select form-select-sm select-role-assign"
                              value={allowedAssignRoles.includes(row.role) ? row.role : allowedAssignRoles[allowedAssignRoles.length - 1] || "EMPLOYEE"}
                              onChange={(e) => handleRoleChange(row, e.target.value)}
                              disabled={saving}
                            >
                              {allowedAssignRoles.map((role) => (
                                <option key={role} value={role}>{role.replace(/_/g, " ")}</option>
                              ))}
                            </select>
                          </td>
                          <td className="text-center">
                            <div className="d-flex align-items-center justify-content-center gap-2">
                              <button className="btn btn-sm btn-icon bg-primary-subtle text-primary border-primary border-opacity-25" onClick={() => openEdit(row)} title="Edit Details">
                                <i className="ti ti-edit" />
                              </button>
                              <button className="btn btn-sm btn-icon bg-success-subtle text-success border-success border-opacity-25" onClick={() => handleToggleActive(row)} disabled={saving} title="Activate Account">
                                <i className="ti ti-check" />
                              </button>
                              <button className="btn btn-sm btn-icon bg-danger-subtle text-danger border-danger border-opacity-25" onClick={() => handleDelete(row)} disabled={saving} title="Delete User">
                                <i className="ti ti-trash" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Custom Pagination Footer for Pending */}
              {!pendingLoading && filteredPending.length > 0 && (
                <div className="p-3 border-top d-flex flex-wrap align-items-center justify-content-between gap-3 bg-light">
                  <div className="text-muted small">
                    Showing {pendingTotalElements > 0 ? pendingPage * pendingSize + 1 : 0} to {Math.min((pendingPage + 1) * pendingSize, pendingTotalElements)} of {pendingTotalElements} entries
                  </div>
                  <div className="d-flex align-items-center gap-2">
                    <button
                      type="button"
                      className="btn-pagination-arrow btn-pagination-square btn btn-sm btn-light border-0 d-flex align-items-center justify-content-center"
                      onClick={() => setPendingPage(pendingPage - 1)}
                      disabled={pendingPage <= 0 || pendingLoading}
                    >
                      <i className="ti ti-chevron-left" />
                    </button>
                    {(() => {
                      const buttons = [];
                      for (let i = 0; i < pendingTotalPages; i++) {
                        if (i === 0 || i === pendingTotalPages - 1 || (i >= pendingPage - 2 && i <= pendingPage + 2)) {
                          buttons.push(
                            <button
                              key={i}
                              className={`btn-pagination-num btn-pagination-square btn btn-sm border-0 ${pendingPage === i ? "btn-primary text-white" : "btn-light"}`} onClick={() => setPendingPage(i)}
                            >
                              {i + 1}
                            </button>
                          );
                        } else if (i === pendingPage - 3 || i === pendingPage + 3) {
                          buttons.push(<span key={`dots-${i}`} className="px-1 text-muted">...</span>);
                        }
                      }
                      return buttons;
                    })()}
                    <button
                      type="button"
                      className="btn-pagination-arrow btn-pagination-square btn btn-sm btn-light border-0 d-flex align-items-center justify-content-center"
                      onClick={() => setPendingPage(pendingPage + 1)}
                      disabled={pendingPage + 1 >= pendingTotalPages || pendingLoading}
                    >
                      <i className="ti ti-chevron-right" />
                    </button>
                    <PageSizeSelector
                      pageSize={pendingSize}
                      setPageSize={(newSize) => {
                        setPendingSize(newSize);
                        setPendingPage(0);
                      }}
                      setPage={(p) => setPendingPage(p - 1)}
                    />
                  </div>
                </div>
              )}
            </div>
          )}


        </div>
      </div>

      {/* Floating Dark Bottom Actions Bar */}
      {selectedIds.size > 0 && (activeTab === "users" || activeTab === "customers" || activeTab === "pending") && createPortal(
        <div className="floating-bulk-bar">
          <span className="small">{selectedIds.size} user(s) selected</span>
          <button className="btn btn-sm btn-outline-light bulk-btn-clear" onClick={() => setSelectedIds(new Set())}>Clear</button>

          <button className="btn btn-sm bulk-btn-export bulk-btn-excel" onClick={exportExcel}>
            <i className="ti ti-file-spreadsheet me-1"></i> Bulk Excel
          </button>

          <button className="btn btn-sm bulk-btn-export bulk-btn-csv" onClick={exportCsv}>
            <i className="ti ti-file-export me-1"></i> Bulk CSV
          </button>

          {(activeTab === "users" || activeTab === "customers") && (
            <>
              <button className="btn btn-sm btn-success" onClick={() => handleBulkToggleActive(true)} disabled={saving}>Bulk Activate</button>
              <button className="btn btn-sm btn-warning" onClick={() => handleBulkToggleActive(false)} disabled={saving}>Bulk Deactivate</button>
            </>
          )}

          {activeTab === "pending" && (
            <button className="btn btn-sm btn-success" onClick={() => handleBulkToggleActive(true)} disabled={saving}>Bulk Activate</button>
          )}

          <button className="btn btn-sm btn-danger" onClick={() => setShowBulkDeleteConfirm(true)} disabled={saving}>Bulk Delete</button>
        </div>,
        document.body
      )}

      {/* Individual Delete Confirm Dialog */}
      <ConfirmDialog
        open={showDeleteConfirm}
        title="Delete User Account"
        message={`Are you completely sure you want to erase the account profile "${userToDelete?.username || userToDelete?.email}"? All active tokens and references will be purged.`}
        onConfirm={handleConfirmDelete}
        onCancel={() => { setShowDeleteConfirm(false); setUserToDelete(null); }}
        confirmLabel="Confirm Delete"
        cancelLabel="Cancel"
      />

      {/* Bulk Delete Confirm Dialog */}
      <ConfirmDialog
        open={showBulkDeleteConfirm}
        title="Bulk Delete Users"
        message={`Are you completely sure you want to delete the ${selectedIds.size} selected user accounts? This action is irreversible.`}
        onConfirm={handleBulkDelete}
        onCancel={() => setShowBulkDeleteConfirm(false)}
        confirmLabel="Confirm Bulk Delete"
        cancelLabel="Cancel"
      />
    </div>
  );
}

export default UseradminPage;



