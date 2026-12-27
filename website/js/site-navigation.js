// Native details and CSS keep the full menu and language picker usable without JavaScript.
const siteMenu = document.querySelector('.site-menu');
const siteNavigation = document.getElementById('site-navigation');
const siteMenuTrigger = siteMenu?.querySelector('summary');
const siteLanguage = document.querySelector('.site-language');
const siteLanguageTrigger = siteLanguage?.querySelector('summary');

function closeSiteMenu(restoreFocus = true) {
    if (!siteMenu || !siteMenu.open) return;
    siteMenu.open = false;
    if (restoreFocus) siteMenuTrigger?.focus({preventScroll: true});
}

function closeSiteLanguage(restoreFocus = true) {
    if (!siteLanguage || !siteLanguage.open) return;
    siteLanguage.open = false;
    if (restoreFocus) siteLanguageTrigger?.focus({preventScroll: true});
}

siteMenu?.addEventListener('toggle', () => {
    if (siteMenu.open) closeSiteLanguage(false);
});

siteLanguage?.addEventListener('toggle', () => {
    if (siteLanguage.open) closeSiteMenu(false);
});

document.addEventListener('click', (event) => {
    if (siteLanguage?.open && !siteLanguage.contains(event.target)) {
        closeSiteLanguage(false);
    }
    if (!siteMenu?.open || siteMenu.contains(event.target)) return;
    if (!siteNavigation?.contains(event.target) || event.target.closest('a')) closeSiteMenu();
});

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        if (siteLanguage?.open) {
            closeSiteLanguage();
            event.preventDefault();
            return;
        }
        if (siteMenu?.open) {
            closeSiteMenu();
            event.preventDefault();
            return;
        }
    }
    if (!siteMenu?.open) return;
    if (event.key === 'Tab') {
        const lastLink = siteNavigation?.querySelector('section:last-child li:last-child a');
        if (event.shiftKey && document.activeElement === siteMenuTrigger) {
            lastLink?.focus();
            event.preventDefault();
        } else if (!event.shiftKey && document.activeElement === lastLink) {
            siteMenuTrigger?.focus();
            event.preventDefault();
        }
    }
});
