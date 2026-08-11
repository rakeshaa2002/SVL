package com.nexorcrm.backend.service;

import com.nexorcrm.backend.entity.LeadPaymentEntry;
import com.nexorcrm.backend.entity.SalesOrder;
import com.nexorcrm.backend.entity.Lead;
import com.nexorcrm.backend.entity.Job;
import com.nexorcrm.backend.entity.JobTask;
import com.nexorcrm.backend.repo.LeadPaymentEntryRepository;
import com.nexorcrm.backend.repo.SalesOrderRepository;
import com.nexorcrm.backend.repo.LeadRepository;
import com.nexorcrm.backend.repo.JobRepository;
import com.nexorcrm.backend.repo.JobTaskRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
@Transactional
public class LeadPaymentEntryService {

    private final LeadPaymentEntryRepository paymentEntryRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final LeadRepository leadRepository;
    private final JobRepository jobRepository;
    private final JobTaskRepository jobTaskRepository;

    public LeadPaymentEntryService(
            LeadPaymentEntryRepository paymentEntryRepository,
            SalesOrderRepository salesOrderRepository,
            LeadRepository leadRepository,
            JobRepository jobRepository,
            JobTaskRepository jobTaskRepository) {
        this.paymentEntryRepository = paymentEntryRepository;
        this.salesOrderRepository = salesOrderRepository;
        this.leadRepository = leadRepository;
        this.jobRepository = jobRepository;
        this.jobTaskRepository = jobTaskRepository;
    }

    public LeadPaymentEntry recordPayment(LeadPaymentEntry entry) {
        if (entry.getLeadId() == null && entry.getSalesOrderId() != null) {
            salesOrderRepository.findById(entry.getSalesOrderId()).ifPresent(so -> {
                entry.setLeadId(so.getLeadId());
            });
        }
        entry.setStatus("PENDING");
        LeadPaymentEntry saved = paymentEntryRepository.save(entry);

        if (entry.getSalesOrderId() != null) {
            verifyAndProcessMilestones(entry.getSalesOrderId());
        }

        return saved;
    }

    public List<LeadPaymentEntry> getPaymentsBySalesOrder(Long salesOrderId) {
        return paymentEntryRepository.findBySalesOrderId(salesOrderId);
    }

    public List<LeadPaymentEntry> getPaymentsByLead(Long leadId) {
        return paymentEntryRepository.findByLeadId(leadId);
    }

    public LeadPaymentEntry verifyPayment(Long entryId, String status) {
        LeadPaymentEntry entry = paymentEntryRepository.findById(entryId)
                .orElseThrow(() -> new RuntimeException("Payment entry not found"));
        entry.setStatus(status);
        LeadPaymentEntry saved = paymentEntryRepository.save(entry);

        if ("VERIFIED".equals(status) && entry.getSalesOrderId() != null) {
            updateSalesOrderPaidAmount(entry.getSalesOrderId());
            verifyAndProcessMilestones(entry.getSalesOrderId());
        }

        return saved;
    }

    private void updateSalesOrderPaidAmount(Long salesOrderId) {
        SalesOrder so = salesOrderRepository.findById(salesOrderId)
                .orElseThrow(() -> new RuntimeException("Sales order not found"));
        
        List<LeadPaymentEntry> verifiedPayments = paymentEntryRepository.findBySalesOrderId(salesOrderId);
        BigDecimal totalPaid = verifiedPayments.stream()
                .filter(p -> "VERIFIED".equals(p.getStatus()))
                .map(LeadPaymentEntry::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        so.setPaidAmount(totalPaid);
        
        if (totalPaid.compareTo(so.getTotalAmount()) >= 0) {
            so.setStatus("COMPLETED");
        } else if (totalPaid.compareTo(BigDecimal.ZERO) > 0) {
            so.setStatus("IN_PRODUCTION");
        }
        
        salesOrderRepository.save(so);
    }

    private void verifyAndProcessMilestones(Long salesOrderId) {
        SalesOrder so = salesOrderRepository.findById(salesOrderId)
                .orElseThrow(() -> new RuntimeException("Sales order not found"));

        // 50% advance check to create Job & Tasks
        BigDecimal totalPaid = so.getPaidAmount();
        BigDecimal advanceThreshold = so.getTotalAmount().multiply(new BigDecimal("0.5"));

        if (totalPaid.compareTo(advanceThreshold) >= 0) {
            Optional<Job> existingJob = jobRepository.findBySalesOrderId(salesOrderId);
            if (!existingJob.isPresent()) {
                Job job = new Job();
                job.setSalesOrderId(salesOrderId);
                job.setJobNumber("JOB-" + System.currentTimeMillis());
                job.setOverallProgress(0.0);
                Job savedJob = jobRepository.save(job);

                // Spawn Design Task automatically
                JobTask design = new JobTask();
                design.setJob(savedJob);
                design.setDepartment("DESIGN");
                design.setStatus("PENDING");
                jobTaskRepository.save(design);

                // Spawn Printing Task
                JobTask printing = new JobTask();
                printing.setJob(savedJob);
                printing.setDepartment("PRINTING");
                printing.setStatus("PENDING");
                jobTaskRepository.save(printing);

                so.setStatus("IN_DESIGN");
                salesOrderRepository.save(so);
            }
        }
    }

    public List<Map<String, Object>> getPaymentReport() {
        List<LeadPaymentEntry> entries = paymentEntryRepository.findAll();
        List<Map<String, Object>> report = new ArrayList<>();
        for (LeadPaymentEntry entry : entries) {
            Map<String, Object> map = new HashMap<>();
            String txId = entry.getReferenceNo();
            if (txId == null || txId.trim().isEmpty()) {
                txId = "PAY-" + String.format("%04d", entry.getId() != null ? entry.getId() : 0);
            }
            map.put("id", txId);
            map.put("entryId", entry.getId());

            String clientName = "Unknown Client";
            if (entry.getLeadId() != null) {
                Optional<Lead> leadOpt = leadRepository.findById(entry.getLeadId());
                if (leadOpt.isPresent() && leadOpt.get().getName() != null && !leadOpt.get().getName().trim().isEmpty()) {
                    clientName = leadOpt.get().getName();
                } else {
                    clientName = "Lead #" + entry.getLeadId();
                }
            }
            map.put("client", clientName);

            String invoiceNo = "INV-" + (1000 + (entry.getId() != null ? entry.getId() : 0));
            if (entry.getSalesOrderId() != null) {
                Optional<SalesOrder> soOpt = salesOrderRepository.findById(entry.getSalesOrderId());
                if (soOpt.isPresent() && soOpt.get().getSoNumber() != null) {
                    invoiceNo = soOpt.get().getSoNumber();
                } else {
                    invoiceNo = "SO-" + entry.getSalesOrderId();
                }
            }
            map.put("invoice", invoiceNo);

            String dateStr = entry.getCreatedAt() != null ? entry.getCreatedAt().toLocalDate().toString() : java.time.LocalDate.now().toString();
            map.put("date", dateStr);

            map.put("method", entry.getPaymentMethod() != null ? entry.getPaymentMethod() : "Bank Transfer");

            String status = entry.getStatus() != null ? entry.getStatus() : "PENDING";
            if ("VERIFIED".equalsIgnoreCase(status)) status = "Completed";
            else if ("PENDING".equalsIgnoreCase(status)) status = "Pending";
            else if ("REJECTED".equalsIgnoreCase(status)) status = "Failed";
            map.put("status", status);

            map.put("amount", entry.getAmount() != null ? entry.getAmount() : BigDecimal.ZERO);

            report.add(map);
        }
        return report;
    }
}
