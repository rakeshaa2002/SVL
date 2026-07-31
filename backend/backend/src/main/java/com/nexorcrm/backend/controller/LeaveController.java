package com.nexorcrm.backend.controller;

import com.nexorcrm.backend.dto.LeaveRequest;
import com.nexorcrm.backend.dto.LeaveResponse;
import com.nexorcrm.backend.entity.User;
import com.nexorcrm.backend.repo.UserRepository;
import com.nexorcrm.backend.service.LeaveService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/leaves")
public class LeaveController {

    private final LeaveService service;
    private final UserRepository userRepository;

    public LeaveController(LeaveService service, UserRepository userRepository) {
        this.service = service;
        this.userRepository = userRepository;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
    public List<LeaveResponse> list() {
        return service.list();
    }

    @GetMapping("/me")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN','MANAGER','TEAM_LEAD','EMPLOYEE')")
    public List<LeaveResponse> listMine(Authentication auth) {
        return service.listMine(resolveEmployeeId(auth));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
    public LeaveResponse create(@Valid @RequestBody LeaveRequest request) {
        return service.create(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
    public LeaveResponse update(@PathVariable Long id,
                               @Valid @RequestBody LeaveRequest request,
                               Authentication auth) {
        String actorEmail = auth != null ? auth.getName() : null;
        return service.update(id, request, actorEmail);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
    public void delete(@PathVariable Long id) {
        service.delete(id);
    }

    private Long resolveEmployeeId(Authentication auth) {
        if (auth == null || auth.getName() == null) {
            throw new IllegalArgumentException("Not authenticated");
        }
        User user = userRepository.findByEmailAndIsDeletedFalse(auth.getName().trim())
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        return user.getEmployeeId();
    }
}
