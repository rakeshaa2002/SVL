package com.nexorcrm.backend.repo;

import com.nexorcrm.backend.entity.PaymentLink;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PaymentLinkRepository extends JpaRepository<PaymentLink, Long> {

    Optional<PaymentLink> findByToken(String token);

    List<PaymentLink> findBySalesOrderIdOrderByCreatedAtDesc(Long salesOrderId);
}
