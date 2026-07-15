import browser from 'webextension-polyfill'

// Registers the panel in the browser's DevTools. The panel page (panel.html)
// hosts the Vue app that renders mocked requests for the inspected tab.
// Paths must be leading-slash absolute: Firefox resolves these relative to the
// devtools page (src/devtools/), not the extension root, so a bare
// "src/devtools/panel.html" would 404 and render a blank panel. Chrome treats
// them as absolute either way.
browser.devtools.panels.create(
  'BreakingBadRequest',
  '/icons/icon16.png',
  '/src/devtools/panel.html'
)
