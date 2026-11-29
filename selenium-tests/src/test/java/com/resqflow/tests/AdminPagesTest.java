package com.resqflow.tests;

import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AdminPagesTest extends BaseTest {

    @Test
    @DisplayName("Admin can log in and access all Admin pages")
    void shouldLoadAllAdminPages() {
        String email = System.getProperty("adminEmail", "").trim();
        String password = System.getProperty("adminPassword", "").trim();
        Assumptions.assumeFalse(email.isEmpty() || password.isEmpty(), "adminEmail/adminPassword not provided");

        loginAs(email, password, "/admin");

        String dashboardText = openDashboardRouteAndGetText("/admin");
        assertFalse(dashboardText.contains("404 NOT_FOUND"));

        String floodReportsText = openDashboardRouteAndGetText("/admin/flood-reports");
        assertFalse(floodReportsText.contains("404 NOT_FOUND"));

        String manageVictimsText = openDashboardRouteAndGetText("/admin/manage-victims");
        assertFalse(manageVictimsText.contains("404 NOT_FOUND"));

        String ngoRequestsText = openDashboardRouteAndGetText("/admin/ngo-requests");
        assertFalse(ngoRequestsText.contains("404 NOT_FOUND"));

        String donationsText = openDashboardRouteAndGetText("/admin/donations");
        assertFalse(donationsText.contains("404 NOT_FOUND"));

        String heatmapText = openDashboardRouteAndGetText("/admin/heatmap");
        assertTrue(heatmapText.contains("Disaster Hazard Heatmap"));
    }
}
