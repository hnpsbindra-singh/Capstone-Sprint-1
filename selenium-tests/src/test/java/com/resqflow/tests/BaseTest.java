package com.resqflow.tests;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.openqa.selenium.By;
import org.openqa.selenium.JavascriptExecutor;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.chrome.ChromeDriver;
import org.openqa.selenium.chrome.ChromeOptions;
import org.openqa.selenium.safari.SafariDriver;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.time.Duration;

/**
 * Base test class configuring WebDriver, explicit waits, and target baseUrl.
 */
public abstract class BaseTest {

    protected static final String DEFAULT_BASE_URL = "https://capstone-sprint-1-lrp9.vercel.app";
    protected static final Duration DEFAULT_TIMEOUT = Duration.ofSeconds(15);

    protected WebDriver driver;
    protected WebDriverWait wait;
    protected String baseUrl;

    @BeforeEach
    void setUp() {
        String configuredUrl = System.getProperty("baseUrl", "").trim();
        baseUrl = configuredUrl.isEmpty() ? DEFAULT_BASE_URL : configuredUrl.replaceAll("/+$", "");

        String browser = System.getProperty("browser", "chrome").trim().toLowerCase();
        boolean headless = Boolean.parseBoolean(System.getProperty("headless", "true"));

        if ("safari".equals(browser)) {
            driver = new SafariDriver();
        } else {
            ChromeOptions options = new ChromeOptions();
            if (headless) {
                options.addArguments("--headless=new");
            }
            options.addArguments("--window-size=1440,1200");
            options.addArguments("--no-sandbox");
            options.addArguments("--disable-dev-shm-usage");
            driver = new ChromeDriver(options);
        }

        driver.manage().timeouts().implicitlyWait(Duration.ofSeconds(2));
        driver.manage().timeouts().pageLoadTimeout(Duration.ofSeconds(30));
        wait = new WebDriverWait(driver, DEFAULT_TIMEOUT);
    }

    @AfterEach
    void tearDown() {
        if (driver != null) {
            driver.quit();
        }
    }

    protected void open(String path) {
        String normalizedPath = path.startsWith("/") ? path : "/" + path;
        if (!driver.getCurrentUrl().startsWith(baseUrl)) {
            driver.get(baseUrl + "/");
        }
        ((JavascriptExecutor) driver).executeScript("sessionStorage.setItem('pwa-dismissed', '1');");
        driver.get(baseUrl + normalizedPath);
    }

    protected WebElement waitVisible(By locator) {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(locator));
    }

    protected WebElement waitClickable(By locator) {
        return wait.until(ExpectedConditions.elementToBeClickable(locator));
    }

    protected void scrollAndClick(By locator) {
        WebElement element = waitClickable(locator);
        ((JavascriptExecutor) driver).executeScript("arguments[0].scrollIntoView({block: 'center', behavior: 'instant'});", element);
        element.click();
    }

    protected void loginAs(String email, String password, String expectedRolePath) {
        open("/login");
        com.resqflow.pages.LoginPage loginPage = new com.resqflow.pages.LoginPage(driver, wait);
        loginPage.enterEmail(email);
        loginPage.enterPassword(password);
        loginPage.submit();
        wait.until(ExpectedConditions.urlContains(expectedRolePath));
        waitVisible(By.cssSelector("main.dashboard-main"));
    }

    protected String openDashboardRouteAndGetText(String routePath) {
        open(routePath);
        wait.until(ExpectedConditions.urlContains(routePath));
        waitVisible(By.cssSelector("main.dashboard-main"));
        // Wait for lazy-loaded Suspense fallback and page-level loading spinners to finish
        wait.until(d -> {
            if (!d.findElements(By.cssSelector("main.dashboard-main .loading-container")).isEmpty()) {
                return false;
            }
            String text = d.findElement(By.cssSelector("main.dashboard-main")).getText();
            return text != null && !text.isBlank() && !text.contains("Loading view...");
        });
        return driver.findElement(By.cssSelector("main.dashboard-main")).getText();
    }
}
