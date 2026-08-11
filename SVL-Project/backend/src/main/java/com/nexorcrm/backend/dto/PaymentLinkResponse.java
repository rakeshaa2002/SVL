package com.nexorcrm.backend.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** What the staff/customer portal sees about a generated payment link. */
public class PaymentLinkResponse {

    private String token;
    private String url;
    private BigDecimal amount;
    private String status;
    private Long salesOrderId;
    private LocalDateTime createdAt;
    private LocalDateTime expiresAt;
    private LocalDateTime submittedAt;

    public String getToken() { return token; }
    public void setToken(String token) { this.token = token; }
    public String getUrl() { return url; }
    public void setUrl(String url) { this.url = url; }
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Long getSalesOrderId() { return salesOrderId; }
    public void setSalesOrderId(Long salesOrderId) { this.salesOrderId = salesOrderId; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getExpiresAt() { return expiresAt; }
    public void setExpiresAt(LocalDateTime expiresAt) { this.expiresAt = expiresAt; }
    public LocalDateTime getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(LocalDateTime submittedAt) { this.submittedAt = submittedAt; }
}
