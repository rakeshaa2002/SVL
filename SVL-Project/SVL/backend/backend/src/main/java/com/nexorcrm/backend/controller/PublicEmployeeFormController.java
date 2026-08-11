package com.nexorcrm.backend.controller;

import com.nexorcrm.backend.dto.PublicEmployeeFormResponse;
import com.nexorcrm.backend.service.AdminDashboardService;
import com.nexorcrm.backend.service.EmployeeProfileFormService;
import com.nexorcrm.backend.entity.User;
import com.nexorcrm.backend.repo.UserRepository;
import com.nexorcrm.backend.repo.EmployeeRepository;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartHttpServletRequest;

import java.util.Map;

@RestController
@RequestMapping("/api/public/employee-form")
public class PublicEmployeeFormController {

    private final EmployeeProfileFormService employeeProfileFormService;
    private final AdminDashboardService adminDashboardService;
    private final UserRepository userRepository;
    private final EmployeeRepository employeeRepository;

    public PublicEmployeeFormController(EmployeeProfileFormService employeeProfileFormService, AdminDashboardService adminDashboardService, UserRepository userRepository, EmployeeRepository employeeRepository) {
        this.employeeProfileFormService = employeeProfileFormService;
        this.adminDashboardService = adminDashboardService;
        this.userRepository = userRepository;
        this.employeeRepository = employeeRepository;
    }

    @GetMapping("/debug-db-status")
    public Object getDebugDbStatus() {
        try {
            long userCount = userRepository.count();
            long activeUserCount = userRepository.findByIsDeletedFalse().stream().filter(User::isActive).count();
            long activeAndActiveStatusUserCount = userRepository.findByIsDeletedFalse().stream()
                .filter(User::isActive)
                .filter(u -> u.getActivationStatus() == null || u.getActivationStatus() == com.nexorcrm.backend.entity.ActivationStatus.ACTIVE)
                .count();
            long employeeCount = employeeRepository.count();
            long nonDeletedEmployeeCount = employeeRepository.findByDeletedFalseOrderByIdDesc().size();
            return Map.of(
                "totalUsers", userCount,
                "activeUsers", activeUserCount,
                "activeAndActiveStatusUsers", activeAndActiveStatusUserCount,
                "totalEmployees", employeeCount,
                "nonDeletedEmployees", nonDeletedEmployeeCount
            );
        } catch (Exception e) {
            return Map.of("error", e.getMessage());
        }
    }

    @GetMapping("/{token}")
    public PublicEmployeeFormResponse getPublicForm(@PathVariable String token) {
        return employeeProfileFormService.getPublicForm(token);
    }

    @PostMapping(value = "/{token}/submit", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, Object> submit(@PathVariable String token, MultipartHttpServletRequest request) {
        return employeeProfileFormService.submitPublicForm(token, request);
    }
}
