import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { PreviewBanner } from './components/PreviewBanner'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PreviewBanner />
    <App />
  </StrictMode>,
)
