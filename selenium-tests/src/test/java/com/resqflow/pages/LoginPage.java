package com.resqflow.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

/**
 * Page Object for the ResQFlow Login Page (/login).
 */
public class LoginPage {

    private final WebDriver driver;
    private final WebDriverWait wait;

    public static final By TITLE = By.cssSelector(".auth-title");
    public static final By EMAIL_INPUT = By.id("login-username");
    public static final By PASSWORD_INPUT = By.id("login-password");
    public static final By PASSWORD_TOGGLE_BTN = By.cssSelector(".auth-eye-btn");
    public static final By SUBMIT_BTN = By.id("login-submit-btn");
    public static final By ERROR_ALERT = By.cssSelector(".alert.alert-error");
    public static final By FORGOT_PASSWORD_LINK = By.cssSelector("a[href='/forgot-password']");
    public static final By REGISTER_LINK = By.cssSelector(".auth-footer a[href='/register']");

    public LoginPage(WebDriver driver, WebDriverWait wait) {
        this.driver = driver;
        this.wait = wait;
    }

    public String getTitle() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(TITLE)).getText().trim();
    }

    public void enterEmail(String email) {
        WebElement input = wait.until(ExpectedConditions.visibilityOfElementLocated(EMAIL_INPUT));
        input.clear();
        input.sendKeys(email);
    }

    public void enterPassword(String password) {
        WebElement input = wait.until(ExpectedConditions.visibilityOfElementLocated(PASSWORD_INPUT));
        input.clear();
        input.sendKeys(password);
    }

    public void togglePasswordVisibility() {
        wait.until(ExpectedConditions.elementToBeClickable(PASSWORD_TOGGLE_BTN)).click();
    }

    public String getPasswordInputType() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(PASSWORD_INPUT)).getAttribute("type");
    }

    public void submit() {
        WebElement btn = wait.until(ExpectedConditions.elementToBeClickable(SUBMIT_BTN));
        ((org.openqa.selenium.JavascriptExecutor) driver)
                .executeScript("arguments[0].scrollIntoView({block: 'center'});", btn);
        btn.click();
    }

    public String getErrorAlertText() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(ERROR_ALERT)).getText().trim();
    }

    public void clickForgotPassword() {
        wait.until(ExpectedConditions.elementToBeClickable(FORGOT_PASSWORD_LINK)).click();
    }

    public void clickRegisterLink() {
        wait.until(ExpectedConditions.elementToBeClickable(REGISTER_LINK)).click();
    }
}
