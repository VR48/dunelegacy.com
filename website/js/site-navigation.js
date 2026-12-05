// Native details and CSS keep the full menu usable without JavaScript.
const siteMenu = document.querySelector('.site-menu');
const siteNavigation = document.getElementById('site-navigation');
const siteMenuTrigger = siteMenu.querySelector('summary');
const siteMenuMobile = window.matchMedia('(max-width: 999px)');

function closeSiteMenu() {
    siteMenu.open = false;
    siteMenuTrigger.focus();
}

siteNavigation.addEventListener('click', (event) => {
    if (event.target.closest('a') && siteMenu.open) closeSiteMenu();
});

document.addEventListener('keydown', (event) => {
    if (!siteMenu.open || !siteMenuMobile.matches) return;
    if (event.key === 'Escape') {
        closeSiteMenu();
        event.preventDefault();
    } else if (event.key === 'Tab') {
        const lastLink = siteNavigation.querySelector('section:last-child li:last-child a');
        if (event.shiftKey && document.activeElement === siteMenuTrigger) {
            lastLink.focus();
            event.preventDefault();
        } else if (!event.shiftKey && document.activeElement === lastLink) {
            siteMenuTrigger.focus();
            event.preventDefault();
        }
    }
});
