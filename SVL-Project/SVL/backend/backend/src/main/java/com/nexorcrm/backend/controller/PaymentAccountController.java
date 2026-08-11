package com.nexorcrm.backend.controller;

import com.nexorcrm.backend.entity.PaymentAccount;
import com.nexorcrm.backend.repo.PaymentAccountRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

/**
 * Company UPI IDs / bank accounts maintained by staff. Customers never call this - the payment
 * link's public endpoint is what exposes the active accounts to a payer.
 */
@RestController
@RequestMapping("/api/payment-accounts")
@PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN','MANAGER','TEAM_LEAD','EMPLOYEE')")
public class PaymentAccountController {

    private final PaymentAccountRepository paymentAccountRepository;

    public PaymentAccountController(PaymentAccountRepository paymentAccountRepository) {
        this.paymentAccountRepository = paymentAccountRepository;
    }

    @GetMapping
    public List<PaymentAccount> list() {
        return paymentAccountRepository.findAllByOrderBySortOrderAscIdAsc();
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN','MANAGER')")
    public PaymentAccount create(@RequestBody PaymentAccount request) {
        PaymentAccount account = new PaymentAccount();
        apply(request, account);
        return paymentAccountRepository.save(account);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN','MANAGER')")
    public PaymentAccount update(@PathVariable Long id, @RequestBody PaymentAccount request) {
        PaymentAccount account = paymentAccountRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment account not found."));
        apply(request, account);
        return paymentAccountRepository.save(account);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN','MANAGER')")
    public void delete(@PathVariable Long id) {
        if (!paymentAccountRepository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment account not found.");
        }
        paymentAccountRepository.deleteById(id);
    }

    private void apply(PaymentAccount request, PaymentAccount target) {
        String type = PaymentAccount.TYPE_UPI.equalsIgnoreCase(request.getAccountType())
                ? PaymentAccount.TYPE_UPI
                : PaymentAccount.TYPE_BANK;
        target.setAccountType(type);
        target.setDisplayName(trim(request.getDisplayName()));
        target.setNotes(trim(request.getNotes()));
        target.setActive(request.isActive());
        target.setSortOrder(request.getSortOrder());

        if (PaymentAccount.TYPE_UPI.equals(type)) {
            if (isBlank(request.getUpiId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "UPI ID is required.");
            }
            target.setUpiId(trim(request.getUpiId()));
            target.setAccountName(trim(request.getAccountName()));
            target.setAccountNumber(null);
            target.setIfscCode(null);
            target.setBankName(null);
            target.setBranch(null);
        } else {
            if (isBlank(request.getAccountNumber()) || isBlank(request.getIfscCode())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Account number and IFSC code are required for a bank account.");
            }
            target.setUpiId(null);
            target.setAccountName(trim(request.getAccountName()));
            target.setAccountNumber(trim(request.getAccountNumber()));
            target.setIfscCode(trim(request.getIfscCode()));
            target.setBankName(trim(request.getBankName()));
            target.setBranch(trim(request.getBranch()));
        }
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private String trim(String value) {
        return isBlank(value) ? null : value.trim();
    }
}
