// layout.js - the site's navigation bar, footer and mobile menu, shared by every page.
//
// Usage: put <script src="scripts/layout.js"></script> where the nav bar should go
// (first thing inside <body>) and an empty <footer></footer> where the footer goes.
// The nav is written in place as the page loads, so there is no flash without it.

(function () {
    const NAV_ITEMS = [
        { href: 'index.html',   label: 'Men' },
        { href: 'women.html',   label: 'Women' },
        { href: 'stats.html',   label: 'Statistics' },
        { href: 'squad.html',   label: 'Squad Builder' },
        { href: 'guide.html',   label: 'Guide' },
        { href: 'about.html',   label: 'About' },
        { href: 'contact.html', label: 'Contact' }
    ];

    const FOOTER_HTML = `
        <p>
            © 2025-2026 Probashi-Footballers.com<br />
            Made with ♥ in Canada & USA
        </p>`;

    // Current page's file name. Cloudflare serves "stats.html" as "/stats",
    // and the home page as "/", so both forms are handled.
    function currentPage() {
        let file = decodeURIComponent(location.pathname.split('/').pop());
        if (!file) return 'index.html';
        if (!file.includes('.')) file += '.html';
        return file;
    }

    function navHTML() {
        const page = currentPage();
        const items = NAV_ITEMS.map(item => `
                <li class="nav-item${item.href === page ? ' active' : ''}">
                    <a href="${item.href}" class="nav-link"${item.href === page ? ' aria-current="page"' : ''}>${item.label}</a>
                </li>`).join('');

        return `
    <nav class="navbar" aria-label="Main menu">
        <div class="nav-container">
            <div class="nav-brand">
                <img src="img/logo_48x48.png" alt="Logo" class="nav-logo">
                Probashi Footballers
            </div>
            <button type="button" class="hamburger" aria-label="Menu" aria-expanded="false" aria-controls="navMenu">
                <span class="bar"></span>
                <span class="bar"></span>
                <span class="bar"></span>
            </button>
            <ul class="nav-menu" id="navMenu">${items}
                <li class="nav-item">
                    <a href="https://www.buymeacoffee.com/probashifol" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" class="bmc-button"></a>
                </li>
            </ul>
        </div>
    </nav>`;
    }

    function setupMobileMenu() {
        const hamburger = document.querySelector('.hamburger');
        const navMenu = document.querySelector('.nav-menu');
        if (!hamburger || !navMenu) return;

        const setOpen = open => {
            navMenu.classList.toggle('active', open);
            hamburger.setAttribute('aria-expanded', String(open));
        };
        hamburger.addEventListener('click', () => setOpen(!navMenu.classList.contains('active')));

        // Escape closes the menu and goes back to its button
        document.addEventListener('keydown', event => {
            if (event.key !== 'Escape' || !navMenu.classList.contains('active')) return;
            setOpen(false);
            hamburger.focus();
        });

        // So does moving past its last link with Tab
        navMenu.addEventListener('focusout', event => {
            if (event.relatedTarget && !navMenu.contains(event.relatedTarget) && event.relatedTarget !== hamburger) setOpen(false);
        });

        // Close the menu after picking a page
        navMenu.querySelectorAll('.nav-link').forEach(link => {
            link.addEventListener('click', () => {
                setOpen(false);
            });
        });
    }

    // Nav: written right where this script tag is
    document.currentScript.insertAdjacentHTML('beforebegin', navHTML());
    setupMobileMenu();

    // Footer: filled into any empty <footer> once the page has loaded
    document.addEventListener('DOMContentLoaded', () => {
        document.querySelectorAll('footer').forEach(footer => {
            if (!footer.innerHTML.trim()) footer.innerHTML = FOOTER_HTML;
        });
    });
})();
