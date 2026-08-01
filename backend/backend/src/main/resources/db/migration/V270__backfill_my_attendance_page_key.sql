-- The old "Attendance Employee" / "Leaves" / "Timesheets" / "Shift Assignment" pages were
-- consolidated into a single read-only "My Attendance" page (my-attendance page key). Any
-- group/role-scope that was already granted access to one of the old attendance/leave/
-- timesheet pages should also get my-attendance, or that group's users lose the ability to
-- see even their own attendance data now that the admin-only pages enforce backend
-- SUPER_ADMIN/ADMIN restrictions.
UPDATE role_scope_page_permissions
SET page_keys_csv = page_keys_csv || ',my-attendance',
    updated_at = CURRENT_TIMESTAMP
WHERE page_keys_csv IS NOT NULL
  AND page_keys_csv !~ '(^|,)\s*my-attendance\s*(:[a-z]+)?\s*(,|$)'
  AND page_keys_csv ~ '(^|,)\s*(attendance|attendance-admin|attendance-employee|leaves|leaves-employee|timesheets|shift-assignments)\s*(:[a-z]+)?\s*(,|$)';

UPDATE user_groups
SET page_keys_csv = page_keys_csv || ',my-attendance'
WHERE page_keys_csv IS NOT NULL
  AND page_keys_csv !~ '(^|,)\s*my-attendance\s*(:[a-z]+)?\s*(,|$)'
  AND page_keys_csv ~ '(^|,)\s*(attendance|attendance-admin|attendance-employee|leaves|leaves-employee|timesheets|shift-assignments)\s*(:[a-z]+)?\s*(,|$)';

UPDATE user_group_members
SET page_keys_csv = page_keys_csv || ',my-attendance'
WHERE page_keys_csv IS NOT NULL
  AND page_keys_csv !~ '(^|,)\s*my-attendance\s*(:[a-z]+)?\s*(,|$)'
  AND page_keys_csv ~ '(^|,)\s*(attendance|attendance-admin|attendance-employee|leaves|leaves-employee|timesheets|shift-assignments)\s*(:[a-z]+)?\s*(,|$)';
