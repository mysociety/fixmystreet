(function () {
    var XHTML = 'http://www.w3.org/1999/xhtml';

    function linkify(el, href) {
        var a = document.createElementNS(XHTML, 'a');
        a.setAttribute('href', href);
        while (el.firstChild) {
            a.appendChild(el.firstChild);
        }
        el.appendChild(a);
    }

    function run() {
        document.querySelectorAll('item').forEach(function(item) {
            var link = item.querySelector('link'),
                href = link.textContent.trim(),
                title = item.querySelector('title');
            linkify(title, href);
            linkify(link, href);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', run);
    } else {
        run();
    }
})();
