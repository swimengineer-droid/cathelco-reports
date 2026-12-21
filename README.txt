ICCP AND MGPS SERVICE REPORTS
=============================
An installable, offline web app that compiles ICCP and MGPS service reports on site and builds the Word report
and PDF on the phone. Reports stay on the device.

Company logo, footer and wording: Settings > Company header and footer (or load a company file).
AI services (optional): Settings > AI services.

app/            the app; GitHub Pages serves it
  brand.js         company header and footer for Word, PDF and preview
  report-core.js   units, dates, range checks, suggestions
  docx-build.js    Word report      print-view.js  PDF      app-preview.js  preview
  app-data.js      photo sections, captions and standard text
  sw.js            offline support: change VERSION for every release
