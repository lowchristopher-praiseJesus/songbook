// src/main.jsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { ErrorBoundary } from './components/UI/ErrorBoundary'
import { AlbumPage } from './components/Album/AlbumPage'
import { NoFrillsPage } from './components/NoFrills/NoFrillsPage'
import { UpdatePrompt } from './components/UI/UpdatePrompt'
import { ThemeProvider } from './contexts/ThemeContext'

const params = new URLSearchParams(window.location.search)
const albumCode = params.get('album')
// No frills link: a read-only, one-page view of a share. Never runs the app,
// so nothing is imported into the visitor's library.
const readCode = params.get('read')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      {readCode
        ? <ThemeProvider><NoFrillsPage shareCode={readCode} /></ThemeProvider>
        : albumCode
          ? <ThemeProvider><AlbumPage albumCode={albumCode} /></ThemeProvider>
          : <App />
      }
    </ErrorBoundary>
    <UpdatePrompt />
  </StrictMode>
)
