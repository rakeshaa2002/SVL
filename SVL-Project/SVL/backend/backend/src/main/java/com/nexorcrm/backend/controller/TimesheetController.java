package com.nexorcrm.backend.controller;

import com.nexorcrm.backend.dto.TimesheetRequest;
import com.nexorcrm.backend.dto.TimesheetResponse;
import com.nexorcrm.backend.entity.User;
import com.nexorcrm.backend.repo.UserRepository;
import com.nexorcrm.backend.service.TimesheetService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/timesheets")
public class TimesheetController {

    private final TimesheetService service;
    private final UserRepository userRepository;

    public TimesheetController(TimesheetService service, UserRepository userRepository) {
        this.service = service;
        this.userRepository = userRepository;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
    public List<TimesheetResponse> listAll() {
        return service.listAll();
    }

    @GetMapping("/me")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN','MANAGER','TEAM_LEAD','EMPLOYEE')")
    public List<TimesheetResponse> listMine(Authentication auth) {
        return service.listMine(resolveEmployeeId(auth));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
    public TimesheetResponse create(@Valid @RequestBody TimesheetRequest request) {
        return service.create(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
    public TimesheetResponse update(@PathVariable Long id, @Valid @RequestBody TimesheetRequest request) {
        return service.update(id, request);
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
