import { memo } from 'react'
import { ExternalLink, Truck, Map, Car, Wrench, ClipboardList, Phone, Mail, FileText, Camera, Home, Package, Users, BarChart3, Calendar, MapPin, Clock, Bell, BellRing, ShieldCheck, UserCog, ScrollText, CheckCircle2, AlertCircle, AlertTriangle, Info, Search, Filter, Plus, Pencil, Trash2, Download, ChevronDown, ChevronRight, ChevronLeft, ArrowRight, X, Loader2, Menu } from 'lucide-react'
import { atalhosEntregador } from '../config/atalhos'




const ICONS = {
  Truck, Map, Car, Wrench, ClipboardList, Phone, Mail, FileText, Camera,
  Home, Package, Users, BarChart3, Calendar, MapPin, Clock, Bell, BellRing,
  ShieldCheck, UserCog, ScrollText, CheckCircle2, AlertCircle, AlertTriangle,
  Info, Search, Filter, Plus, Pencil, Trash2, Download, ChevronDown,
  ChevronRight, ChevronLeft, ArrowRight, X, Loader2, Menu,
}


const AtalhoCard = memo(function AtalhoCard({ label, descricao, url, icon, cor }) {
  const Icon = ICONS[icon] || ExternalLink
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="card p-4 hover:shadow-md hover:-translate-y-0.5 transition-all flex items-start gap-3 group"
    >
      <div className={`w-10 h-10 rounded-lg border flex items-center justify-center flex-shrink-0 ${cor}`}>
        <Icon size={18} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <p className="font-semibold text-slate-800 text-sm truncate group-hover:text-byd-600 transition-colors">{label}</p>
          <ExternalLink size={12} className="text-slate-400 flex-shrink-0" />
        </div>
        {descricao && (
          <p className="text-xs text-slate-500 mt-0.5 truncate">{descricao}</p>
        )}
      </div>
    </a>
  )
})


export default function AtalhoRodape() {
  if (!atalhosEntregador?.length) return null
  return (
    <section className="mt-8 pt-6 border-t border-slate-200">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Atalhos rápidos</p>
          <p className="text-xs text-slate-400 mt-0.5">Links úteis para consulta no dia a dia</p>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {atalhosEntregador.map(a => (
          <AtalhoCard key={a.id} {...a} />
        ))}
      </div>
    </section>
  )
}
