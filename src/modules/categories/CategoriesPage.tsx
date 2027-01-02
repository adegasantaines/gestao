import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, Pencil, Search, Trash2, RefreshCw, Tags } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'

type Category = { id: string; name: string }
type ProductRef = { id: string; category_id: string | null }

export default function CategoriesPage() {
  const { role } = useAuth()
  const canEdit = role === 'admin' || role === 'estoque'
  const [categories, setCategories] = useState<Category[]>([])
  const [products, setProducts] = useState<ProductRef[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [name, setName] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)

  const load = useCallback(async () => {
    if (!supabase) { setError('Supabase não configurado.'); setLoading(false); return }
    setLoading(true)
    const [c,p] = await Promise.all([
      supabase.from('categories').select('*').order('name'),
      supabase.from('products').select('id, category_id')
    ])
    if (c.error || p.error) setError(c.error?.message || p.error?.message || 'Não foi possível carregar.')
    else { setCategories((c.data ?? []) as Category[]); setProducts((p.data ?? []) as ProductRef[]); setError('') }
    setLoading(false)
  }, [])
  useEffect(()=>{void load()},[load])

  const counts = useMemo(()=>products.reduce<Record<string,number>>((acc,p)=>{if(p.category_id)acc[p.category_id]=(acc[p.category_id]??0)+1;return acc},{}),[products])
  const visible = categories.filter(c=>c.name.toLocaleLowerCase('pt-BR').includes(search.trim().toLocaleLowerCase('pt-BR')))
  function create() { setEditing(null);setName('');setShowForm(true);setError('');setNotice('') }
  function edit(c:Category) { setEditing(c.id);setName(c.name);setShowForm(true);setError('');setNotice('') }

  async function save(e:React.FormEvent) {
    e.preventDefault()
    if(!supabase || !canEdit)return
    const normalized=name.trim()
    if(!normalized){setError('Informe o nome da categoria.');return}
    if(categories.some(c=>c.name.toLocaleLowerCase('pt-BR')===normalized.toLocaleLowerCase('pt-BR')&&c.id!==editing)){setError('Já existe uma categoria com esse nome.');return}
    setSaving(true);setError('')
    const result=editing
      ? await supabase.from('categories').update({name:normalized}).eq('id',editing)
      : await supabase.from('categories').insert({name:normalized})
    setSaving(false)
    if(result.error){setError(result.error.message);return}
    setShowForm(false);setNotice(editing?'Categoria atualizada.':'Categoria criada.');await load()
  }
  async function remove(c:Category) {
    if(!supabase||!canEdit)return
    const used=counts[c.id]??0
    if(used>0){setError(`A categoria "${c.name}" está vinculada a ${used} produto(s). Altere a categoria desses produtos antes de excluir.`);return}
    if(!window.confirm(`Excluir a categoria "${c.name}"?`))return
    const {error:e}=await supabase.from('categories').delete().eq('id',c.id)
    if(e)setError(e.message);else{setNotice('Categoria excluída.');await load()}
  }

  return <>
    <div className="page-heading"><div><span className="eyebrow">CADASTRO</span><h1>Categorias</h1><p>Organize os produtos por grupos para facilitar o controle da loja.</p></div>{canEdit&&<button className="primary-button action-button" onClick={create}><Plus size={17}/> Nova categoria</button>}</div>
    {error&&<div className="form-error page-alert">{error}</div>}{notice&&<div className="success-message page-alert">{notice}</div>}
    <section className="panel">
      <div className="toolbar"><label className="search-field"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar categoria"/></label><button className="secondary-button" onClick={()=>void load()} title="Atualizar"><RefreshCw size={16}/></button></div>
      {showForm&&<form className="editor-form compact-editor" onSubmit={save}><div className="panel-heading"><div><h2>{editing?'Editar categoria':'Nova categoria'}</h2><p>Use um nome simples e fácil de identificar.</p></div><button type="button" className="text-button" onClick={()=>setShowForm(false)}>Fechar</button></div><div className="inline-form"><label>Nome da categoria<input autoFocus value={name} onChange={e=>setName(e.target.value)} maxLength={80} required placeholder="Ex.: Cervejas"/></label><button className="primary-button" disabled={saving}>{saving?'Salvando…':'Salvar'}</button></div></form>}
      {loading?<div className="table-empty">Carregando categorias…</div>:visible.length===0?<div className="table-empty"><Tags size={26}/><strong>Nenhuma categoria encontrada</strong><span>Cadastre uma nova categoria ou altere a busca.</span></div>:
      <div className="table-wrap"><table className="data-table"><thead><tr><th>Categoria</th><th>Produtos vinculados</th>{canEdit&&<th>Ações</th>}</tr></thead><tbody>{visible.map(c=><tr key={c.id}><td><strong>{c.name}</strong></td><td>{counts[c.id]??0}</td>{canEdit&&<td><div className="table-actions"><button type="button" className="table-action-button" aria-label={`Editar categoria ${c.name}`} title={`Editar categoria ${c.name}`} onClick={()=>edit(c)}><Pencil size={15}/><span>Editar</span></button><button type="button" className="table-action-button table-action-button--danger" aria-label={`Excluir categoria ${c.name}`} title={(counts[c.id]??0)>0?`Não é possível excluir: ${counts[c.id]} produto(s) vinculado(s)`:`Excluir categoria ${c.name}`} onClick={()=>void remove(c)} disabled={(counts[c.id]??0)>0}><Trash2 size={15}/><span>Excluir</span></button></div></td>}</tr>)}</tbody></table></div>}
    </section>
  </>
}
