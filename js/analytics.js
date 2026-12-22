/* Usage events. */
'use strict';

// Cookieless Plausible events. No seeds, layouts or device details are sent.
function track(name, props) {
  try { if (window.plausible) window.plausible(name, props ? { props } : undefined); } catch (e) { /* ignore */ }
}
