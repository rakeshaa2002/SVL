package com.nexorcrm.backend.service;

import com.nexorcrm.backend.dto.PaymentLinkPublicResponse;
import com.nexorcrm.backend.dto.PaymentLinkResponse;
import com.nexorcrm.backend.entity.Lead;
import com.nexorcrm.backend.entity.LeadPaymentEntry;
import com.nexorcrm.backend.entity.PaymentAccount;
import com.nexorcrm.backend.entity.PaymentLink;
import com.nexorcrm.backend.entity.SalesOrder;
import com.nexorcrm.backend.repo.LeadPaymentEntryRepository;
import com.nexorcrm.backend.repo.LeadRepository;
import com.nexorcrm.backend.repo.PaymentAccountRepository;
import com.nexorcrm.backend.repo.PaymentLinkRepository;
import com.nexorcrm.backend.repo.SalesOrderRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
@Transactional
public class PaymentLinkService {

    private static final Set<String> ALLOWED_METHODS = Set.of("UPI", "Bank Transfer", "NEFT/RTGS/IMPS", "Cheque");
    private static final Set<String> ALLOWED_RECEIPT_EXTENSIONS =
            Set.of("jpg", "jpeg", "png", "webp", "heic", "pdf");

    private final PaymentLinkRepository paymentLinkRepository;
    private final LeadPaymentEntryRepository paymentEntryRepository;
    private final LeadPaymentEntryService paymentEntryService;
    private final SalesOrderRepository salesOrderRepository;
    private final LeadRepository leadRepository;
    private final PaymentAccountRepository paymentAccountRepository;

    @Value("${app.frontend.url:https://erp.svlpackaging.com}")
    private String frontendUrl;

    @Value("${app.upload-dir:uploads}")
    private String uploadDir;

    @Value("${app.payment.link-validity-days:7}")
    private int linkValidityDays;

    @Value("${app.payment.payee-name:}")
    private String payeeName;

    public PaymentLinkService(PaymentLinkRepository paymentLinkRepository,
                              LeadPaymentEntryRepository paymentEntryRepository,
                              LeadPaymentEntryService paymentEntryService,
                              SalesOrderRepository salesOrderRepository,
                              LeadRepository leadRepository,
                              PaymentAccountRepository paymentAccountRepository) {
        this.paymentLinkRepository = paymentLinkRepository;
        this.paymentEntryRepository = paymentEntryRepository;
        this.paymentEntryService = paymentEntryService;
        this.salesOrderRepository = salesOrderRepository;
        this.leadRepository = leadRepository;
        this.paymentAccountRepository = paymentAccountRepository;
    }

    public PaymentLinkResponse createLink(Long salesOrderId,
                                          Long leadId,
                                          BigDecimal amount,
                                          Long createdByUserId,
                                          boolean restrictToLead) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Amount must be greater than zero.");
        }
        if (salesOrderId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Sales order is required.");
        }
        SalesOrder salesOrder = salesOrderRepository.findById(salesOrderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Sales order not found."));

        if (restrictToLead && (leadId == null || !leadId.equals(salesOrder.getLeadId()))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This sales order does not belong to you.");
        }

        PaymentLink link = new PaymentLink();
        link.setToken(UUID.randomUUID().toString().replace("-", ""));
        link.setSalesOrderId(salesOrderId);
        link.setLeadId(leadId != null ? leadId : salesOrder.getLeadId());
        link.setAmount(amount);
        link.setStatus(PaymentLink.STATUS_PENDING);
        link.setCreatedByUserId(createdByUserId);
        link.setCreatedAt(LocalDateTime.now());
        if (linkValidityDays > 0) {
            link.setExpiresAt(LocalDateTime.now().plusDays(linkValidityDays));
        }

        return toResponse(paymentLinkRepository.save(link));
    }

    @Transactional(readOnly = true)
    public PaymentLinkResponse getStatus(String token) {
        return toResponse(requireLink(token));
    }

    @Transactional(readOnly = true)
    public List<PaymentLinkResponse> getLinksForSalesOrder(Long salesOrderId) {
        return paymentLinkRepository.findBySalesOrderIdOrderByCreatedAtDesc(salesOrderId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    /** Details for the public page the link points at. */
    @Transactional(readOnly = true)
    public PaymentLinkPublicResponse getPublicDetails(String token) {
        PaymentLink link = requireLink(token);

        PaymentLinkPublicResponse response = new PaymentLinkPublicResponse();
        response.setToken(link.getToken());
        response.setAmount(link.getAmount());
        response.setStatus(resolveStatus(link));
        response.setExpired(link.isExpired());
        response.setExpiresAt(link.getExpiresAt());

        if (link.getSalesOrderId() != null) {
            Optional<SalesOrder> orderOpt = salesOrderRepository.findById(link.getSalesOrderId());
            response.setOrderReference(orderOpt.map(SalesOrder::getSoNumber)
                    .filter(no -> no != null && !no.isBlank())
                    .orElse("#" + link.getSalesOrderId()));
        }
        if (link.getLeadId() != null) {
            leadRepository.findById(link.getLeadId())
                    .map(Lead::getName)
                    .ifPresent(response::setCustomerName);
        }

        response.setPayeeName(blankToNull(payeeName));
        response.setAccounts(paymentAccountRepository.findByActiveTrueOrderBySortOrderAscIdAsc()
                .stream()
                .map(this::toPublicAccount)
                .toList());
        return response;
    }

    private PaymentLinkPublicResponse.Account toPublicAccount(PaymentAccount account) {
        PaymentLinkPublicResponse.Account dto = new PaymentLinkPublicResponse.Account();
        dto.setId(account.getId());
        dto.setAccountType(account.getAccountType());
        dto.setDisplayName(account.getDisplayName());
        dto.setUpiId(account.getUpiId());
        dto.setAccountName(account.getAccountName());
        dto.setAccountNumber(account.getAccountNumber());
        dto.setIfscCode(account.getIfscCode());
        dto.setBankName(account.getBankName());
        dto.setBranch(account.getBranch());
        dto.setNotes(account.getNotes());
        return dto;
    }

    /**
     * Records the payer's receipt against the link. The money is not moved here — a PENDING
     * payment entry is created for the accounts team to verify.
     */
    public PaymentLinkResponse submitReceipt(String token,
                                             BigDecimal amount,
                                             String paymentMethod,
                                             String referenceNo,
                                             Long paymentAccountId,
                                             MultipartFile receipt) {
        PaymentLink link = requireLink(token);

        if (link.isExpired()) {
            throw new ResponseStatusException(HttpStatus.GONE, "This payment link has expired.");
        }
        String currentStatus = resolveStatus(link);
        if (PaymentLink.STATUS_SUBMITTED.equals(currentStatus) || PaymentLink.STATUS_VERIFIED.equals(currentStatus)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "A receipt has already been submitted for this payment link.");
        }
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Enter the amount you paid.");
        }
        if (paymentMethod == null || !ALLOWED_METHODS.contains(paymentMethod)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Select a valid payment method.");
        }
        if (referenceNo == null || referenceNo.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Enter the UPI / transaction reference number.");
        }
        if (receipt == null || receipt.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Upload the payment receipt.");
        }

        StoredFile stored = storeReceipt(receipt);

        LeadPaymentEntry entry = new LeadPaymentEntry();
        entry.setLeadId(link.getLeadId());
        entry.setSalesOrderId(link.getSalesOrderId());
        entry.setAmount(amount);
        entry.setPaymentMethod(paymentMethod);
        entry.setReferenceNo(referenceNo.trim());
        entry.setProofFileName(stored.originalName());
        entry.setProofFilePath(stored.path());
        LeadPaymentEntry savedEntry = paymentEntryService.recordPayment(entry);

        link.setPaymentEntryId(savedEntry.getId());
        link.setPaymentAccountId(paymentAccountId);
        link.setStatus(PaymentLink.STATUS_SUBMITTED);
        link.setSubmittedAt(LocalDateTime.now());
        return toResponse(paymentLinkRepository.save(link));
    }

    private PaymentLink requireLink(String token) {
        return paymentLinkRepository.findByToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment link not found."));
    }

    /** The accounts team's decision on the payment entry is what the link status ultimately reflects. */
    private String resolveStatus(PaymentLink link) {
        if (link.getPaymentEntryId() == null) {
            return link.getStatus();
        }
        return paymentEntryRepository.findById(link.getPaymentEntryId())
                .map(entry -> switch (entry.getStatus() == null ? "" : entry.getStatus()) {
                    case "VERIFIED" -> PaymentLink.STATUS_VERIFIED;
                    case "REJECTED" -> PaymentLink.STATUS_REJECTED;
                    default -> PaymentLink.STATUS_SUBMITTED;
                })
                .orElse(link.getStatus());
    }

    private record StoredFile(String originalName, String path) {
    }

    private StoredFile storeReceipt(MultipartFile file) {
        String originalName = file.getOriginalFilename();
        if (originalName == null || originalName.isBlank()) {
            originalName = "receipt";
        }
        originalName = Path.of(originalName).getFileName().toString();

        String extension = "";
        int dotIndex = originalName.lastIndexOf('.');
        if (dotIndex > 0 && dotIndex < originalName.length() - 1) {
            extension = originalName.substring(dotIndex + 1).toLowerCase(Locale.ROOT);
        }
        if (!ALLOWED_RECEIPT_EXTENSIONS.contains(extension)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Receipt must be an image (JPG/PNG/WEBP/HEIC) or a PDF.");
        }

        try {
            Path dir = Path.of(uploadDir, "payment-receipts").toAbsolutePath().normalize();
            Files.createDirectories(dir);
            String storedName = UUID.randomUUID().toString().replace("-", "") + "_" + originalName;
            Files.copy(file.getInputStream(), dir.resolve(storedName), StandardCopyOption.REPLACE_EXISTING);
            return new StoredFile(originalName, "/uploads/payment-receipts/" + storedName);
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not save the receipt.");
        }
    }

    private PaymentLinkResponse toResponse(PaymentLink link) {
        PaymentLinkResponse response = new PaymentLinkResponse();
        response.setToken(link.getToken());
        response.setUrl(buildPublicUrl(link.getToken()));
        response.setAmount(link.getAmount());
        response.setStatus(resolveStatus(link));
        response.setSalesOrderId(link.getSalesOrderId());
        response.setCreatedAt(link.getCreatedAt());
        response.setExpiresAt(link.getExpiresAt());
        response.setSubmittedAt(link.getSubmittedAt());
        return response;
    }

    private String buildPublicUrl(String token) {
        String base = frontendUrl == null ? "" : frontendUrl.trim();
        while (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        return base + "/pay/" + token;
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
