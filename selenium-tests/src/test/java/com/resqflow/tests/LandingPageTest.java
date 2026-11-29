package com.resqflow.tests;

import com.resqflow.pages.LandingPage;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.openqa.selenium.support.ui.ExpectedConditions;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LandingPageTest extends BaseTest {

    @Test
    @DisplayName("Landing page loads with ResQFlow brand and hero headline")
    void shouldLoadLandingPageWithHeroContent() {
        open("/");
        LandingPage landing = new LandingPage(driver, wait);

        assertEquals("ResQFlow", landing.getBrandText());
        assertEquals("Software for real-time flood response.", landing.getHeroTitle());
    }

    @Test
    @DisplayName("Interactive software preview tabs and hotspot selector update content")
    void shouldSwitchInteractivePreviewTabsAndHotspots() {
        open("/");
        LandingPage landing = new LandingPage(driver, wait);

        // Default tab: Citizen SOS Signal
        assertTrue(landing.getFrameBodyText().toLowerCase().contains("gps location capture"));

        // Switch to Live Incident Map
        landing.clickFrameTab("Live Incident Map");
        String mapText = landing.waitForFrameBodyContaining("Yamuna Basin, Delhi");
        assertTrue(mapText.contains("Yamuna Basin, Delhi"));
        assertTrue(mapText.contains("Rescue Squad En Route"));

        // Select second hotspot (Kaziranga Buffer, Assam)
        landing.selectHotspotByIndex(1);
        assertTrue(landing.waitForFrameBodyContaining("Air-boat Evacuation Underway")
                .contains("Air-boat Evacuation Underway"));

        // Switch to Delivery PIN Verification
        landing.clickFrameTab("Delivery PIN Verification");
        assertTrue(landing.waitForFrameBodyContaining("DONOR VERIFICATION PIN")
                .contains("DONOR VERIFICATION PIN"));
    }

    @Test
    @DisplayName("Landing page CTAs navigate to Login and role-specific Register pages")
    void shouldNavigateFromLandingCtas() {
        open("/");
        LandingPage landing = new LandingPage(driver, wait);

        landing.clickSignIn();
        wait.until(ExpectedConditions.urlContains("/login"));
        assertTrue(driver.getCurrentUrl().endsWith("/login"));

        open("/");
        landing.clickReportSos();
        wait.until(ExpectedConditions.urlContains("/register?role=VICTIM"));
        assertTrue(driver.getCurrentUrl().contains("/register?role=VICTIM"));

        open("/");
        landing.clickDonateSupplies();
        wait.until(ExpectedConditions.urlContains("/register?role=DONOR"));
        assertTrue(driver.getCurrentUrl().contains("/register?role=DONOR"));
    }
}
