import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { SelfHealingBoundary } from './components/SelfHealingBoundary.tsx';
import './index.css';

if (import.meta.env.PROD) {
  registerSW({
    immediate: true,
    onNeedRefresh() {
      // Apply next service worker quietly on next app launch instead of forcing a reload screen
    },
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        window.setTimeout(() => {
          registration.update().catch(() => {});
        }, 15000);
      }
    },
  });
} else if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then(async (regs) => {
      for (const reg of regs) {
        if (reg.active?.scriptURL.includes('dev-sw') || reg.installing?.scriptURL.includes('dev-sw')) {
          await reg.unregister();
        }
      }
      await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    })
    .catch(() => {});
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SelfHealingBoundary>
      <App />
    </SelfHealingBoundary>
  </StrictMode>
);
