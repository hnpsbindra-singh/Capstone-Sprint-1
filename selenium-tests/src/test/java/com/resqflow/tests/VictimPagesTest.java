package com.resqflow.tests;

import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class VictimPagesTest extends BaseTest {

    @Test
    @DisplayName("Victim can log in and access all Victim pages")
    void shouldLoadAllVictimPages() {
        String email = System.getProperty("victimEmail", "").trim();
        String password = System.getProperty("victimPassword", "").trim();
        Assumptions.assumeFalse(email.isEmpty() || password.isEmpty(), "victimEmail/victimPassword not provided");

        loginAs(email, password, "/victim");

        String dashboardText = openDashboardRouteAndGetText("/victim");
        assertFalse(dashboardText.contains("404 NOT_FOUND"));

        String createReportText = openDashboardRouteAndGetText("/victim/create-report");
        assertFalse(createReportText.contains("404 NOT_FOUND"));

        String myReportsText = openDashboardRouteAndGetText("/victim/my-reports");
        assertFalse(myReportsText.contains("404 NOT_FOUND"));

        String analysisText = openDashboardRouteAndGetText("/victim/report-analysis");
        assertFalse(analysisText.contains("404 NOT_FOUND"));

        String heatmapText = openDashboardRouteAndGetText("/victim/heatmap");
        assertTrue(heatmapText.contains("Disaster Hazard Heatmap"));
    }
}
