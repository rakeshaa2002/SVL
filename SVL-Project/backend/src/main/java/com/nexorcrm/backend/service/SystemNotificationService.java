package com.nexorcrm.backend.service;

import com.nexorcrm.backend.dto.SystemNotificationResponse;
import com.nexorcrm.backend.entity.SystemNotification;
import com.nexorcrm.backend.entity.User;
import com.nexorcrm.backend.repo.SystemNotificationRepository;
import com.nexorcrm.backend.repo.UserRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class SystemNotificationService {

    private final SystemNotificationRepository notificationRepository;
    private final UserRepository userRepository;

    public SystemNotificationService(SystemNotificationRepository notificationRepository, UserRepository userRepository) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
    }

    private User resolveUser(String principal) {
        if (principal == null) return null;
        return principal.contains("@")
                ? userRepository.findByEmailAndIsDeletedFalse(principal.trim().toLowerCase()).orElse(null)
                : userRepository.findByUsernameAndIsDeletedFalse(principal.trim()).orElse(null);
    }

    @Transactional
    public void createNotification(Long recipientUserId, String title, String message, String targetUrl) {
        if (recipientUserId == null) return;
        SystemNotification notification = new SystemNotification(recipientUserId, title, message, targetUrl);
        notificationRepository.save(notification);
    }

    @Transactional
    public void notifyUser(User user, String title, String message, String targetUrl) {
        if (user == null || user.getId() == null) return;
        createNotification(user.getId(), title, message, targetUrl);
    }

    @Transactional(readOnly = true)
    public List<SystemNotificationResponse> listUnreadForUser(String principal) {
        User user = resolveUser(principal);
        if (user == null || user.getId() == null) return List.of();

        List<SystemNotification> notifications = notificationRepository.findByRecipientUserIdAndIsReadFalse(user.getId());
        return notifications.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<SystemNotificationResponse> listRecentForUser(String principal) {
        User user = resolveUser(principal);
        if (user == null || user.getId() == null) return List.of();

        List<SystemNotification> notifications = notificationRepository.findByRecipientUserIdOrderByCreatedAtDesc(
                user.getId(), PageRequest.of(0, 30)
        );
        return notifications.stream().map(this::toResponse).toList();
    }

    @Transactional
    public void markAsRead(Long id, String principal) {
        User user = resolveUser(principal);
        if (user == null || user.getId() == null) return;

        notificationRepository.findById(id).ifPresent(notification -> {
            if (user.getId().equals(notification.getRecipientUserId())) {
                notification.setIsRead(true);
                notificationRepository.save(notification);
            }
        });
    }

    @Transactional
    public void markAllAsRead(String principal) {
        User user = resolveUser(principal);
        if (user == null || user.getId() == null) return;

        List<SystemNotification> unread = notificationRepository.findByRecipientUserIdAndIsReadFalse(user.getId());
        for (SystemNotification n : unread) {
            n.setIsRead(true);
        }
        notificationRepository.saveAll(unread);
    }

    private SystemNotificationResponse toResponse(SystemNotification n) {
        SystemNotificationResponse res = new SystemNotificationResponse();
        res.setId(n.getId());
        res.setTitle(n.getTitle());
        res.setMessage(n.getMessage());
        res.setTargetUrl(n.getTargetUrl());
        res.setIsRead(n.getIsRead());
        res.setCreatedAt(n.getCreatedAt());
        res.setThreadType(n.getTitle() != null ? n.getTitle() : "System Alert");
        res.setSenderRole("System");
        return res;
    }
}
