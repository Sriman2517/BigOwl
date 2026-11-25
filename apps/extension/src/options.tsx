import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Settings root is missing');
createRoot(root).render(<React.StrictMode><App settingsOnly /></React.StrictMode>);
