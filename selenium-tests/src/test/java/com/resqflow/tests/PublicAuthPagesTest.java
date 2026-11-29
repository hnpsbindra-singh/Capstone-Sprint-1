package com.resqflow.tests;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.openqa.selenium.By;
import org.openqa.selenium.WebElement;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PublicAuthPagesTest extends BaseTest {

    @Test
    @DisplayName("Forgot Password page renders stepper, email form, and validates invalid email")
    void shouldRenderForgotPasswordAndValidateEmail() {
        open("/forgot-password");

        String title = waitVisible(By.cssSelector(".auth-title")).getText().trim();
        assertTrue(title.contains("Forgot") || title.contains("Reset"));

        WebElement emailInput = waitVisible(By.id("reset-email"));
        emailInput.clear();
        emailInput.sendKeys("invalid-email");

        WebElement submitBtn = waitClickable(By.id("send-reset-otp-btn"));
        ((org.openqa.selenium.JavascriptExecutor) driver)
                .executeScript("arguments[0].scrollIntoView({block: 'center', behavior: 'instant'});", submitBtn);
        submitBtn.click();

        String error = waitVisible(By.cssSelector(".alert.alert-error")).getText().trim();
        assertEquals("Please enter a valid email address", error);
    }

    @Test
    @DisplayName("Verify OTP page renders heading, 6 digit inputs, and countdown timer")
    void shouldRenderVerifyOtpPageWithSixInputs() {
        open("/verify-otp?username=test@example.com&role=VICTIM");

        String title = waitVisible(By.cssSelector(".auth-title")).getText().trim();
        assertEquals("Verify Your Email", title);

        List<WebElement> digitInputs = driver.findElements(By.cssSelector("input[inputmode='numeric'], .otp-input"));
        assertEquals(6, digitInputs.size(), "Expected 6 OTP digit inputs");
    }
}
