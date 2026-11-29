package com.resqflow.tests;

import com.resqflow.pages.RegisterPage;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.openqa.selenium.By;
import org.openqa.selenium.support.ui.ExpectedConditions;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RegisterPageTest extends BaseTest {

    @Test
    @DisplayName("Register page preselects role from query param and shows NGO policy banner")
    void shouldPreselectRoleAndShowNgoBanner() {
        open("/register?role=DONOR");
        RegisterPage registerPage = new RegisterPage(driver, wait);

        assertEquals("Create Account", registerPage.getTitle());
        assertTrue(registerPage.isRoleActive(RegisterPage.ROLE_DONOR));

        registerPage.selectRole(RegisterPage.ROLE_NGO);
        assertTrue(registerPage.isRoleActive(RegisterPage.ROLE_NGO));
        assertTrue(waitVisible(By.tagName("body")).getText().contains("NGO Verification Policy:"));
    }

    @Test
    @DisplayName("Register form validates email, password length, and password confirmation")
    void shouldValidateRegisterFormClientSide() {
        open("/register");
        RegisterPage registerPage = new RegisterPage(driver, wait);

        registerPage.fillForm("Test User", "invalid-email", "Password12", "Password12");
        registerPage.submit();
        assertEquals("Please enter a valid email address", registerPage.getErrorAlertText());

        registerPage.fillForm("Test User", "test@example.com", "short", "short");
        registerPage.submit();
        assertEquals("Password must be between 8 and 15 characters", registerPage.getErrorAlertText());

        registerPage.fillForm("Test User", "test@example.com", "Password12", "Different12");
        registerPage.submit();
        assertEquals("Passwords do not match", registerPage.getErrorAlertText());
    }

    @Test
    @DisplayName("Register page Sign in link navigates to /login")
    void shouldNavigateToLogin() {
        open("/register");
        RegisterPage registerPage = new RegisterPage(driver, wait);

        registerPage.clickSignInLink();
        wait.until(ExpectedConditions.urlContains("/login"));
        assertTrue(driver.getCurrentUrl().endsWith("/login"));
    }
}
