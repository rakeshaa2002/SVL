package com.nexorcrm.backend.controller;

import com.nexorcrm.backend.service.LeadPaymentEntryService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private static final Logger log = LoggerFactory.getLogger(PaymentController.class);

    private final LeadPaymentEntryService paymentEntryService;

    public PaymentController(LeadPaymentEntryService paymentEntryService) {
        this.paymentEntryService = paymentEntryService;
    }

    @GetMapping("/report")
    public ResponseEntity<List<Map<String, Object>>> getPaymentReport() {
        try {
            List<Map<String, Object>> report = paymentEntryService.getPaymentReport();
            return ResponseEntity.ok(report);
        } catch (Exception e) {
            log.error("Error fetching payment report", e);
            return ResponseEntity.internalServerError().build();
        }
    }
}
