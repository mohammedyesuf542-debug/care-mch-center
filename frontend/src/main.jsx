import React from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
import '@fontsource-variable/noto-sans-ethiopic'
import './styles.css'
import { PublicSite } from './PublicSite'
import { Admin } from './Admin'

createRoot(document.getElementById('root')).render(
  /^\/admin(?:\/|$)/i.test(location.pathname) ? <Admin /> : <PublicSite />
)
