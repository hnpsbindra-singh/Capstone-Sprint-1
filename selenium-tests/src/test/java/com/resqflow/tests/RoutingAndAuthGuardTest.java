package com.resqflow.tests;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.openqa.selenium.By;
import org.openqa.selenium.support.ui.ExpectedConditions;

import static org.junit.jupiter.api.Assertions.assertTrue;

class RoutingAndAuthGuardTest extends BaseTest {

    @ParameterizedTest
    @ValueSource(strings = {"/victim", "/donor", "/ngo", "/admin"})
    @DisplayName("Unauthenticated access to protected role routes redirects to /login")
    void shouldRedirectProtectedRoutesWhenUnauthenticated(String protectedPath) {
        open(protectedPath);
        wait.until(ExpectedConditions.urlContains("/login"));
        assertTrue(driver.getCurrentUrl().endsWith("/login"));
    }

    @Test
    @DisplayName("Unknown route renders 404 Not Found page with requested path")
    void shouldRenderNotFoundPageForUnknownRoute() {
        String missingPath = "/non-existent-route-selenium";
        open(missingPath);

        String bodyText = waitVisible(By.cssSelector(".not-found-page")).getText();
        assertTrue(bodyText.contains("404"));
        assertTrue(bodyText.contains(missingPath));
    }
}
