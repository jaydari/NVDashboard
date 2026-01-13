import React, { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import dayjs from 'dayjs'
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
  LineChart,
  Line,
  Brush,
} from 'recharts'

type Bug = {
  BugId: number
  Synopsis: string
  Disposition: string
  BugPriority?: string
  RequestDate?: string
  ModifiedDate?: string
  EffectiveDate?: string
  DaysOpen?: number
  CustomerAffectedName?: string
  CustomKeyword?: string
  BugEngineerFullName?: string
  BugAction?: string
}

const COLORS = ['#76B900', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d']

// Curated aesthetic categorical palette (Tableau/ColorBrewer-inspired)
const NICE_CATEGORICAL = [
  '#4E79A7', // blue
  '#F28E2B', // orange
  '#E15759', // red
  '#76B7B2', // teal
  '#59A14F', // green
  '#EDC948', // yellow
  '#B07AA1', // purple
  '#FF9DA7', // pink
  '#9C755F', // brown
  '#BAB0AC', // gray
  '#86BCB6', // light teal
  '#FABFD2'  // light pink
]

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light') ? 'light' : 'dark'
  )
  const [searchMode, setSearchMode] = useState<'module' | 'saved'>('module')
  const [moduleName, setModuleName] = useState('NV-AI-Query-Engine')
  const [savedSearchId, setSavedSearchId] = useState<string>('2137')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [bugs, setBugs] = useState<Bug[]>([])

  // Global filters
  const [recentDays, setRecentDays] = useState<number>(0)
  const [keyword, setKeyword] = useState<string>('All Keywords')
  const [customer, setCustomer] = useState<string>('All Customers')
  const [daysOpenMinGlobal, setDaysOpenMinGlobal] = useState<string>('')
  const [daysOpenMaxGlobal, setDaysOpenMaxGlobal] = useState<string>('')
  const [engineer, setEngineer] = useState<string>('All Engineers')
  // Table column filters
  const [bugIdQuery, setBugIdQuery] = useState<string>('')
  const [synopsisQuery, setSynopsisQuery] = useState<string>('')
  const [dispFilter, setDispFilter] = useState<string>('All Dispositions')
  const [prioFilter, setPrioFilter] = useState<string>('All Priorities')
  const [customerQuery, setCustomerQuery] = useState<string>('')
  const [engineerCol, setEngineerCol] = useState<string>('All Engineers')
  const [daysMin, setDaysMin] = useState<string>('')
  const [daysMax, setDaysMax] = useState<string>('')
  // Chart selections
  const [selectedDisposition, setSelectedDisposition] = useState<string>('All Dispositions')
  const [selectedAction, setSelectedAction] = useState<string>('All Actions')
  const [pieMode, setPieMode] = useState<'Disposition' | 'Action'>('Disposition')

  const renderOutsideLabel = (props: any) => {
    const { cx, cy, midAngle, outerRadius, name } = props
    const RADIAN = Math.PI / 180
    const r = (outerRadius || 0) + 16
    const x = cx + r * Math.cos(-midAngle * RADIAN)
    const y = cy + r * Math.sin(-midAngle * RADIAN)
    const anchor = x > cx ? 'start' : 'end'
    return (
      <text x={x} y={y} fill="var(--text)" textAnchor={anchor} dominantBaseline="central" style={{ fontSize: 10 }}>
        {name}
      </text>
    )
  }

  const fetchBugs = async () => {
    setLoading(true)
    setError(null)
    try {
      let res
      if (searchMode === 'module') {
        res = await axios.get(`api/bugs`, { params: { module: moduleName, limit: 500 } })
      } else {
        const searchId = parseInt(savedSearchId)
        if (isNaN(searchId)) {
          setError('Invalid Saved Search ID. Please enter a number.')
          setLoading(false)
          return
        }
        res = await axios.get(`api/bugs/saved-search`, { params: { search_id: searchId, limit: 500 } })
      }
      console.log('API Response:', res.data)
      console.log('Bugs count:', res.data?.bugs?.length ?? 0)
      if (res.data?.bugs?.length > 0) {
        console.log('First bug:', res.data.bugs[0])
        console.log('First bug keys:', Object.keys(res.data.bugs[0]))
      }
      setBugs(res.data?.bugs ?? [])
    } catch (e: any) {
      console.error('API Error:', e)
      setError(e?.message ?? 'Failed to load')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchBugs()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Theme application & persistence
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'light') {
      root.setAttribute('data-theme', 'light')
    } else {
      root.removeAttribute('data-theme')
    }
    root.style.colorScheme = theme
    try { localStorage.setItem('theme', theme) } catch {}
  }, [theme])

  const toggleTheme = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'))

  // Prepare data
  const prepared = useMemo(() => {
    const copy = (bugs || []).map((b) => ({ ...b }))

    // Defaults
    for (const b of copy) {
      if (!b.Synopsis) b.Synopsis = 'No Title'
      if (!b.Disposition) b.Disposition = 'Unknown'
      if (!b.BugPriority) b.BugPriority = 'Unknown'
      if (!b.CustomKeyword) b.CustomKeyword = 'No keyword'
      if (!b.CustomerAffectedName) b.CustomerAffectedName = 'N/A'

      // Parse dates
      const req = b.RequestDate ? dayjs(b.RequestDate) : null
      const mod = b.ModifiedDate ? dayjs(b.ModifiedDate) : null
      const eff = b.EffectiveDate ? dayjs(b.EffectiveDate) : null
      const chosen = mod || req || eff
      if (chosen) {
        const diff = dayjs().diff(chosen, 'day')
        b.DaysOpen = Number.isFinite(diff) ? diff : (b.DaysOpen ?? 0)
      } else {
        b.DaysOpen = b.DaysOpen ?? 0
      }
    }

    return copy
  }, [bugs])

  // Apply global filters
  const filtered = useMemo(() => {
    let out = prepared

    if (recentDays > 0) {
      const cutoff = dayjs().subtract(recentDays, 'day')
      out = out.filter((b) => {
        const d = b.ModifiedDate || b.RequestDate || b.EffectiveDate
        return d ? dayjs(d).isAfter(cutoff) : false
      })
    }

    if (keyword !== 'All Keywords') {
      if (keyword === 'No keyword') {
        out = out.filter((b) => !b.CustomKeyword || b.CustomKeyword.trim() === '' || b.CustomKeyword.toLowerCase() === 'no keyword')
      } else {
        out = out.filter((b) => b.CustomKeyword === keyword)
      }
    }

    // Global DaysOpen min/max filter (min and/or max; if equal, acts as exact)
    if (daysOpenMinGlobal.trim() !== '' || daysOpenMaxGlobal.trim() !== '') {
      const gmin = daysOpenMinGlobal.trim() === '' ? Number.NEGATIVE_INFINITY : Number(daysOpenMinGlobal)
      const gmax = daysOpenMaxGlobal.trim() === '' ? Number.POSITIVE_INFINITY : Number(daysOpenMaxGlobal)
      out = out.filter((b) => {
        const d = b.DaysOpen ?? 0
        return d >= gmin && d <= gmax
      })
    }

    if (customer !== 'All Customers') {
      if (customer === 'No customer') {
        out = out.filter((b) => !b.CustomerAffectedName || b.CustomerAffectedName.trim() === '' || b.CustomerAffectedName.toUpperCase() === 'N/A')
      } else {
        out = out.filter((b) => b.CustomerAffectedName === customer)
      }
    }

    // Engineer filter
    if (engineer !== 'All Engineers') {
      if (engineer === 'Unassigned') {
        out = out.filter((b: any) => !b.BugEngineerFullName || b.BugEngineerFullName.trim() === '')
      } else {
        out = out.filter((b: any) => b.BugEngineerFullName === engineer)
      }
    }

    // Disposition selection from chart
    if (selectedDisposition !== 'All Dispositions') {
      out = out.filter((b) => (b.Disposition || 'Unknown') === selectedDisposition)
    }
    if (selectedAction !== 'All Actions') {
      out = out.filter((b: any) => ((b?.BugAction || 'None') === selectedAction))
    }

    // Per-column table filters
    if (bugIdQuery.trim() !== '') {
      const q = bugIdQuery.trim().toLowerCase()
      out = out.filter((b) => String(b.BugId).toLowerCase().includes(q))
    }
    if (synopsisQuery.trim() !== '') {
      const q = synopsisQuery.trim().toLowerCase()
      out = out.filter((b) => (b.Synopsis || '').toLowerCase().includes(q))
    }
    if (dispFilter !== 'All Dispositions') {
      out = out.filter((b) => (b.Disposition || 'Unknown') === dispFilter)
    }
    if (prioFilter !== 'All Priorities') {
      out = out.filter((b) => (b.BugPriority || 'Unknown') === prioFilter)
    }
    if (customerQuery.trim() !== '') {
      const q = customerQuery.trim().toLowerCase()
      out = out.filter((b) => (b.CustomerAffectedName || '').toLowerCase().includes(q))
    }
    if (engineerCol !== 'All Engineers') {
      if (engineerCol === 'Unassigned') {
        out = out.filter((b: any) => !b.BugEngineerFullName || b.BugEngineerFullName.trim() === '')
      } else {
        out = out.filter((b: any) => b.BugEngineerFullName === engineerCol)
      }
    }
    // Table DaysOpen min/max filter
    if (daysMin.trim() !== '' || daysMax.trim() !== '') {
      const tmin = daysMin.trim() === '' ? Number.NEGATIVE_INFINITY : Number(daysMin)
      const tmax = daysMax.trim() === '' ? Number.POSITIVE_INFINITY : Number(daysMax)
      out = out.filter((b) => {
        const d = b.DaysOpen ?? 0
        return d >= tmin && d <= tmax
      })
    }

    return out
  }, [prepared, recentDays, keyword, customer, daysOpenMinGlobal, daysOpenMaxGlobal, engineer, selectedDisposition, selectedAction, bugIdQuery, synopsisQuery, dispFilter, prioFilter, customerQuery, engineerCol, daysMin, daysMax])

  // Helper function to determine if a bug is open
  const isBugOpen = (disposition: string): boolean => {
    return disposition === 'Open issue'
  }

  // Metrics
  const metrics = useMemo(() => {
    console.log('Prepared bugs:', prepared.length)
    console.log('Filtered bugs:', filtered.length)
    const total = filtered.length
    const open = filtered.filter((b) => isBugOpen(b.Disposition || '')).length
    const closed = total - open
    const stale = filtered.filter((b) => (b.DaysOpen ?? 0) >= 30).length
    const pctStale = total ? Math.round((stale / (open || 1)) * 100) : 0

    const topCustomers = Object.entries(
      filtered.reduce<Record<string, number>>((acc, b) => {
        const c = b.CustomerAffectedName || 'N/A'
        acc[c] = (acc[c] || 0) + 1
        return acc
      }, {})
    )
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)

    return { total, open, closed, stale, pctStale, topCustomers }
  }, [filtered])

  // Chart data
  const statusData = useMemo(() => {
    const openCount = filtered.filter((b) => isBugOpen(b.Disposition || '')).length
    const closedCount = filtered.length - openCount
    return [
      { name: 'Open', value: openCount },
      { name: 'Closed', value: closedCount },
    ]
  }, [filtered])

  const priorityData = useMemo(() => {
    const counts = filtered.reduce<Record<string, number>>((acc, b) => {
      const p = b.BugPriority || 'Unknown'
      acc[p] = (acc[p] || 0) + 1
      return acc
    }, {})
    return Object.entries(counts).map(([name, value]) => ({ name, value }))
  }, [filtered])

  const combinedPieData = useMemo(() => {
    if (pieMode === 'Disposition') {
      const map = filtered.reduce<Record<string, number>>((acc, b) => {
        const key = b.Disposition || 'Unknown'
        acc[key] = (acc[key] || 0) + 1
        return acc
      }, {})
      return Object.entries(map).map(([name, value]) => ({ name, value }))
    } else {
      const map = filtered.reduce<Record<string, number>>((acc, b: any) => {
        const key = (b?.BugAction || 'None') as string
        acc[key] = (acc[key] || 0) + 1
        return acc
      }, {})
      return Object.entries(map).map(([name, value]) => ({ name, value }))
    }
  }, [filtered, pieMode])

  const engineerBarData = useMemo(() => {
    const counts = filtered.reduce<Record<string, number>>((acc, b: any) => {
      const name = (b?.BugEngineerFullName || 'Unassigned') as string
      acc[name] = (acc[name] || 0) + 1
      return acc
    }, {})
    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
  }, [filtered])

  // Time series: open vs closed over time (affected by current filters)
  const timeSeriesData = useMemo(() => {
    const byDate = new Map<string, { open: number; closed: number }>()
    for (const b of filtered) {
      const isOpen = isBugOpen(b.Disposition || '')
      const dateCandidate = isOpen ? (b.RequestDate || b.EffectiveDate || b.ModifiedDate) : (b.ModifiedDate || b.EffectiveDate || b.RequestDate)
      if (!dateCandidate) continue
      const key = dayjs(dateCandidate).format('YYYY-MM-DD')
      const curr = byDate.get(key) || { open: 0, closed: 0 }
      if (isOpen) curr.open += 1; else curr.closed += 1
      byDate.set(key, curr)
    }
    return Array.from(byDate.entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, v]) => ({ date, open: v.open, closed: v.closed }))
  }, [filtered])

  // Burn rate = closed per day over the last N days, where N is DaysOpen max (or 30 if unset)
  const burnWindowDays = useMemo(() => {
    const raw = (daysOpenMaxGlobal || '').trim()
    const n = raw === '' ? 30 : Number(raw)
    return Number.isFinite(n) && n > 0 ? n : 30
  }, [daysOpenMaxGlobal])

  const burnRatePerDay = useMemo(() => {
    const closedInWindow = filtered.filter((b) => {
      const isOpen = isBugOpen(b.Disposition || '')
      if (isOpen) return false  // Skip open bugs
      const days = b.DaysOpen ?? 0
      return days <= burnWindowDays
    }).length
    return closedInWindow / (burnWindowDays || 1)
  }, [filtered, burnWindowDays])

  // Options for filters
  const keywordOptions = useMemo(() => {
    const set = new Set<string>(['All Keywords'])
    prepared.forEach((b) => set.add(b.CustomKeyword || 'No keyword'))
    return Array.from(set)
  }, [prepared])

  const customerOptions = useMemo(() => {
    const set = new Set<string>(['All Customers'])
    prepared.forEach((b) => set.add(b.CustomerAffectedName || 'No customer'))
    return Array.from(set)
  }, [prepared])

  const engineerOptions = useMemo(() => {
    const set = new Set<string>(['All Engineers'])
    prepared.forEach((b: any) => set.add(b.BugEngineerFullName || 'Unassigned'))
    return Array.from(set)
  }, [prepared])

  const dispositionOptions = useMemo(() => {
    const set = new Set<string>(['All Dispositions'])
    prepared.forEach((b) => set.add((b.Disposition || 'Unknown')))
    return Array.from(set)
  }, [prepared])

  const priorityOptions = useMemo(() => {
    const set = new Set<string>(['All Priorities'])
    prepared.forEach((b) => set.add((b.BugPriority || 'Unknown')))
    return Array.from(set)
  }, [prepared])

  // Downsample for table
  const tableRows = useMemo(() => (filtered.length > 1000 ? filtered.slice(0, 1000) : filtered), [filtered])

  // Export filtered data to CSV (Excel-compatible)
  const exportFilteredToCSV = () => {
    const rows = filtered
    if (!rows || rows.length === 0) return
    const headers = [
      'BugId',
      'Synopsis',
      'Disposition',
      'Priority',
      'Engineer',
      'Customer',
      'DaysOpen',
    ]
    const escapeCell = (v: unknown): string => {
      const s = (v ?? '').toString()
      if (s.includes('"')) {
        return '"' + s.replace(/"/g, '""') + '"'
      }
      if (s.includes(',') || s.includes('\n') || s.includes('\r')) {
        return '"' + s + '"'
      }
      return s
    }
    const lines = [headers.join(',')]
    for (const r of rows) {
      const line = [
        escapeCell(r.BugId),
        escapeCell(r.Synopsis),
        escapeCell(r.Disposition),
        escapeCell(r.BugPriority ?? ''),
        escapeCell((r as any).BugEngineerFullName ?? 'Unassigned'),
        escapeCell(r.CustomerAffectedName ?? ''),
        escapeCell(r.DaysOpen ?? ''),
      ].join(',')
      lines.push(line)
    }
    const csv = lines.join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const ts = dayjs().format('YYYYMMDD_HHmmss')
    a.href = url
    a.download = `nvbugs_export_${ts}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="container" style={{ fontFamily: 'Inter, system-ui, Arial' }}>
      <div className="header">
        <h1 className="header-title"><span>NVBugs</span> Dashboard</h1>
        <button className="button" onClick={toggleTheme}>{theme === 'light' ? 'Dark mode' : 'Light mode'}</button>
      </div>

      {/* Controls */}
      <div className="controls" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        {/* Search Mode Selection */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input 
              type="radio" 
              name="searchMode" 
              value="module" 
              checked={searchMode === 'module'} 
              onChange={(e) => setSearchMode(e.target.value as 'module')}
            />
            <span style={{ fontSize: 14 }}>Module</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input 
              type="radio" 
              name="searchMode" 
              value="saved" 
              checked={searchMode === 'saved'} 
              onChange={(e) => setSearchMode(e.target.value as 'saved')}
            />
            <span style={{ fontSize: 14 }}>Saved Search</span>
          </label>
        </div>

        {/* Conditional Input Based on Search Mode */}
        {searchMode === 'module' ? (
          <input 
            className="input" 
            style={{ minWidth: 250 }} 
            value={moduleName} 
            onChange={(e) => setModuleName(e.target.value)} 
            placeholder="Enter module name"
          />
        ) : (
          <input 
            className="input" 
            style={{ minWidth: 200 }} 
            value={savedSearchId} 
            onChange={(e) => setSavedSearchId(e.target.value)} 
            placeholder="Enter Saved Search ID"
            type="number"
          />
        )}

        <button className="button" onClick={fetchBugs} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
        <button className="button" onClick={exportFilteredToCSV}>Export CSV</button>
        <select className="select" style={{ minWidth: 200 }} value={keyword} onChange={(e) => setKeyword(e.target.value)}>
          {keywordOptions.map((k) => (<option key={k} value={k}>{k}</option>))}
        </select>
        <select className="select" value={customer} onChange={(e) => setCustomer(e.target.value)}>
          {customerOptions.map((c) => (<option key={c} value={c}>{c}</option>))}
        </select>
        <select className="select" value={engineer} onChange={(e) => setEngineer(e.target.value)}>
          {engineerOptions.map((p) => (<option key={p} value={p}>{p}</option>))}
        </select>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
  <span style={{ color: 'var(--muted)', fontSize: 12 }}>Days Open:</span>
  <input
    className="input number"
    type="number"
    min={0}
    value={daysOpenMinGlobal}
    onChange={(e) => setDaysOpenMinGlobal(e.target.value)}
    style={{ width: 50 }}
    placeholder="Min"
  />
  <span style={{ color: 'var(--muted)', fontSize: 12}}>to</span>
  <input
    className="input number"
    type="number"
    min={0}
    value={daysOpenMaxGlobal}
    onChange={(e) => setDaysOpenMaxGlobal(e.target.value)}
    style={{ width: 50 }}
    placeholder="Max"
  />
</label>

      </div>

      {/* Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 16 }}>
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', padding: 12, borderRadius: 8 }}>
          <div>Total</div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{metrics.total}</div>
        </div>
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', padding: 12, borderRadius: 8 }}>
          <div>Open</div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{metrics.open}</div>
        </div>
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', padding: 12, borderRadius: 8 }}>
          <div>Closed</div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{metrics.closed}</div>
        </div>
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', padding: 12, borderRadius: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span>
              Burn rate{' '}
              <span style={{ fontSize: 12, fontStyle: 'italic', color: 'var(--muted)' }}>(closed/day, last {burnWindowDays}d)</span>
            </span>
          </div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{burnRatePerDay.toFixed(2)}</div>
        </div>
      </div>

      {/* Charts */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginBottom: 24 }}>
        
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', padding: 12, borderRadius: 8, minHeight: 400 }}>
          <h3>Open vs Closed Bugs</h3>
          <ResponsiveContainer width="100%" height={360}>
            <PieChart margin={{ right: 200, left: 20, top: 0, bottom: 0 }}>
              <Pie
                data={statusData}
                dataKey="value"
                nameKey="name"
                cx="75%"
                cy="50%"
                outerRadius={120}
                // labelLine={true}
                // label={renderOutsideLabel}
              >
                {statusData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend layout="horizontal" align="left" verticalAlign="top" wrapperStyle={{ fontSize: 12, color: 'var(--muted)'}} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', padding: 20, borderRadius: 8, minHeight: 280 }}>
          <h3>Bugs by Priority</h3>
          <ResponsiveContainer width="100%" height={330}>
            <BarChart data={priorityData}>
              <CartesianGrid strokeDasharray="2 2" stroke="var(--border)" />
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="value" fill="#76B900" />
            </BarChart>
          </ResponsiveContainer>
        </div>
        
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', padding: 12, borderRadius: 8, minHeight: 400 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <h3 style={{ margin: 0 }}>Bugs by Disposition/Bug Action</h3>
            <select className="select" value={pieMode} onChange={(e) => setPieMode(e.target.value as any)}>
              <option value="Disposition">Disposition</option>
              <option value="Action">Bug Action</option>
            </select>
            {(pieMode === 'Disposition' && selectedDisposition !== 'All Dispositions') && (
              <button className="button" onClick={() => setSelectedDisposition('All Dispositions')}>Clear</button>
            )}
            {(pieMode === 'Action' && selectedAction !== 'All Actions') && (
              <button className="button" onClick={() => setSelectedAction('All Actions')}>Clear</button>
            )}
          </div>
          <ResponsiveContainer width="100%" height={360}>
            <PieChart margin={{ right: 60, left: 20, top: 0, bottom: 0 }}>
              <Pie
                data={combinedPieData}
                dataKey="value"
                nameKey="name"
                cx="55%"
                cy="50%"
                outerRadius={120}
                // labelLine={true}
                // label={renderOutsideLabel}
                onClick={(d) => {
                  const n = (d && (d as any).name) as string
                  if (!n) return
                  if (pieMode === 'Disposition') {
                    setSelectedDisposition((prev) => (prev === n ? 'All Dispositions' : n))
                  } else {
                    setSelectedAction((prev) => (prev === n ? 'All Actions' : n))
                  }
                }}
              >
                {combinedPieData.map((s, index, arr) => {
                  const color = arr.length <= NICE_CATEGORICAL.length
                    ? NICE_CATEGORICAL[index]
                    : `hsl(${Math.round((index * 360) / Math.max(arr.length, 1))}, 62%, 54%)`
                  return <Cell key={`sum-${s.name}`} fill={color} />
                })}
              </Pie>
              <Tooltip />
              <Legend layout="horizontal" align="left" verticalAlign="top" wrapperStyle={{ fontSize: 12, color: 'var(--muted)', whiteSpace: 'normal', width: "auto", right: -25}} />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', padding: 20, borderRadius: 8, minHeight: 280 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3>Bugs by Engineer</h3>
            {engineer !== 'All Engineers' && (
              <button className="button" onClick={() => setEngineer('All Engineers')}>Clear</button>
            )}
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={engineerBarData} layout="vertical" margin={{ left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis type="number" allowDecimals={false} />
              <YAxis dataKey="name" type="category" width={140} tick={{ fill: 'var(--text)', fontSize: 14 }} />
              <Tooltip />
             
              <Bar dataKey="value" name="Number of bugs" fill="#76B900" onClick={(_, index) => {
                const n = engineerBarData[index]?.name
                if (!n) return
                setEngineer((prev) => (prev === n ? 'All Engineers' : n))
              }} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Time Series: Open vs Closed with zoom (above table) */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <h3>Open vs Closed Bugs Over Time</h3>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={timeSeriesData}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="date" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey="open" stroke="#22c55e" dot={false} strokeWidth={2} />
            <Line type="monotone" dataKey="closed" stroke="#ef4444" dot={false} strokeWidth={2} />
            <Brush dataKey="date" height={20} stroke="var(--accent)" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Table */}
      {error && <div style={{ color: 'crimson' }}>Error: {error}</div>}
      {!loading && !error && bugs.length === 0 && (
        <div style={{ padding: '40px', textAlign: 'center', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8, marginBottom: 16 }}>
          <h3 style={{ marginBottom: 8 }}>No bugs found</h3>
          {searchMode === 'module' ? (
            <>
              <p style={{ color: 'var(--muted)' }}>Module "{moduleName}" returned 0 bugs. Try a different module name.</p>
              <p style={{ color: 'var(--muted)', fontSize: 12, marginTop: 16 }}>Example modules: "NIM BP - Foundational RAG"</p>
            </>
          ) : (
            <p style={{ color: 'var(--muted)' }}>Saved Search ID "{savedSearchId}" returned 0 bugs. Try a different search ID.</p>
          )}
        </div>
      )}
      <table className="table" cellPadding={8} style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th align="left" style={{ width: 10, whiteSpace: 'nowrap' }}>Bug Id</th>
            <th align="left">Synopsis</th>
            <th align="left">Disposition</th>
            <th align="left">Priority</th>
            <th align="left">Engineer</th>
            <th align="left" style={{ width: 50, whiteSpace: 'nowrap' }}>Customer</th>
            <th align="left" style={{ width: 20, whiteSpace: 'nowrap' }}>Days Open</th>
          </tr>
          <tr>
            <th align="left"><input className="input" style={{ width: 60 }} placeholder="Search" value={bugIdQuery} onChange={(e) => setBugIdQuery(e.target.value)} /></th>
            <th align="left"><input className="input" style={{ width: '100%' }} placeholder="Search" value={synopsisQuery} onChange={(e) => setSynopsisQuery(e.target.value)} /></th>
            <th align="left">
              <select className="select" value={dispFilter} onChange={(e) => setDispFilter(e.target.value)}>
                {dispositionOptions.map((d) => (<option key={d} value={d}>{d}</option>))}
              </select>
            </th>
            <th align="left">
              <select className="select" value={prioFilter} onChange={(e) => setPrioFilter(e.target.value)}>
                {priorityOptions.map((p) => (<option key={p} value={p}>{p}</option>))}
              </select>
            </th>
            <th align="left">
              <select className="select" value={engineerCol} onChange={(e) => setEngineerCol(e.target.value)}>
                {engineerOptions.map((p) => (<option key={p} value={p}>{p}</option>))}
              </select>
            </th>
            <th align="left"><input className="input" style={{ width: 160 }} placeholder="Search" value={customerQuery} onChange={(e) => setCustomerQuery(e.target.value)} /></th>
            <th align="left" style={{ display: 'flex', gap: 6, whiteSpace: 'nowrap' }}>
              <input className="input number" style={{ width: 10 }} placeholder="Min" value={daysMin} onChange={(e) => setDaysMin(e.target.value)} />
              <input className="input number" style={{ width: 10 }} placeholder="Max" value={daysMax} onChange={(e) => setDaysMax(e.target.value)} />
            </th>
          </tr>
        </thead>
        <tbody>
          {tableRows.map((b) => (
            <tr key={b.BugId}>
              <td style={{ width: 20, whiteSpace: 'nowrap' }}><a href={`https://nvbugspro.nvidia.com/bug/${b.BugId}`} target="_blank" rel="noreferrer">{b.BugId}</a></td>
              <td>{b.Synopsis}</td>
              <td>{b.Disposition}</td>
              <td>{b.BugPriority ?? '-'}</td>
              <td>{(b as any).BugEngineerFullName || 'Unassigned'}</td>
              <td style={{ width: 160, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.CustomerAffectedName ?? '-'}</td>
              <td style={{ width: 60, whiteSpace: 'nowrap' }}>{b.DaysOpen ?? '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      
    </div>
  )
}
