package com.nexorcrm.backend.controller;

import com.nexorcrm.backend.dto.SystemNotificationResponse;
import com.nexorcrm.backend.service.SystemNotificationService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/system-notifications")
public class SystemNotificationController {

    private final SystemNotificationService notificationService;

    public SystemNotificationController(SystemNotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @GetMapping
    public List<SystemNotificationResponse> listRecent(Authentication authentication) {
        if (authentication == null) return List.of();
        return notificationService.listRecentForUser(authentication.getName());
    }

    @GetMapping("/unread")
    public List<SystemNotificationResponse> listUnread(Authentication authentication) {
        if (authentication == null) return List.of();
        return notificationService.listUnreadForUser(authentication.getName());
    }

    @PatchMapping("/{id}/read")
    public ResponseEntity<Map<String, String>> markAsRead(@PathVariable("id") Long id, Authentication authentication) {
        if (authentication != null) {
            notificationService.markAsRead(id, authentication.getName());
        }
        return ResponseEntity.ok(Map.of("message", "Marked as read"));
    }

    @PostMapping("/read-all")
    public ResponseEntity<Map<String, String>> markAllAsRead(Authentication authentication) {
        if (authentication != null) {
            notificationService.markAllAsRead(authentication.getName());
        }
        return ResponseEntity.ok(Map.of("message", "All marked as read"));
    }
}
