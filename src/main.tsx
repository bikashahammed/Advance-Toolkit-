import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { readDataSaverFlag, syncBuildIdToSw, syncDataSaverToSw } from './lib/moduleLoader';

// Register smart versioned offline caching Service Worker to prevent repeat MB downloads
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener(
    'load',
    () => {
      const dataSaver = readDataSaverFlag();
      navigator.serviceWorker
        .register('/sw.js', { scope: '/', updateViaCache: 'none' })
        .then((reg) => {
          syncDataSaverToSw(dataSaver, reg);
          // Always run one-time buildId check (~62B, zero polling) so stale cached chunks never break tools
          if (navigator.onLine) {
            void syncBuildIdToSw(reg);
            if (!dataSaver) {
              reg.update().catch(() => undefined);
            }
          }
        })
        .catch(() => {
          // Silently ignore SW registration errors in restricted iframes/private mode
        });
    },
    { once: true }
  );
}

createRoot(document.getElementById('root')!).render(<App />);
