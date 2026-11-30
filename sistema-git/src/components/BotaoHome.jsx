import { memo, useEffect, useState } from 'react'
import { Home } from 'lucide-react'



const BotaoHome = memo(function BotaoHome({ onHome, visivel = true }) {
  const [bottomPx, setBottomPx] = useState(24)

  useEffect(() => {
    if (!visivel) return undefined
    const atualizar = () => {
      const doc = document.documentElement
      const total = doc.scrollHeight
      const visivelH = window.innerHeight
      const scrollY = window.scrollY || doc.scrollTop || 0

      const distanciaFim = total - (scrollY + visivelH)


      const margem = Math.max(24, Math.min(96, distanciaFim + 24))
      setBottomPx(margem)
    }
    atualizar()
    window.addEventListener('scroll', atualizar, { passive: true })
    window.addEventListener('resize', atualizar)
    return () => {
      window.removeEventListener('scroll', atualizar)
      window.removeEventListener('resize', atualizar)
    }
  }, [visivel])

  if (!visivel) return null
  return (
    <button
      onClick={onHome}
      title="Voltar ao início"
      aria-label="Voltar ao início"
      style={{ bottom: `${bottomPx}px` }}
      className="fixed right-6 z-40 w-12 h-12 rounded-full bg-byd-500 hover:bg-byd-600 text-white shadow-lg hover:shadow-xl\\\\\\\\\\\\\\\\n                 flex items-center justify-center transition-[bottom] duration-150 active:scale-95\\\\\\\\\\\\\\\\n                 focus:outline-none focus:ring-4 focus:ring-byd-300"
    >
      <Home size={20} />
    </button>
  )
})

export default BotaoHome
