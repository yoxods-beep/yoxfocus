import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import '@fontsource-variable/hanken-grotesk'
import './globals.css'

const pixel = localFont({ src: '../node_modules/geist/dist/fonts/geist-pixel/GeistPixel-Square.woff2', variable: '--pixel', display: 'block' })

export const metadata: Metadata = {
  title: 'Tu agente',
  description: 'Un agente con su propio ordenador.',
  icons: { icon: '/icono-192.png', apple: '/icono-192.png' },
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'Agente' },
}
export const viewport: Viewport = { themeColor: '#000000', width: 'device-width', initialScale: 1, viewportFit: 'cover', interactiveWidget: 'resizes-content' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="es" className={pixel.variable}><body>{children}</body></html>
}
