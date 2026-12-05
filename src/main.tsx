import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope';
import '@fontsource-variable/pixelify-sans';
import App from './App';
import './styles.css';
import './game.css';

const root = document.getElementById('root');
if (!root) throw new Error('Oakspan application root is missing.');
createRoot(root).render(<React.StrictMode><App /></React.StrictMode>);
