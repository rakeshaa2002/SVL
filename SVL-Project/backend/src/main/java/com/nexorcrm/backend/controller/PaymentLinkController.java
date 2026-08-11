package com.nexorcrm.backend.controller;

import com.nexorcrm.backend.dto.PaymentLinkPublicResponse;
import com.nexorcrm.backend.dto.PaymentLinkRequest;
import com.nexorcrm.backend.dto.PaymentLinkResponse;
import com.nexorcrm.backend.entity.User;
import com.nexorcrm.backend.repo.UserRepository;
import com.nexorcrm.backend.service.LeadService;
import com.nexorcrm.backend.service.PaymentLinkService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.util.List;

/**
 * Manual payment links. Staff or the customer generates a link for an outstanding amount; the
 * payer opens it, pays by UPI / bank transfer and uploads the receipt, which lands in the
 * accounts team's payment verification queue.
 */
@RestController
@RequestMapping("/api/payment-links")
public class PaymentLinkController {

    private final PaymentLinkService paymentLinkService;
    private final UserRepository userRepository;
    private final LeadService leadService;

    public PaymentLinkController(PaymentLinkService paymentLinkService,
                                 UserRepository userRepository,
                                 LeadService leadService) {
        this.paymentLinkService = paymentLinkService;
        this.userRepository = userRepository;
        this.leadService = leadService;
    }

    @PostMapping
    public PaymentLinkResponse createLink(@RequestBody PaymentLinkRequest request, Authentication authentication) {
        User actor = resolveUser(authentication);
        Long leadId = request.getLeadId();

        // A customer may only raise links against their own lead's orders; staff are unrestricted.
        if (hasRole(authentication, "ROLE_CUSTOMER")) {
            Long customerLeadId = actor == null ? null : leadService.getCustomerLeadByUserId(actor.getId()).getId();
            if (customerLeadId == null) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No customer account found for this user.");
            }
            leadId = customerLeadId;
        }

        return paymentLinkService.createLink(
                request.getSalesOrderId(),
                leadId,
                request.getAmount(),
                actor == null ? null : actor.getId(),
                hasRole(authentication, "ROLE_CUSTOMER"));
    }

    @GetMapping("/{token}/status")
    public PaymentLinkResponse getStatus(@PathVariable String token) {
        return paymentLinkService.getStatus(token);
    }

    @GetMapping("/sales-order/{salesOrderId}")
    public List<PaymentLinkResponse> getForSalesOrder(@PathVariable Long salesOrderId) {
        return paymentLinkService.getLinksForSalesOrder(salesOrderId);
    }

    @GetMapping("/public/{token}")
    public PaymentLinkPublicResponse getPublicDetails(@PathVariable String token) {
        return paymentLinkService.getPublicDetails(token);
    }

    @PostMapping("/public/{token}/receipt")
    public PaymentLinkResponse submitReceipt(@PathVariable String token,
                                             @RequestParam("amount") BigDecimal amount,
                                             @RequestParam("paymentMethod") String paymentMethod,
                                             @RequestParam("referenceNo") String referenceNo,
                                             @RequestParam(value = "paymentAccountId", required = false) Long paymentAccountId,
                                             @RequestParam("receipt") MultipartFile receipt) {
        return paymentLinkService.submitReceipt(token, amount, paymentMethod, referenceNo, paymentAccountId, receipt);
    }

    private User resolveUser(Authentication authentication) {
        if (authentication == null || authentication.getName() == null) {
            return null;
        }
        String principal = authentication.getName().trim();
        return (principal.contains("@")
                ? userRepository.findByEmailAndIsDeletedFalse(principal.toLowerCase())
                : userRepository.findByUsernameAndIsDeletedFalse(principal))
                .orElse(null);
    }

    private boolean hasRole(Authentication authentication, String role) {
        return authentication != null && authentication.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .anyMatch(role::equals);
    }
}
