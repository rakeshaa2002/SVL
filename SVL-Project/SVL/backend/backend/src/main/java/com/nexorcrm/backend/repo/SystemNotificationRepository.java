package com.nexorcrm.backend.repo;

import com.nexorcrm.backend.entity.SystemNotification;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface SystemNotificationRepository extends JpaRepository<SystemNotification, Long> {
    List<SystemNotification> findByRecipientUserIdOrderByCreatedAtDesc(Long recipientUserId, Pageable pageable);
    long countByRecipientUserIdAndIsReadFalse(Long recipientUserId);
    List<SystemNotification> findByRecipientUserIdAndIsReadFalse(Long recipientUserId);
}
