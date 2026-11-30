import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations()
      await Promise.all(registrations.map((reg) => reg.unregister()))
    } catch (error) {
      console.warn("Falha ao remover service workers antigos:", error)
    }

    if (import.meta.env.PROD) {
      navigator.serviceWorker.register('/sw.js').catch((error) => {
        console.warn("Falha ao registrar service worker:", error)
      })
    }
  })
}


ReactDOM.createRoot(document.getElementById('root')).render(<App />)
