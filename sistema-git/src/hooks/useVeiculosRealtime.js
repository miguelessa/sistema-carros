import { useEffect } from 'react'
import { requireSupabase, supabaseConfigured } from '../lib/supabase.js'
import { toCamel } from '../services/_base.js'


export function useVeiculosRealtime(onChange, { enabled = true } = {}) {
  useEffect(() => {
    if (!enabled || !supabaseConfigured || typeof onChange !== 'function') return

    let supabase
    try {
      supabase = requireSupabase()
    } catch {
      return
    }

    const channel = supabase
      .channel('veiculos-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'veiculos' },
        (payload) => {
          const type = payload.eventType                            
          const row = payload.new ? toCamel(payload.new) : null
          const old = payload.old ? toCamel(payload.old) : null
          onChange({ type, row, old })
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [onChange, enabled])
}
