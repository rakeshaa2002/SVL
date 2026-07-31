package com.nexorcrm.backend.repo;

import com.nexorcrm.backend.entity.PaymentAccount;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PaymentAccountRepository extends JpaRepository<PaymentAccount, Long> {

    List<PaymentAccount> findAllByOrderBySortOrderAscIdAsc();

    List<PaymentAccount> findByActiveTrueOrderBySortOrderAscIdAsc();
}
