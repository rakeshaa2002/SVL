package com.nexorcrm.backend.controller;

import com.nexorcrm.backend.dto.DepartmentPermissionResponse;
import com.nexorcrm.backend.dto.DesignationPermissionResponse;
import com.nexorcrm.backend.dto.PageAccessSaveRequest;
import com.nexorcrm.backend.entity.Role;
import com.nexorcrm.backend.service.PageAccessService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/page-access")
public class PageAccessController {

    private final PageAccessService pageAccessService;

    public PageAccessController(PageAccessService pageAccessService) {
        this.pageAccessService = pageAccessService;
    }

    @GetMapping("/my-keys")
    public List<String> getMyKeys(Authentication authentication) {
        return pageAccessService.getUserPageKeys(authentication.getName());
    }

    @GetMapping("/departments")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
    public List<DepartmentPermissionResponse> getDepartmentPermissions() {
        return pageAccessService.listDepartmentPermissions();
    }

    @GetMapping("/global")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
    public List<String> getGlobalPermissions(@RequestParam("role") String role, Authentication authentication) {
        Role targetRole = parseRole(role);
        assertCanManageRoleScope(targetRole, authentication);
        return pageAccessService.listGlobalPermissions(targetRole);
    }

    @PutMapping("/global")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
    public List<String> saveGlobalPermissions(@RequestParam("role") String role,
                                              @RequestBody PageAccessSaveRequest request,
                                              Authentication authentication) {
        Role targetRole = parseRole(role);
        assertCanManageRoleScope(targetRole, authentication);
        return pageAccessService.saveGlobalPermissions(targetRole, request == null ? null : request.getPageKeys());
    }

    @PutMapping("/departments/{departmentId}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
    public List<String> saveDepartmentPermissions(@PathVariable Long departmentId,
                                                  @RequestBody PageAccessSaveRequest request) {
        return pageAccessService.saveDepartmentPermissions(departmentId, request == null ? null : request.getPageKeys());
    }

    @GetMapping("/designations")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
    public List<DesignationPermissionResponse> getDesignationPermissions(@RequestParam("role") String role,
                                                                         Authentication authentication) {
        Role targetRole = parseRole(role);
        assertCanManageRoleScope(targetRole, authentication);
        return pageAccessService.listDesignationPermissions(targetRole);
    }

    @PutMapping("/designations/{designationId}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
    public List<String> saveDesignationPermissions(@PathVariable Long designationId,
                                                   @RequestParam("role") String role,
                                                   @RequestBody PageAccessSaveRequest request,
                                                   Authentication authentication) {
        Role targetRole = parseRole(role);
        assertCanManageRoleScope(targetRole, authentication);
        return pageAccessService.saveDesignationPermissions(targetRole, designationId, request == null ? null : request.getPageKeys());
    }

    @PostMapping("/seed-defaults")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public void seedDefaults() {
        pageAccessService.seedDefaultsIfNeeded();
    }

    private Role parseRole(String value) {
        try {
            return Role.valueOf(String.valueOf(value).trim().toUpperCase());
        } catch (Exception ex) {
            throw new IllegalStateException("Invalid role: " + value);
        }
    }

    // An ADMIN can manage page-access scopes for any role except SUPER_ADMIN — that scope is
    // reserved for SUPER_ADMIN itself, since SUPER_ADMIN already bypasses page-access checks
    // everywhere else and an ADMIN editing/viewing it would be an unintended privilege boundary.
    private void assertCanManageRoleScope(Role targetRole, Authentication authentication) {
        if (targetRole != Role.SUPER_ADMIN) {
            return;
        }
        boolean callerIsSuperAdmin = authentication != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_SUPER_ADMIN".equals(authority.getAuthority()));
        if (!callerIsSuperAdmin) {
            throw new AccessDeniedException("Only Super Admin can view or manage Super Admin permissions");
        }
    }
}
