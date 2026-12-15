// Copy to cloud-config.js only for a tested V3 development project.
// The publishable key is public; never put a service-role key in the browser.
// Without cloud-config.js, the existing standalone JSON workflow remains active.
window.FLATFORM_CLOUD = {
  mode: 'v3',
  url: 'https://YOUR-DEVELOPMENT-PROJECT.supabase.co',
  publicKey: 'YOUR-PUBLISHABLE-KEY',
  participantUrl: 'https://YOUR-DEVELOPMENT-HOST/participant-page_3.html'
};
