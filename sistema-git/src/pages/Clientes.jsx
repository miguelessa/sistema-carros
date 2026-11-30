import { useState, useMemo, useCallback, useEffect } from 'react'
import { Plus, Search, Mail, Phone, Download, Loader2, UserCheck, ParkingCircle, FileText, Pencil } from 'lucide-react'
import Modal from '../components/Modal'
import DocumentosModal from '../components/DocumentosModal'
import { formatDate } from '../components/ui'
import { ufs, vendedores } from '../data/constants'
import { exportToCSV } from '../utils/csv'
import { sanitizeForm, sanitizeName } from '../utils/sanitize'
import { useToast } from '../context/ToastContext'
import { isSupervisorUser } from '../utils/roles'
import * as clientesService from '../services/clientes'
import { formatError } from '../services/_base'

const emptyForm = {
  nome: '',
  cpf: '',
  email: '',
  telefone: '',
  estado: '',
  tipo: 'PF',
  vendedor: '',
  placaNaLoja: false,
}

const maskCpfCnpj = (v) => {
  v = v.replace(/\D/g, '')
  if (v.length <= 11) {
    return v.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2')
  } else {
    return v.slice(0, 14).replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2')
  }
}
const maskPhone = (v) => {
  v = v.replace(/\D/g, '').slice(0, 11)
  if (v.length <= 10) {
    return v.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d)/, '$1-$2')
  } else {
    return v.replace(/(\d{2})(\d)/, "($1) $2").replace(/(\d{5})(\d)/, '$1-$2')
  }
}

export default function Clientes({ somenteLeitura = false, user } = {}) {
  const toast = useToast()
  const verCpf = isSupervisorUser(user)
  const [clientes, setClientes] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [detailOpen, setDetailOpen] = useState(null)
  const [documentoCliente, setDocumentoCliente] = useState(null)

  const carregar = useCallback(async () => {
    setLoading(true)
    const { data, error } = await clientesService.listar({
      pageSize: 500,
      incluirDocumento: verCpf,
    })
    if (error) {
      toast.error(formatError(error, "Falha ao carregar clientes."))
      console.error("[clientes] listar:", error)
    } else {
      setClientes((data || []).map((r) => {
        if (!verCpf) {
          const { cpf, cpfCnpj, ...rest } = r
          return rest
        }
        return { ...r, cpf: r.cpfCnpj || r.cpf || null }
      }))
    }
    setLoading(false)
  }, [toast, verCpf])

  useEffect(() => {
    carregar()
  }, [carregar])

  const filtered = useMemo(() => {
    const term = search.toLowerCase().trim()
    return clientes
      .filter(c => !term || [c.nome, verCpf ? c.cpf : null, c.email, c.vendedor].some(x => x?.toLowerCase().includes(term)))
      .slice()
      .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'))
  }, [clientes, search, verCpf])

  const openCreate = useCallback(() => { setEditing(null); setForm(emptyForm); setModalOpen(true) }, [])
  const openEdit = useCallback((c) => {
    setEditing(c.id)
    setForm({
      nome: c.nome || '',
      cpf: c.cpf || '',
      email: c.email || '',
      telefone: c.telefone || '',
      estado: c.estado || '',
      tipo: c.tipo || 'PF',
      vendedor: c.vendedor || '',
      placaNaLoja: !!c.placaNaLoja,
    })
    setModalOpen(true)
  }, [])

  const remove = useCallback(async (id) => {
    setConfirmDelete(null)
    const { error } = await clientesService.excluir(id)
    if (error) {
      toast.error(formatError(error, "Falha ao excluir cliente."))
      return
    }
    setClientes(prev => prev.filter(c => c.id !== id))
    toast.success("Cliente excluído.")
  }, [toast])

  const alterarVendedor = useCallback(async (c, novoVendedor) => {
    if (!c?.id) return
    const valor = novoVendedor || null
    if ((c.vendedor || null) === valor) return
    const { data, error } = await clientesService.atualizar(c.id, { vendedor: valor })
    if (error) {
      toast.error(formatError(error, "Falha ao alterar vendedor."))
      console.error("[clientes] alterarVendedor:", error)
      return
    }
    const normalized = data ? { ...data, cpf: data.cpfCnpj || data.cpf } : { ...c, vendedor: valor }
    setClientes(prev => prev.map(x => x.id === c.id ? normalized : x))
    toast.success(valor ? `Vendedor alterado para ${valor}.` : "Vendedor removido.")
  }, [toast])

  const save = useCallback(async (e) => {
    e.preventDefault()
    const safe = sanitizeForm(form, 200)
    safe.nome = sanitizeName(form.nome, 120)
    safe.placaNaLoja = !!form.placaNaLoja
    if (!verCpf) {
      delete safe.cpf
      delete safe.cpfCnpj
    }
    delete safe.status
    delete safe.tipoVenda
    if (!editing) {
      safe.status = 'Ativo'
      safe.tipoVenda = 'Direta'
    }

    if (editing) {
      const { data, error } = await clientesService.atualizar(editing, safe)
      if (error) {
        toast.error(formatError(error, "Falha ao atualizar cliente."))
        console.error("[clientes] atualizar:", error)
        return
      }
      if (data) {
        const normalized = { ...data, cpf: data.cpfCnpj || data.cpf }
        setClientes(prev => prev.map(c => c.id === editing ? normalized : c))
      }
      toast.success("Cliente atualizado.")
    } else {
      const { data, error } = await clientesService.criar({
        ...safe,
        criadoEm: new Date().toISOString().slice(0, 10),
      })
      if (error) {
        toast.error(formatError(error, "Falha ao criar cliente."))
        console.error("[clientes] criar:", error)
        return
      }
      if (data) {
        const normalized = { ...data, cpf: data.cpfCnpj || data.cpf }
        setClientes(prev => [...prev, normalized])
      }
      toast.success("Cliente criado.")
    }
    setModalOpen(false)
  }, [editing, form, toast, verCpf])

  const handleExport = useCallback(() => {
    const columns = [
      { key: 'nome', label: 'Nome' },
      { key: 'tipo', label: 'Tipo' },
      ...(verCpf ? [{ key: 'cpf', label: 'CPF/CNPJ' }] : []),
      { key: 'email', label: 'E-mail' },
      { key: 'telefone', label: 'Telefone' },
      { key: 'estado', label: 'UF' },
      { key: 'vendedor', label: 'Vendedor' },
      { key: 'placaNaLoja', label: "Placa na Loja" },
      { key: 'criadoEm', label: "Cliente Desde" },
    ]
    const dados = filtered.map(c => ({ ...c, placaNaLoja: c.placaNaLoja ? 'Sim' : "Não" }))
    exportToCSV('clientes_byd', columns, dados)
  }, [filtered, verCpf])

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <Loader2 className="w-10 h-10 animate-spin text-byd-500" />
          <p className="text-sm">Carregando clientes</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5 tab-enter">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">
            {somenteLeitura ? 'Clientes' : "Cadastro de Clientes"}
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {somenteLeitura
              ? `${filtered.length} cliente(s)  somente leitura`
              : `${filtered.length} cliente(s) encontrado(s)`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!somenteLeitura && (
            <>
              <button onClick={handleExport} className="btn-secondary" title="Exportar lista filtrada como CSV">
                <Download size={16} /> <span className="hidden sm:inline">Exportar CSV</span>
              </button>
              <button onClick={openCreate} className="btn-primary">
                <Plus size={18} /> Novo Cliente
              </button>
            </>
          )}
        </div>
      </div>

      <div className="card p-3 sm:p-4">
        <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">
          <Search size={16} className="text-slate-400 flex-shrink-0" />
          <input
            type="text"
            placeholder={verCpf ? "Buscar por nome, CPF, e-mail ou vendedor..." : "Buscar por nome, e-mail ou vendedor..."}
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="bg-transparent border-0 outline-none text-sm w-full"
          />
        </div>
      </div>

      {}
      <div className="hidden md:block card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className="table-header">Cliente</th>
                {verCpf && <th className="table-header">CPF/CNPJ</th>}
                <th className="table-header">Contato</th>
                <th className="table-header">Vendedor</th>
                <th className="table-header">Placa</th>
                {!somenteLeitura && <th className="table-header text-right">Editar</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map(c => (
                <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="table-cell">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-byd-400 to-byd-600 flex items-center justify-center text-white font-medium text-sm flex-shrink-0">
                        {c.nome.split(" ").slice(0, 2).map(n => n[0]).join('').toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-slate-800 truncate">{c.nome}</p>
                        <p className="text-xs text-slate-500">Cliente desde {formatDate(c.criadoEm)}</p>
                      </div>
                    </div>
                  </td>
                  {verCpf && <td className="table-cell text-slate-600">{c.cpf || ''}</td>}
                  <td className="table-cell">
                    <p className="text-slate-700 truncate">{c.email}</p>
                    <p className="text-xs text-slate-500">{c.telefone}</p>
                  </td>
                  <td className="table-cell text-slate-600">{c.vendedor || ''}</td>
                  <td className="table-cell">
                    {c.placaNaLoja ? (
                      <span className="badge bg-amber-100 text-amber-700 border border-amber-200">Na loja</span>
                    ) : (
                      <span className="text-xs text-slate-500">Com cliente</span>
                    )}
                  </td>
                  {!somenteLeitura && (
                    <td className="table-cell text-right">
                      <button
                        onClick={() => openEdit(c)}
                        className="btn-secondary !py-1.5 !px-2.5 text-xs"
                        title={`Editar ${c.nome}`}
                        aria-label={`Editar ${c.nome}`}
                      >
                        <Pencil size={14} /> Editar
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={somenteLeitura ? (verCpf ? 5 : 4) : (verCpf ? 6 : 5)} className="text-center py-12 text-slate-400">Nenhum cliente encontrado.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {}
      <div className="md:hidden space-y-3">
        {filtered.map(c => (
          <div key={c.id} className="card p-4 hover:shadow-md transition-shadow">
            <div className="flex items-start gap-3 mb-3">
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-byd-400 to-byd-600 flex items-center justify-center text-white font-semibold text-sm flex-shrink-0">
                {c.nome.split(" ").slice(0, 2).map(n => n[0]).join('').toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-800 truncate">{c.nome}</p>
                {verCpf && <p className="text-xs text-slate-500">{c.cpf || ''}</p>}
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span className="badge bg-slate-100 text-slate-700">{c.tipo}</span>
                </div>
              </div>
            </div>
            <div className="space-y-1.5 text-xs text-slate-600 pt-3 border-t border-slate-100">
              <p className="flex items-center gap-2"><Mail size={13} className="text-slate-400" /> {c.email}</p>
              <p className="flex items-center gap-2"><Phone size={13} className="text-slate-400" /> {c.telefone}</p>
              {c.vendedor && <p className="flex items-center gap-2"><UserCheck size={13} className="text-slate-400" /> {c.vendedor}</p>}
              <p className="flex items-center gap-2">
                <ParkingCircle size={13} className="text-slate-400" />
                Placa {c.placaNaLoja ? "na loja" : "com cliente"}
              </p>
            </div>
            {!somenteLeitura && (
              <div className="flex gap-2 mt-3">
                <button
                  onClick={() => openEdit(c)}
                  className="btn-secondary !py-1.5 text-xs flex-1"
                  aria-label={`Editar ${c.nome}`}
                >
                  <Pencil size={14} /> Editar
                </button>
              </div>
            )}
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="card p-8 text-center text-slate-400">Nenhum cliente encontrado.</div>
        )}
      </div>

      {}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? "Editar Cliente" : "Novo Cliente"} size="lg">
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Nome / Razão Social *</label>
              <input required value={form.nome} onChange={e => setForm({ ...form, nome: e.target.value })} className="input" placeholder="Nome completo" />
            </div>
            {verCpf && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">CPF / CNPJ *</label>
              <input
                required
                value={form.cpf}
                onChange={e => setForm({ ...form, cpf: maskCpfCnpj(e.target.value) })}
                className="input"
                placeholder="000.000.000-00"
                maxLength={18}
              />
            </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Tipo *</label>
              <select value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })} className="input">
                <option value="PF">Pessoa Física</option>
                <option value="PJ">Pessoa Jurídica</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">E-mail *</label>
              <input type="email" required value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="input" placeholder="email@exemplo.com" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Telefone *</label>
              <input required value={form.telefone} onChange={e => setForm({ ...form, telefone: maskPhone(e.target.value) })} className="input" placeholder="(00) 00000-0000" maxLength={15} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">UF *</label>
              <select required value={form.estado} onChange={e => setForm({ ...form, estado: e.target.value })} className="input">
                <option value="">Selecione</option>
                {ufs.map(u => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Vendedor</label>
              <select value={form.vendedor} onChange={e => setForm({ ...form, vendedor: e.target.value })} className="input">
                <option value="">Selecione</option>
                {vendedores.map(v => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2 pt-6">
              <input
                id="placaNaLoja"
                type="checkbox"
                checked={form.placaNaLoja}
                onChange={e => setForm({ ...form, placaNaLoja: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-byd-500 focus:ring-byd-300"
              />
              <label htmlFor="placaNaLoja" className="text-sm text-slate-700 select-none cursor-pointer">
                Placa está na loja
              </label>
            </div>
          </div>
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-200">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary">{editing ? "Salvar Alterações" : "Criar Cliente"}</button>
          </div>
        </form>
      </Modal>

      {}
      <Modal open={!!detailOpen} onClose={() => setDetailOpen(null)} title="Detalhes do Cliente" size="md">
        {detailOpen && (
          <div className="space-y-4">
            <div className="flex items-center gap-4 pb-4 border-b border-slate-200">
              <div className="w-16 h-16 rounded-full bg-gradient-to-br from-byd-400 to-byd-600 flex items-center justify-center text-white font-bold text-xl flex-shrink-0">
                {detailOpen.nome.split(" ").slice(0, 2).map(n => n[0]).join('').toUpperCase()}
              </div>
              <div>
                <p className="text-lg font-semibold text-slate-800">{detailOpen.nome}</p>
                <div className="flex items-center gap-2 mt-1 flex-wrap">
                  <span className="badge bg-slate-100 text-slate-700">{detailOpen.tipo}</span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              {verCpf && (
              <div>
                <p className="text-xs text-slate-500 mb-1">CPF / CNPJ</p>
                <p className="text-slate-800 font-medium">{detailOpen.cpf || ''}</p>
              </div>
              )}
              <div>
                <p className="text-xs text-slate-500 mb-1">Cliente desde</p>
                <p className="text-slate-800 font-medium">{formatDate(detailOpen.criadoEm)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">E-mail</p>
                <p className="text-slate-800 font-medium break-all">{detailOpen.email}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">Telefone</p>
                <p className="text-slate-800 font-medium">{detailOpen.telefone}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">UF</p>
                <p className="text-slate-800 font-medium">{detailOpen.estado || ''}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">Vendedor</p>
                <p className="text-slate-800 font-medium flex items-center gap-1.5"><UserCheck size={14} className="text-slate-400" /> {detailOpen.vendedor || ''}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-1">Placa</p>
                <p className="text-slate-800 font-medium flex items-center gap-1.5">
                  <ParkingCircle size={14} className="text-slate-400" />
                  {detailOpen.placaNaLoja ? "Na loja" : "Com cliente"}
                </p>
              </div>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t border-slate-200">
              <button onClick={() => setDetailOpen(null)} className="btn-secondary">Fechar</button>
              <button
                onClick={() => {
                  setDocumentoCliente({ cliente: detailOpen, veiculo: null })
                  setDetailOpen(null)
                }}
                className="btn-primary"
              >
                <FileText size={14} /> Documentos
              </button>
            </div>
          </div>
        )}
      </Modal>

      <DocumentosModal
        open={!!documentoCliente}
        onClose={() => setDocumentoCliente(null)}
        cliente={verCpf ? documentoCliente?.cliente : documentoCliente?.cliente ? { ...documentoCliente.cliente, cpf: undefined, cpfCnpj: undefined } : null}
        veiculo={documentoCliente?.veiculo}
        documentos={[]}
      />

      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Excluir Cliente" size="sm">
        <p className="text-sm text-slate-600 mb-4">
          Tem certeza que deseja excluir <strong className="text-slate-800">{confirmDelete?.nome}</strong>?
        </p>
        <div className="flex justify-end gap-2">
          <button onClick={() => setConfirmDelete(null)} className="btn-secondary">Cancelar</button>
          <button onClick={() => remove(confirmDelete.id)} className="btn-danger">Excluir</button>
        </div>
      </Modal>
    </div>
  )
}
