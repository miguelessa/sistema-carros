import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
export default function Login() {
 const { signIn } = useAuth()
 const { toggleTheme } = useTheme()
 const [email,setEmail]=useState(''), [password,setPassword]=useState('')
 const [loading,setLoading]=useState(false), [error,setError]=useState('')
 async function submit(event) {
  event.preventDefault(); setLoading(true); setError('')
  try { const result=await signIn(email.trim().toLowerCase(),password); if(result.error) setError(result.error.message) }
  catch { setError('Não foi possível conectar. Confira a configuração do Supabase.') }
  finally { setLoading(false) }
 }
 return <main className="auth-screen min-h-screen flex items-center justify-center p-6"><div className="w-full max-w-md">
 <h1 className="text-2xl font-semibold mb-2">Gestão de Frota</h1><p className="text-slate-500 mb-6">Acesse com sua conta cadastrada no Supabase.</p>
 <form onSubmit={submit} className="card p-6 space-y-4">
 {error && <p role="alert" className="text-red-700">{error}</p>}
 <label className="block">E-mail<input className="input mt-2" type="email" required autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label>
 <label className="block">Senha<input className="input mt-2" type="password" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
 <button className="btn-primary w-full" disabled={loading}>{loading?'Entrando…':'Entrar'}</button>
 </form><button className="btn-ghost mt-4" onClick={toggleTheme}>Alternar tema</button></div></main>
}
