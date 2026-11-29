package com.resqflow.tests;

import com.resqflow.pages.LoginPage;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.openqa.selenium.support.ui.ExpectedConditions;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LoginPageTest extends BaseTest {

    @Test
    @DisplayName("Login page renders title, inputs, and links")
    void shouldRenderLoginPageElements() {
        open("/login");
        LoginPage loginPage = new LoginPage(driver, wait);

        assertEquals("Welcome Back", loginPage.getTitle());
        assertEquals("password", loginPage.getPasswordInputType());
    }

    @Test
    @DisplayName("Login form validates invalid email and short password client-side")
    void shouldValidateEmailAndPasswordClientSide() {
        open("/login");
        LoginPage loginPage = new LoginPage(driver, wait);

        loginPage.enterEmail("not-an-email");
        loginPage.enterPassword("12345678");
        loginPage.submit();
        assertEquals("Please enter a valid email address", loginPage.getErrorAlertText());

        loginPage.enterEmail("user@example.com");
        loginPage.enterPassword("short");
        loginPage.submit();
        assertEquals("Password must be between 8 and 15 characters", loginPage.getErrorAlertText());
    }

    @Test
    @DisplayName("Password visibility toggle switches input type between password and text")
    void shouldTogglePasswordVisibility() {
        open("/login");
        LoginPage loginPage = new LoginPage(driver, wait);

        assertEquals("password", loginPage.getPasswordInputType());
        loginPage.togglePasswordVisibility();
        assertEquals("text", loginPage.getPasswordInputType());
        loginPage.togglePasswordVisibility();
        assertEquals("password", loginPage.getPasswordInputType());
    }

    @Test
    @DisplayName("Login page links navigate to Forgot Password and Register")
    void shouldNavigateToForgotPasswordAndRegister() {
        open("/login");
        LoginPage loginPage = new LoginPage(driver, wait);

        loginPage.clickForgotPassword();
        wait.until(ExpectedConditions.urlContains("/forgot-password"));
        assertTrue(driver.getCurrentUrl().endsWith("/forgot-password"));

        open("/login");
        loginPage.clickRegisterLink();
        wait.until(ExpectedConditions.urlContains("/register"));
        assertTrue(driver.getCurrentUrl().endsWith("/register"));
    }
}
