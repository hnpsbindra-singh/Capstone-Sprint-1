package com.resqflow.pages;

import org.openqa.selenium.By;
import org.openqa.selenium.WebDriver;
import org.openqa.selenium.WebElement;
import org.openqa.selenium.support.ui.ExpectedConditions;
import org.openqa.selenium.support.ui.WebDriverWait;

import java.util.List;

/**
 * Page Object for the ResQFlow Landing Page (/).
 */
public class LandingPage {

    private final WebDriver driver;
    private final WebDriverWait wait;

    public static final By BRAND_TEXT = By.cssSelector(".rp-brand-text");
    public static final By HERO_TITLE = By.cssSelector(".rp-hero-title");
    public static final By NAV_SIGN_IN = By.cssSelector(".rp-nav-actions a[href='/login']");
    public static final By NAV_REPORT_SOS = By.cssSelector(".rp-nav-actions a[href='/register?role=VICTIM']");
    public static final By HERO_DONATE_BTN = By.cssSelector(".rp-hero-actions a[href='/register?role=DONOR']");
    public static final By FRAME_TABS = By.cssSelector(".rp-frame-tab-btn");
    public static final By FRAME_BODY = By.cssSelector(".rp-frame-body");
    public static final By SECTOR_ITEMS = By.cssSelector(".rp-sector-item");

    public LandingPage(WebDriver driver, WebDriverWait wait) {
        this.driver = driver;
        this.wait = wait;
    }

    public String getBrandText() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(BRAND_TEXT)).getText().trim();
    }

    public String getHeroTitle() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(HERO_TITLE)).getText().trim();
    }

    public void clickFrameTab(String tabLabel) {
        List<WebElement> tabs = wait.until(ExpectedConditions.visibilityOfAllElementsLocatedBy(FRAME_TABS));
        for (WebElement tab : tabs) {
            if (tab.getText().trim().equalsIgnoreCase(tabLabel)) {
                ((org.openqa.selenium.JavascriptExecutor) driver)
                        .executeScript("arguments[0].scrollIntoView({block: 'center', behavior: 'instant'});", tab);
                tab.click();
                return;
            }
        }
        throw new IllegalArgumentException("Tab not found: " + tabLabel);
    }

    public String waitForFrameBodyContaining(String expectedText) {
        wait.until(ExpectedConditions.textToBePresentInElementLocated(FRAME_BODY, expectedText));
        return driver.findElement(FRAME_BODY).getText();
    }

    public String getFrameBodyText() {
        return wait.until(ExpectedConditions.visibilityOfElementLocated(FRAME_BODY)).getText();
    }

    public void selectHotspotByIndex(int index) {
        List<WebElement> items = wait.until(ExpectedConditions.visibilityOfAllElementsLocatedBy(SECTOR_ITEMS));
        WebElement item = items.get(index);
        ((org.openqa.selenium.JavascriptExecutor) driver)
                .executeScript("arguments[0].scrollIntoView({block: 'center', behavior: 'instant'});", item);
        item.click();
    }

    public void clickSignIn() {
        wait.until(ExpectedConditions.elementToBeClickable(NAV_SIGN_IN)).click();
    }

    public void clickReportSos() {
        wait.until(ExpectedConditions.elementToBeClickable(NAV_REPORT_SOS)).click();
    }

    public void clickDonateSupplies() {
        wait.until(ExpectedConditions.elementToBeClickable(HERO_DONATE_BTN)).click();
    }
}
