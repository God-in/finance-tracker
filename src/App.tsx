import { useEffect, useMemo, useState } from 'react'
import { IndianRupee, Euro, Plus, Trash2, PencilLine, PieChart, Settings, Wallet, ReceiptText, Landmark } from 'lucide-react'

type Currency = 'EUR' | 'INR'
type EntryType = 'income' | 'expense' | 'emi'

type Category = {
  id: string
  name: string
}

type Entry = {
  id: string
  type: EntryType
  title: string
  amount: number
  currency: Currency
  categoryId?: string
}

const initialCategories: Category[] = [
  { id: 'food', name: 'Food' },
  { id: 'rent', name: 'Rent' },
  { id: 'transport', name: 'Transport' },
]

const uid = () => Math.random().toString(36).slice(2, 10)

function format(amount: number, currency: Currency) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount)
}

function App() {
  const [tab, setTab] = useState<'dashboard' | 'settings'>('dashboard')
  const [exchangeRate, setExchangeRate] = useState<number>(90)
  const [rateStatus, setRateStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [lastUpdated, setLastUpdated] = useState<string | null>(null)
  const [leftoverDisplayCurrency, setLeftoverDisplayCurrency] = useState<Currency>('INR')
  const [categoryChartCurrency, setCategoryChartCurrency] = useState<Currency>('INR')

  const [categories, setCategories] = useState<Category[]>(() => {
    const saved = localStorage.getItem('categories')
    return saved ? JSON.parse(saved) : initialCategories
  })
  const [newCategory, setNewCategory] = useState('')
  const [editCategoryId, setEditCategoryId] = useState<string | null>(null)
  const [editCategoryName, setEditCategoryName] = useState('')

  const [entries, setEntries] = useState<Entry[]>(() => {
    const saved = localStorage.getItem('entries')
    return saved ? JSON.parse(saved) : []
  })

  const [incomeInput, setIncomeInput] = useState({ title: '', amount: '', currency: 'EUR' as Currency })
  const [expenseInput, setExpenseInput] = useState({ title: '', amount: '', currency: 'EUR' as Currency, categoryId: initialCategories[0].id })
  const [emiInput, setEmiInput] = useState({ title: '', amount: '', currency: 'INR' as Currency })

  const fetchLiveRate = async () => {
    try {
      setRateStatus('loading')
      // Using exchangerate-api.com free tier - CORS enabled
      const response = await fetch('https://api.exchangerate-api.com/v4/latest/EUR')
      if (!response.ok) throw new Error('Failed to fetch live exchange rate')
      const data = await response.json()
      const liveRate = Number(data?.rates?.INR)
      if (!Number.isFinite(liveRate) || liveRate <= 0) throw new Error('Invalid exchange rate received')

      setExchangeRate(Number(liveRate.toFixed(4)))
      setLastUpdated(new Date().toLocaleString())
      setRateStatus('success')
    } catch {
      setRateStatus('error')
    }
  }

  useEffect(() => {
    void fetchLiveRate()
  }, [])

  useEffect(() => {
    localStorage.setItem('categories', JSON.stringify(categories))
  }, [categories])

  useEffect(() => {
    localStorage.setItem('entries', JSON.stringify(entries))
  }, [entries])

  const addEntry = (payload: Omit<Entry, 'id'>) => {
    if (!payload.title.trim() || !Number.isFinite(payload.amount) || payload.amount <= 0) return
    setEntries((prev) => [...prev, { ...payload, id: uid() }])
  }

  const deleteEntry = (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id))
  }

  const deleteAllEntries = () => {
    if (window.confirm('Are you sure you want to delete ALL entries? This cannot be undone.')) {
      setEntries([])
    }
  }

  const totals = useMemo(() => {
    const incomeEur = entries
      .filter((e) => e.type === 'income')
      .reduce((sum, e) => sum + (e.currency === 'EUR' ? e.amount : e.amount / exchangeRate), 0)

    const expensesInr = entries
      .filter((e) => e.type === 'expense')
      .reduce((sum, e) => sum + (e.currency === 'INR' ? e.amount : e.amount * exchangeRate), 0)

    const emisInr = entries
      .filter((e) => e.type === 'emi')
      .reduce((sum, e) => sum + (e.currency === 'INR' ? e.amount : e.amount * exchangeRate), 0)

    const leftoverInr = incomeEur * exchangeRate - expensesInr - emisInr
    const leftoverEur = exchangeRate > 0 ? leftoverInr / exchangeRate : 0

    return { incomeEur, expensesInr, emisInr, leftoverInr, leftoverEur }
  }, [entries, exchangeRate])

  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>()
    entries
      .filter((e) => e.type === 'expense' || e.type === 'emi')
      .forEach((e) => {
        const key = e.type === 'emi' ? 'emi' : (e.categoryId || 'uncategorized')
        const inr = e.currency === 'INR' ? e.amount : e.amount * exchangeRate
        map.set(key, (map.get(key) || 0) + inr)
      })

    const rows = Array.from(map.entries()).map(([categoryId, amount]) => ({
      categoryId,
      name: categoryId === 'emi' ? 'EMI' : (categories.find((c) => c.id === categoryId)?.name || 'Uncategorized'),
      amount,
    }))

    const total = rows.reduce((s, r) => s + r.amount, 0)

    return { rows, total }
  }, [entries, categories, exchangeRate])

  const pie = useMemo(() => {
    const radius = 70
    const circumference = 2 * Math.PI * radius
    const colors = ['#2563eb', '#8b5cf6', '#14b8a6', '#f59e0b', '#ef4444', '#06b6d4', '#84cc16']

    let offset = 0
    return expenseByCategory.rows.map((row, index) => {
      const fraction = expenseByCategory.total > 0 ? row.amount / expenseByCategory.total : 0
      const dash = fraction * circumference
      const segment = {
        id: row.categoryId,
        color: colors[index % colors.length],
        dash,
        offset,
        name: row.name,
        amount: row.amount,
      }
      offset -= dash
      return segment
    })
  }, [expenseByCategory])

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-7xl px-4 py-8 md:px-8">
        <header className="mb-8 flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 backdrop-blur md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.2em] text-blue-400">💸 Monthly Overview</p>
            <h1 className="text-2xl font-semibold md:text-3xl">Stay consistent, not perfect 💛</h1>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setTab('dashboard')}
              className={`rounded-xl px-4 py-2 text-sm font-medium transition ${tab === 'dashboard' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
            >
              Dashboard
            </button>
            <button
              onClick={() => setTab('settings')}
              className={`rounded-xl px-4 py-2 text-sm font-medium transition ${tab === 'settings' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
            >
              Settings
            </button>
          </div>
        </header>

        {tab === 'settings' ? (
          <section className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
              <div className="mb-4 flex items-center gap-2 text-blue-300">
                <Settings size={18} />
                <h2 className="text-lg font-semibold">Exchange Rate Settings</h2>
              </div>
              <label className="mb-2 block text-sm text-slate-300">Live EUR → INR Rate</label>
              <input
                type="number"
                step="0.01"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 outline-none ring-blue-500 focus:ring"
              />
              <div className="mt-3 flex items-center gap-2">
                <button
                  onClick={() => void fetchLiveRate()}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-slate-700"
                  disabled={rateStatus === 'loading'}
                >
                  {rateStatus === 'loading' ? 'Refreshing...' : 'Refresh live rate'}
                </button>
                <span className={`text-xs ${rateStatus === 'error' ? 'text-red-400' : 'text-slate-400'}`}>
                  {rateStatus === 'success'
                    ? 'Live rate active'
                    : rateStatus === 'error'
                      ? 'Live fetch failed, using manual/current value'
                      : 'Using current value'}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-500">Last updated: {lastUpdated ?? 'Not fetched yet'}</p>
              <p className="mt-3 text-sm text-slate-400">Used for automatic conversions across income, expenses, and EMI totals.</p>
              
              <div className="mt-6 border-t border-slate-700 pt-6">
                <h3 className="mb-3 text-sm font-semibold text-red-400">Danger Zone</h3>
                <button
                  onClick={deleteAllEntries}
                  className="w-full rounded-lg bg-red-600 px-3 py-2 text-sm font-medium hover:bg-red-500"
                >
                  Delete All Entries (Reset)
                </button>
                <p className="mt-2 text-xs text-slate-500">Clear all income, expenses, and EMI data. Use this at the end of the month. This action cannot be undone.</p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
              <h2 className="mb-4 text-lg font-semibold">Custom Categories</h2>
              <div className="mb-4 flex gap-2">
                <input
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="Add category"
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 outline-none ring-blue-500 focus:ring"
                />
                <button
                  onClick={() => {
                    const name = newCategory.trim()
                    if (!name) return
                    setCategories((prev) => [...prev, { id: uid(), name }])
                    setNewCategory('')
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-2 text-sm font-medium hover:bg-blue-500"
                >
                  <Plus size={16} /> Add
                </button>
              </div>

              <div className="space-y-2">
                {categories.map((cat) => (
                  <div key={cat.id} className="flex items-center justify-between rounded-xl border border-slate-700 bg-slate-800 px-3 py-2">
                    {editCategoryId === cat.id ? (
                      <input
                        value={editCategoryName}
                        onChange={(e) => setEditCategoryName(e.target.value)}
                        className="mr-2 flex-1 rounded-lg border border-slate-600 bg-slate-900 px-2 py-1"
                      />
                    ) : (
                      <span>{cat.name}</span>
                    )}
                    <div className="flex gap-2">
                      {editCategoryId === cat.id ? (
                        <button
                          onClick={() => {
                            const name = editCategoryName.trim()
                            if (!name) return
                            setCategories((prev) => prev.map((c) => (c.id === cat.id ? { ...c, name } : c)))
                            setEditCategoryId(null)
                            setEditCategoryName('')
                          }}
                          className="rounded-lg bg-emerald-600 px-2 py-1 text-xs"
                        >
                          Save
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            setEditCategoryId(cat.id)
                            setEditCategoryName(cat.name)
                          }}
                          className="rounded-lg bg-slate-600 p-1"
                        >
                          <PencilLine size={14} />
                        </button>
                      )}
                      <button
                        onClick={() => setCategories((prev) => prev.filter((c) => c.id !== cat.id))}
                        className="rounded-lg bg-red-600 p-1"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : (
          <div className="space-y-6">
            <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <MetricCard title="Total Income" value={format(totals.incomeEur, 'EUR')} subtitle="Normalized to Euros" icon={<Wallet size={18} />} />
              <MetricCard title="Total Expenses" value={format(totals.expensesInr, 'INR')} subtitle="Converted to Rupees" icon={<ReceiptText size={18} />} />
              <MetricCard title="Total EMIs" value={format(totals.emisInr, 'INR')} subtitle="Primary EMI currency" icon={<Landmark size={18} />} />
              <article className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
                <div className="mb-3 flex items-center justify-between text-slate-300">
                  <p className="text-sm">Leftover</p>
                  <div className="flex items-center gap-2">
                    <select
                      value={leftoverDisplayCurrency}
                      onChange={(e) => setLeftoverDisplayCurrency(e.target.value as Currency)}
                      className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs"
                    >
                      <option value="INR">INR</option>
                      <option value="EUR">EUR</option>
                    </select>
                    <span>{leftoverDisplayCurrency === 'INR' ? <IndianRupee size={18} /> : <Euro size={18} />}</span>
                  </div>
                </div>
                <p className="text-2xl font-semibold">
                  {leftoverDisplayCurrency === 'INR' ? format(totals.leftoverInr, 'INR') : format(totals.leftoverEur, 'EUR')}
                </p>
                <p className="mt-1 text-xs text-slate-400">After deductions</p>
              </article>
            </section>

            <section className="grid gap-6 xl:grid-cols-3">
              <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
                <h3 className="text-lg font-semibold">Add Income</h3>
                <FormInput label="Title" value={incomeInput.title} onChange={(v) => setIncomeInput((s) => ({ ...s, title: v }))} />
                <FormInput label="Amount" type="number" value={incomeInput.amount} onChange={(v) => setIncomeInput((s) => ({ ...s, amount: v }))} />
                <select
                  value={incomeInput.currency}
                  onChange={(e) => setIncomeInput((s) => ({ ...s, currency: e.target.value as Currency }))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2"
                >
                  <option value="EUR">Euro (EUR)</option>
                  <option value="INR">Rupee (INR)</option>
                </select>
                <button
                  onClick={() => {
                    addEntry({ type: 'income', title: incomeInput.title, amount: Number(incomeInput.amount), currency: incomeInput.currency })
                    setIncomeInput({ title: '', amount: '', currency: 'EUR' })
                  }}
                  className="w-full rounded-xl bg-blue-600 py-2 font-medium hover:bg-blue-500"
                >
                  Add Income
                </button>
              </div>

              <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
                <h3 className="text-lg font-semibold">Add Expense</h3>
                <FormInput label="Title" value={expenseInput.title} onChange={(v) => setExpenseInput((s) => ({ ...s, title: v }))} />
                <FormInput label="Amount" type="number" value={expenseInput.amount} onChange={(v) => setExpenseInput((s) => ({ ...s, amount: v }))} />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={expenseInput.currency}
                    onChange={(e) => setExpenseInput((s) => ({ ...s, currency: e.target.value as Currency }))}
                    className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2"
                  >
                    <option value="EUR">EUR</option>
                    <option value="INR">INR</option>
                  </select>
                  <select
                    value={expenseInput.categoryId}
                    onChange={(e) => setExpenseInput((s) => ({ ...s, categoryId: e.target.value }))}
                    className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <button
                  onClick={() => {
                    addEntry({ type: 'expense', title: expenseInput.title, amount: Number(expenseInput.amount), currency: expenseInput.currency, categoryId: expenseInput.categoryId })
                    setExpenseInput((s) => ({ ...s, title: '', amount: '' }))
                  }}
                  className="w-full rounded-xl bg-blue-600 py-2 font-medium hover:bg-blue-500"
                >
                  Add Expense
                </button>
              </div>

              <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-5">
                <h3 className="text-lg font-semibold">Add EMI</h3>
                <FormInput label="Title" value={emiInput.title} onChange={(v) => setEmiInput((s) => ({ ...s, title: v }))} />
                <FormInput label="Amount" type="number" value={emiInput.amount} onChange={(v) => setEmiInput((s) => ({ ...s, amount: v }))} />
                <select
                  value={emiInput.currency}
                  onChange={(e) => setEmiInput((s) => ({ ...s, currency: e.target.value as Currency }))}
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2"
                >
                  <option value="INR">INR (default)</option>
                  <option value="EUR">EUR</option>
                </select>
                <p className="text-sm text-slate-400">
                  Optional EUR reference:{' '}
                  <span className="font-medium text-slate-200">
                    {emiInput.amount && Number(emiInput.amount) > 0
                      ? emiInput.currency === 'INR'
                        ? format(Number(emiInput.amount) / exchangeRate, 'EUR')
                        : format(Number(emiInput.amount), 'EUR')
                      : format(0, 'EUR')}
                  </span>
                </p>
                <button
                  onClick={() => {
                    addEntry({ type: 'emi', title: emiInput.title, amount: Number(emiInput.amount), currency: emiInput.currency })
                    setEmiInput({ title: '', amount: '', currency: 'INR' })
                  }}
                  className="w-full rounded-xl bg-blue-600 py-2 font-medium hover:bg-blue-500"
                >
                  Add EMI
                </button>
              </div>
            </section>

            <section className="grid gap-6 xl:grid-cols-3">
              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 xl:col-span-2">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-blue-300">
                    <PieChart size={18} />
                    <h3 className="text-lg font-semibold">Expenses + EMI by Category</h3>
                  </div>
                  <select
                    value={categoryChartCurrency}
                    onChange={(e) => setCategoryChartCurrency(e.target.value as Currency)}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-sm"
                  >
                    <option value="INR">INR</option>
                    <option value="EUR">EUR</option>
                  </select>
                </div>
                <div className="flex flex-col items-center gap-6 md:flex-row md:items-start">
                  <svg width="190" height="190" viewBox="0 0 190 190" className="shrink-0">
                    <circle cx="95" cy="95" r="70" fill="transparent" stroke="#1e293b" strokeWidth="22" />
                    {pie.map((p) => (
                      <circle
                        key={p.id}
                        cx="95"
                        cy="95"
                        r="70"
                        fill="transparent"
                        stroke={p.color}
                        strokeWidth="22"
                        strokeDasharray={`${p.dash} ${9999}`}
                        strokeDashoffset={p.offset}
                        transform="rotate(-90 95 95)"
                        strokeLinecap="butt"
                      />
                    ))}
                  </svg>
                  <div className="w-full space-y-2">
                    {expenseByCategory.rows.length === 0 ? (
                      <p className="text-slate-400">No expenses added yet.</p>
                    ) : (
                      pie.map((p) => {
                        const displayAmount = categoryChartCurrency === 'EUR' ? p.amount / exchangeRate : p.amount
                        return (
                          <div key={p.id} className="flex items-center justify-between rounded-lg bg-slate-800 px-3 py-2">
                            <div className="flex items-center gap-2">
                              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: p.color }} />
                              <span>{p.name}</span>
                            </div>
                            <span className="text-slate-300">{format(displayAmount, categoryChartCurrency)}</span>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
                <h3 className="mb-3 text-lg font-semibold">Recent Entries</h3>
                <div className="max-h-[280px] space-y-2 overflow-auto pr-1">
                  {entries.length === 0 ? (
                    <p className="text-slate-400">No entries yet.</p>
                  ) : (
                    [...entries].reverse().map((e) => (
                      <div key={e.id} className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm">
                        <div className="flex items-center justify-between">
                          <p className="font-medium">{e.title}</p>
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-slate-700 px-2 py-0.5 text-xs uppercase">{e.type}</span>
                            <button
                              onClick={() => deleteEntry(e.id)}
                              className="rounded bg-red-600 p-1 hover:bg-red-500 transition"
                              title="Delete entry"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        <p className="mt-1 text-slate-300">{format(e.amount, e.currency)}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  )
}

type FormInputProps = {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
}

function FormInput({ label, value, onChange, type = 'text' }: FormInputProps) {
  return (
    <div>
      <label className="mb-1 block text-sm text-slate-300">{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 outline-none ring-blue-500 focus:ring"
      />
    </div>
  )
}

type MetricCardProps = {
  title: string
  value: string
  subtitle: string
  icon: React.ReactNode
}

function MetricCard({ title, value, subtitle, icon }: MetricCardProps) {
  return (
    <article className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
      <div className="mb-3 flex items-center justify-between text-slate-300">
        <p className="text-sm">{title}</p>
        <span>{icon}</span>
      </div>
      <p className="text-2xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-slate-400">{subtitle}</p>
    </article>
  )
}

export default App
