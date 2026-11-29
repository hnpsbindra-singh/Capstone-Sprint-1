package com.resqflow.tests;

import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DonorPagesTest extends BaseTest {

    @Test
    @DisplayName("Donor can log in and access all Donor pages")
    void shouldLoadAllDonorPages() {
        String email = System.getProperty("donorEmail", "").trim();
        String password = System.getProperty("donorPassword", "").trim();
        Assumptions.assumeFalse(email.isEmpty() || password.isEmpty(), "donorEmail/donorPassword not provided");

        loginAs(email, password, "/donor");

        String dashboardText = openDashboardRouteAndGetText("/donor");
        assertFalse(dashboardText.contains("404 NOT_FOUND"));

        String browseText = openDashboardRouteAndGetText("/donor/browse-requests");
        assertFalse(browseText.contains("404 NOT_FOUND"));

        String myDonationsText = openDashboardRouteAndGetText("/donor/my-donations");
        assertTrue(myDonationsText.contains("My Donations"));

        String heatmapText = openDashboardRouteAndGetText("/donor/heatmap");
        assertTrue(heatmapText.contains("Disaster Hazard Heatmap"));
    }
}
