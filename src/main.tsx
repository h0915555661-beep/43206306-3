import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Google Maps Platform Demo Key quota defense (Tier 1)
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};
const _origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  if (
    args.some(
      (a) => typeof a === 'string' && /OverQuotaMapError|QuotaExceededError/.test(a)
    )
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
  _origConsoleError.apply(console, args);
};

createRoot(document.getElementById('root')!).render(<App />);

