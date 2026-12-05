import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { signalReviewReady } from './reviewBridgeClient';
import './styles.css';

function EmbeddedApp() {
  const [pageDark, setPageDark] = useState(false);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== new URL(import.meta.url).origin) return;
      if (event.data?.type === 'bigowl:theme' && typeof event.data.dark === 'boolean') setPageDark(event.data.dark);
    };
    window.addEventListener('message', receive);
    signalReviewReady();
    return () => window.removeEventListener('message', receive);
  }, []);
  return <App embedded pageDark={pageDark} />;
}

const root = document.getElementById('root');
if (!root) throw new Error('Embedded root is missing');
createRoot(root).render(<React.StrictMode><EmbeddedApp /></React.StrictMode>);
