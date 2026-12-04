const SETTINGS_STORAGE_KEY = "futureMemoryLibrarySettings";
function getSavedSettings() {
    try {
        const savedData = localStorage.getItem(SETTINGS_STORAGE_KEY);

        if (!savedData) {
            return { ...defaultSettings };
        }

        const savedSettings = JSON.parse(savedData);

        return {
            ...defaultSettings,
            ...savedSettings
        };

    } catch (error) {
        console.error("Unable to read saved settings:", error);

        return { ...defaultSettings };
    }
}
function applyGlobalSettings(settings) {

    let selectedTheme = settings.themeMode;

    if (selectedTheme === "system") {
        selectedTheme = window.matchMedia(
            "(prefers-color-scheme: dark)"
        ).matches ? "dark" : "light";
    }

    document.body.dataset.theme = selectedTheme;
    document.body.dataset.accent = settings.accentColor;
    document.body.dataset.density = settings.displayDensity;
    document.documentElement.lang = settings.interfaceLanguage;
    document.documentElement.dir =
        settings.interfaceLanguage === "ar" ? "rtl" : "ltr";

    document.body.classList.toggle(
        "high-contrast",
        Boolean(settings.highContrast)
    );
}
const defaultSettings = {
    libraryName: "Future Memory Library",
    libraryEmail: "",
    libraryDescription:
        "A digital library dedicated to preserving digital resources for future generations.",
    institutionName: "",
    libraryWebsite: "",
    libraryId: "FML-2026",
    adminName: "Shaza Baher",

    interfaceLanguage: "en",
    resourceLanguage: "en",
    dateFormat: "DD/MM/YYYY",
    timeZone: "Africa/Cairo",

    themeMode: "light",
    accentColor: "turquoise",
    displayDensity: "comfortable",
    defaultView: "grid",
    showLabels: true,
    highContrast: false,

    metadataStandard: "dublin-core",
    metadataLanguage: "en",
    identifierPrefix: "FML",
    catalogingStatus: "draft",
    requireEssentialMetadata: true,
    authorityControl: false,

    checksumAlgorithm: "sha256",
    integrityFrequency: "weekly",
    preservationFormat: "pdf-a",
    formatReview: "monthly",
    integrityMonitoring: true,
    obsoleteFormatAlerts: true,
    preserveOriginals: true,

    storageLocation: "local",
    backupFrequency: "daily",
    backupCopies: "3",
    retentionPeriod: "90",
    verifyBackups: true,
    separateCopies: true,

    defaultRole: "viewer",
    sessionTimeout: "30",
    approveAccounts: true,
    auditLogging: true,

    backupAlerts: true,
    integrityAlerts: true,
    formatAlerts: true,
    metadataAlerts: true,
    maintenanceAlerts: true,

    recordsPerPage: "20",
    maintenanceMode: false,
    confirmReset: true
};
const settingsForm = document.getElementById("settings-form");
const saveStatus = document.getElementById("settings-last-saved");
const resetButton = document.getElementById("reset-settings");
let hasUnsavedChanges = false;
function getSettingControls() {
    return document.querySelectorAll("[data-setting]");
}
function readSettingsFromForm() {
    const currentSettings = {};

    getSettingControls().forEach((control) => {
        const key = control.dataset.setting;

        if (control.type === "checkbox") {
            currentSettings[key] = control.checked;
        } else {
            currentSettings[key] = control.value;
        }
    });

    return currentSettings;
}
function applySettingsToForm(settings) {
    getSettingControls().forEach((control) => {
        const key = control.dataset.setting;

        if (!Object.prototype.hasOwnProperty.call(settings, key)) {
            return;
        }

        if (control.type === "checkbox") {
            control.checked = Boolean(settings[key]);
        } else {
            control.value = settings[key];
        }
    });
}
function loadSettings() {
    const currentSettings = getSavedSettings();

    if (settingsForm) {
        applySettingsToForm(currentSettings);
    }

    applyGlobalSettings(currentSettings);

    if (saveStatus) {
        const savedData = localStorage.getItem(SETTINGS_STORAGE_KEY);

        if (savedData) {
            saveStatus.textContent = "Previously saved settings loaded.";
        }
    }
}
function applyAppearance(settings) {
    let selectedTheme = settings.themeMode;
if (selectedTheme === "system") {
        selectedTheme = window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light";
    }

    document.body.dataset.theme = selectedTheme;
    document.body.dataset.accent = settings.accentColor;
    document.body.dataset.density = settings.displayDensity;

    document.documentElement.lang = settings.interfaceLanguage;

    if (settings.interfaceLanguage === "ar") {
        document.documentElement.dir = "rtl";
    } else {
        document.documentElement.dir = "ltr";
    }

    document.body.classList.toggle(
        "high-contrast",
        Boolean(settings.highContrast)
    );
}
function saveSettings() {
    if (!settingsForm.reportValidity()) {
        return;
    }

    const currentSettings = readSettingsFromForm();

    try {
        localStorage.setItem(
            SETTINGS_STORAGE_KEY,
            JSON.stringify(currentSettings)
        );

        applyAppearance(currentSettings);

        hasUnsavedChanges = false;

        const currentTime = new Date();

        saveStatus.textContent =
            "Last saved: " +
            currentTime.toLocaleString();

        saveStatus.setAttribute("role", "status");
    } catch (error) {
        console.error("Unable to save settings:", error);

        saveStatus.textContent =
            "Settings could not be saved in this browser.";
    }
}
function markSettingsAsChanged() {
    hasUnsavedChanges = true;

    saveStatus.textContent = "You have unsaved changes.";
}
function resetSettings() {
    const currentSettings = readSettingsFromForm();

    const shouldConfirm = currentSettings.confirmReset;

    if (
        shouldConfirm &&
        !window.confirm(
            "Are you sure you want to restore all settings to their default values?"
        )
    ) {
        return;
    }

    try {
        localStorage.removeItem(SETTINGS_STORAGE_KEY);

        applySettingsToForm(defaultSettings);
        applyAppearance(defaultSettings);

        hasUnsavedChanges = false;

        saveStatus.textContent =
            "Default settings have been restored.";
    } catch (error) {
        console.error("Unable to reset settings:", error);

        saveStatus.textContent =
            "Settings could not be reset.";
    }
}
if (settingsForm) {

    getSettingControls().forEach((control) => {
        control.addEventListener("input", markSettingsAsChanged);
        control.addEventListener("change", markSettingsAsChanged);
    });

    settingsForm.addEventListener("submit", (event) => {
        event.preventDefault();
        saveSettings();
    });


    if (resetButton) {
        resetButton.addEventListener("click", resetSettings);
    }

}
window.addEventListener("beforeunload", (event) => {
    if (!hasUnsavedChanges) {
        return;
    }

    event.preventDefault();
    event.returnValue = "";
});
const systemThemePreference = window.matchMedia(
    "(prefers-color-scheme: dark)"
);

systemThemePreference.addEventListener("change", () => {
    const currentSettings = getSavedSettings();

    if (currentSettings.themeMode === "system") {
        applyGlobalSettings(currentSettings);
    }
});
loadSettings();