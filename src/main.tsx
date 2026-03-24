import React from 'react';
import { createRoot } from 'react-dom/client';
import { UXCGAdvisor } from './components/UXCGAdvisor';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <UXCGAdvisor />
  </React.StrictMode>
);
