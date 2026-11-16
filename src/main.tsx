import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { SelfHealingBoundary } from './components/SelfHealingBoundary.tsx';
import './index.css';

registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (registration) {
      registration.update().catch(() => {});
    }
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SelfHealingBoundary>
      <App />
    </SelfHealingBoundary>
  </StrictMode>
);
