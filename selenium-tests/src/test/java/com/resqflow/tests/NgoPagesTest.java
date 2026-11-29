package com.resqflow.tests;

import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertTrue;

class NgoPagesTest extends BaseTest {

    @Test
    @DisplayName("NGO can log in and access all NGO pages")
    void shouldLoadAllNgoPages() {
        String email = System.getProperty("ngoEmail", "").trim();
        String password = System.getProperty("ngoPassword", "").trim();
        Assumptions.assumeFalse(email.isEmpty() || password.isEmpty(), "ngoEmail/ngoPassword not provided");

        loginAs(email, password, "/ngo");

        String dashboardText = openDashboardRouteAndGetText("/ngo");
        assertTrue(dashboardText.contains("NGO Dashboard"));

        String createRequestText = openDashboardRouteAndGetText("/ngo/create-request");
        assertTrue(createRequestText.contains("Create Resource Request"));

        String myRequestsText = openDashboardRouteAndGetText("/ngo/my-requests");
        assertTrue(myRequestsText.contains("My Resource Requests"));

        String manageDonationsText = openDashboardRouteAndGetText("/ngo/manage-donations");
        assertTrue(manageDonationsText.contains("Manage Donations"));

        String heatmapText = openDashboardRouteAndGetText("/ngo/heatmap");
        assertTrue(heatmapText.contains("Disaster Hazard Heatmap"));
    }
}
