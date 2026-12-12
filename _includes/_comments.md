```{=html}
<style>
  /* The Cusdis iframe defaults to 150px, and its resize message does not always
     arrive, which leaves the form scrolling inside a small box. min-height sets
     a comfortable floor while still letting Cusdis grow it if resize does fire,
     since an inline height from the SDK beats this rule. */
  #cusdis_thread iframe {
    width: 100%;
    min-height: 480px;
    border: 0;
  }
  #comments-section {
    margin-top: 2.5rem;
    padding-top: 1.5rem;
    border-top: 1px solid rgba(128, 128, 128, 0.3);
  }
  #comments-section > p {
    margin-bottom: 1rem;
  }
</style>
<section id="comments-section">
<h2>Comments</h2>
<p>Tried this, or spotted a mistake? Email me at <a href="mailto:ian@g0lft.org">ian@g0lft.org</a>.
I'd like to hear about it.</p>
<p id="comments-form-note" hidden>Or leave a comment here. You don't need an account, just a name. Comments are
read before they appear, so there may be a short delay before yours shows up.</p>
<div id="cusdis_thread"
     data-host="https://cusdis.com"
     data-app-id="dea1e098-1427-480b-8085-9974093665c4"></div>
</section>
<script>
(function () {
  var el = document.getElementById('cusdis_thread');
  if (!el) return;
  // The comment box comes from another company's server. If it doesn't answer,
  // the email line above is all a reader sees, with no empty space under it.
  var appId = el.getAttribute('data-app-id');
  if (!appId || appId.indexOf('REPLACE_WITH') === 0) return;

  // A stable id per page, so comments stay attached to the right page.
  var path = window.location.pathname.replace(/index\.html$/, '');
  if (path.length > 1) path = path.replace(/\/$/, '');
  el.setAttribute('data-page-id', path);
  el.setAttribute('data-page-url', window.location.origin + path);
  el.setAttribute('data-page-title', document.title);

  el.hidden = true;
  var s = document.createElement('script');
  s.src = 'https://cusdis.com/js/cusdis.es.js';
  s.defer = true;
  s.onload = function () {
    el.hidden = false;
    document.getElementById('comments-form-note').removeAttribute('hidden');
  };
  document.body.appendChild(s);
})();
</script>
```
