// Native details and CSS keep the full menu usable without JavaScript.
const siteMenu = document.querySelector('.site-menu');
const siteNavigation = document.getElementById('site-navigation');
const siteMenuTrigger = siteMenu.querySelector('summary');

// Do not leave a mobile focus trap active when the sidebar takes over.
window.matchMedia('(min-width: 1024px)').addEventListener('change', () => {
    siteMenu.open = false;
});

function closeSiteMenu() {
    siteMenu.open = false;
    siteMenuTrigger.focus({preventScroll: true});
}

document.addEventListener('click', (event) => {
    if (!siteMenu.open || siteMenu.contains(event.target)) return;
    if (!siteNavigation.contains(event.target) || event.target.closest('a')) closeSiteMenu();
});

document.addEventListener('keydown', (event) => {
    if (!siteMenu.open) return;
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
