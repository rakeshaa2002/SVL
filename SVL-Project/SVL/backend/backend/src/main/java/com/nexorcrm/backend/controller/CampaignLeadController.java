package com.nexorcrm.backend.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nexorcrm.backend.dto.CampaignLeadAssignRequest;
import com.nexorcrm.backend.dto.CampaignLeadResponse;
import com.nexorcrm.backend.dto.LeadResponse;
import com.nexorcrm.backend.service.CampaignLeadService;
import com.nexorcrm.backend.service.MetaLeadRetrievalService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/campaign-leads")
public class CampaignLeadController {

    private final CampaignLeadService campaignLeadService;
    private final MetaLeadRetrievalService metaLeadRetrievalService;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Value("${meta.verify-token}")
    private String verifyToken;

    public CampaignLeadController(
            CampaignLeadService campaignLeadService,
            MetaLeadRetrievalService metaLeadRetrievalService) {

        this.campaignLeadService = campaignLeadService;
        this.metaLeadRetrievalService = metaLeadRetrievalService;
    }

    /**
     * ===========================================================
     * META WEBHOOK VERIFICATION (GET)
     * ===========================================================
     */
    @GetMapping("/incoming-lead")
    public ResponseEntity<String> verifyWebhook(
            @RequestParam(value = "hub.mode", required = false) String mode,
            @RequestParam(value = "hub.verify_token", required = false) String token,
            @RequestParam(value = "hub.challenge", required = false) String challenge) {

        System.out.println("==============================");
        System.out.println("Mode      : [" + mode + "]");
        System.out.println("Token     : [" + token + "]");
        System.out.println("Expected  : [" + verifyToken + "]");
        System.out.println("Challenge : [" + challenge + "]");
        System.out.println("==============================");

        if ("subscribe".equals(mode) && token != null && verifyToken.trim().equals(token.trim())) {
            return ResponseEntity.ok(challenge);
        }

        return ResponseEntity.status(HttpStatus.FORBIDDEN).body("Verification failed");
    }

    /**
     * ===========================================================
     * LIST CAMPAIGN LEADS
     * ===========================================================
     */
    @GetMapping
    public ResponseEntity<List<CampaignLeadResponse>> listPendingCampaignLeads() {
        return ResponseEntity.ok(campaignLeadService.listPendingCampaignLeads());
    }

    /**
     * ===========================================================
     * ASSIGN CAMPAIGN LEAD
     * ===========================================================
     */
    @PostMapping("/{id}/assign")
    public ResponseEntity<LeadResponse> assignCampaignLead(
            @PathVariable("id") Long id,
            @RequestBody CampaignLeadAssignRequest request,
            Authentication authentication) {

        String actorPrincipal = authentication.getName();

        LeadResponse res = campaignLeadService.assignCampaignLead(
                id,
                request.getEmployeeId(),
                request.getLeadGroupId(),
                actorPrincipal);

        return ResponseEntity.ok(res);
    }

    /**
     * ===========================================================
     * META WEBHOOK RECEIVER (POST)
     * ===========================================================
     */
    @PostMapping("/incoming-lead")
    public ResponseEntity<String> receiveWebhook(
            @RequestBody String requestBody) {

        try {

            System.out.println("META WEBHOOK PAYLOAD:");
            System.out.println(requestBody);

            JsonNode root = objectMapper.readTree(requestBody);

            if (root.has("entry")) {

                for (JsonNode entry : root.get("entry")) {

                    if (entry.has("changes")) {

                        for (JsonNode change : entry.get("changes")) {

                            JsonNode value = change.get("value");

                            if (value != null && value.has("leadgen_id")) {

                                String leadGenId = value.get("leadgen_id").asText();

                                System.out.println("Lead ID : " + leadGenId);

                                Map<String, String> leadDetails = metaLeadRetrievalService.fetchLeadDetails(leadGenId);

                                campaignLeadService.saveIncomingLead(leadDetails);
                            }
                        }
                    }
                }

            } else {
                // Manual POST from Postman
                Map<String, String> request = objectMapper.readValue(requestBody, Map.class);

                campaignLeadService.saveIncomingLead(request);
            }

            return ResponseEntity.ok("EVENT_RECEIVED");

        } catch (Exception e) {

            e.printStackTrace();

            // Return 200 so Meta doesn't continuously retry
            return ResponseEntity.ok("ERROR_BUT_ACKNOWLEDGED");
        }
    }

    /**
     * ===========================================================
     * DELETE CAMPAIGN LEAD
     * ===========================================================
     */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteCampaignLead(
            @PathVariable("id") Long id) {

        campaignLeadService.deleteCampaignLead(id);

        return ResponseEntity.ok().build();
    }
}