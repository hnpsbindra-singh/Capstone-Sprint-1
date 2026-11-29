package com.resqflow.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

/**
 * Page Object for the ResQFlow Registration Page (/register).
 */
public class RegisterPage {

    private final WebDriver driver;
    private final WebDriverWait wait;

    public static final By TITLE = By.cssSelector(".auth-title");
    public static final By ROLE_VICTIM = By.id("role-victim");
    public static final By ROLE_DONOR = By.id("role-donor");
    public static final By ROLE_NGO = By.id("role-ngo");
    public static final By NAME_INPUT = By.id("reg-name");
    public static final By EMAIL_INPUT = By.id("reg-username");
    public static final By PASSWORD_INPUT = By.id("reg-password");
    public static final By CONFIRM_PASSWORD_INPUT = By.id("reg-confirm");
    public static final By SUBMIT_BTN = By.id("register-submit-btn");
    public static final By ERROR_ALERT = By.cssSelector(".alert.alert-error");
    public static final By SIGN_IN_LINK = By.cssSelector(".auth-footer a[href='/login']");

    public RegisterPage(WebDriver driver, WebDriverWait wait) {
        this.driver = driver;
        this.wait = wait;
    }

    public String getTitle() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(TITLE)).getText().trim();
    }

    public void selectRole(By roleButton) {
        wait.until(ExpectedConditions.elementToBeClickable(roleButton)).click();
    }

    public boolean isRoleActive(By roleButton) {
        String classes = wait.until(ExpectedConditions.visibilityOfElementLocated(roleButton)).getAttribute("class");
        return classes != null && classes.contains("role-card-active");
    }

    public void fillForm(String name, String email, String password, String confirmPassword) {
        WebElement nameEl = wait.until(ExpectedConditions.visibilityOfElementLocated(NAME_INPUT));
        nameEl.clear();
        nameEl.sendKeys(name);

        WebElement emailEl = driver.findElement(EMAIL_INPUT);
        emailEl.clear();
        emailEl.sendKeys(email);

        WebElement passEl = driver.findElement(PASSWORD_INPUT);
        passEl.clear();
        passEl.sendKeys(password);

        WebElement confirmEl = driver.findElement(CONFIRM_PASSWORD_INPUT);
        confirmEl.clear();
        confirmEl.sendKeys(confirmPassword);
    }

    public void submit() {
        WebElement btn = wait.until(ExpectedConditions.elementToBeClickable(SUBMIT_BTN));
        ((org.openqa.selenium.JavascriptExecutor) driver)
                .executeScript("arguments[0].scrollIntoView({block: 'center', behavior: 'instant'});", btn);
        btn.click();
    }

    public String getErrorAlertText() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(ERROR_ALERT)).getText().trim();
    }

    public void clickSignInLink() {
        WebElement link = wait.until(ExpectedConditions.elementToBeClickable(SIGN_IN_LINK));
        ((org.openqa.selenium.JavascriptExecutor) driver)
                .executeScript("arguments[0].scrollIntoView({block: 'center', behavior: 'instant'});", link);
        link.click();
    }
}
