import './analytics.js';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

const legalPages = new Set(['privacy.html', 'terms.html', 'cookies.html', 'grievance.html']);
const currentPage = window.location.pathname.split('/').pop().toLowerCase();
const isLegalPage = legalPages.has(currentPage);

await import('./fonts.css');

const [{ default: Page }] = await Promise.all([
  isLegalPage ? import('./legal/LegalPage.jsx') : import('./App.jsx'),
  isLegalPage ? import('./legal/legal.css') : import('./styles.css')
]);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Page />
  </StrictMode>
);
