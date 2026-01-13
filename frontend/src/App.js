import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import dayjs from 'dayjs';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, Legend, LineChart, Line, Brush, } from 'recharts';
const COLORS = ['#76B900', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d'];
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
    '#FABFD2' // light pink
];
export default function App() {
    const [theme, setTheme] = useState(() => (typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'light') ? 'light' : 'dark');
    const [searchMode, setSearchMode] = useState('module');
    const [moduleName, setModuleName] = useState('NV-AI-Query-Engine');
    const [savedSearchId, setSavedSearchId] = useState('2137');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [bugs, setBugs] = useState([]);
    // Global filters
    const [recentDays, setRecentDays] = useState(0);
    const [keyword, setKeyword] = useState('All Keywords');
    const [customer, setCustomer] = useState('All Customers');
    const [daysOpenMinGlobal, setDaysOpenMinGlobal] = useState('');
    const [daysOpenMaxGlobal, setDaysOpenMaxGlobal] = useState('');
    const [engineer, setEngineer] = useState('All Engineers');
    // Table column filters
    const [bugIdQuery, setBugIdQuery] = useState('');
    const [synopsisQuery, setSynopsisQuery] = useState('');
    const [dispFilter, setDispFilter] = useState('All Dispositions');
    const [prioFilter, setPrioFilter] = useState('All Priorities');
    const [customerQuery, setCustomerQuery] = useState('');
    const [engineerCol, setEngineerCol] = useState('All Engineers');
    const [daysMin, setDaysMin] = useState('');
    const [daysMax, setDaysMax] = useState('');
    // Chart selections
    const [selectedDisposition, setSelectedDisposition] = useState('All Dispositions');
    const [selectedAction, setSelectedAction] = useState('All Actions');
    const [pieMode, setPieMode] = useState('Disposition');
    const renderOutsideLabel = (props) => {
        const { cx, cy, midAngle, outerRadius, name } = props;
        const RADIAN = Math.PI / 180;
        const r = (outerRadius || 0) + 16;
        const x = cx + r * Math.cos(-midAngle * RADIAN);
        const y = cy + r * Math.sin(-midAngle * RADIAN);
        const anchor = x > cx ? 'start' : 'end';
        return (_jsx("text", { x: x, y: y, fill: "var(--text)", textAnchor: anchor, dominantBaseline: "central", style: { fontSize: 10 }, children: name }));
    };
    const fetchBugs = async () => {
        setLoading(true);
        setError(null);
        try {
            let res;
            if (searchMode === 'module') {
                res = await axios.get(`api/bugs`, { params: { module: moduleName, limit: 500 } });
            }
            else {
                const searchId = parseInt(savedSearchId);
                if (isNaN(searchId)) {
                    setError('Invalid Saved Search ID. Please enter a number.');
                    setLoading(false);
                    return;
                }
                res = await axios.get(`api/bugs/saved-search`, { params: { search_id: searchId, limit: 500 } });
            }
            console.log('API Response:', res.data);
            console.log('Bugs count:', res.data?.bugs?.length ?? 0);
            if (res.data?.bugs?.length > 0) {
                console.log('First bug:', res.data.bugs[0]);
                console.log('First bug keys:', Object.keys(res.data.bugs[0]));
            }
            setBugs(res.data?.bugs ?? []);
        }
        catch (e) {
            console.error('API Error:', e);
            setError(e?.message ?? 'Failed to load');
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        fetchBugs();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // Theme application & persistence
    useEffect(() => {
        const root = document.documentElement;
        if (theme === 'light') {
            root.setAttribute('data-theme', 'light');
        }
        else {
            root.removeAttribute('data-theme');
        }
        root.style.colorScheme = theme;
        try {
            localStorage.setItem('theme', theme);
        }
        catch { }
    }, [theme]);
    const toggleTheme = () => setTheme((t) => (t === 'light' ? 'dark' : 'light'));
    // Prepare data
    const prepared = useMemo(() => {
        const copy = (bugs || []).map((b) => ({ ...b }));
        // Defaults
        for (const b of copy) {
            if (!b.Synopsis)
                b.Synopsis = 'No Title';
            if (!b.Disposition)
                b.Disposition = 'Unknown';
            if (!b.BugPriority)
                b.BugPriority = 'Unknown';
            if (!b.CustomKeyword)
                b.CustomKeyword = 'No keyword';
            if (!b.CustomerAffectedName)
                b.CustomerAffectedName = 'N/A';
            // Parse dates
            const req = b.RequestDate ? dayjs(b.RequestDate) : null;
            const mod = b.ModifiedDate ? dayjs(b.ModifiedDate) : null;
            const eff = b.EffectiveDate ? dayjs(b.EffectiveDate) : null;
            const chosen = mod || req || eff;
            if (chosen) {
                const diff = dayjs().diff(chosen, 'day');
                b.DaysOpen = Number.isFinite(diff) ? diff : (b.DaysOpen ?? 0);
            }
            else {
                b.DaysOpen = b.DaysOpen ?? 0;
            }
        }
        return copy;
    }, [bugs]);
    // Apply global filters
    const filtered = useMemo(() => {
        let out = prepared;
        if (recentDays > 0) {
            const cutoff = dayjs().subtract(recentDays, 'day');
            out = out.filter((b) => {
                const d = b.ModifiedDate || b.RequestDate || b.EffectiveDate;
                return d ? dayjs(d).isAfter(cutoff) : false;
            });
        }
        if (keyword !== 'All Keywords') {
            if (keyword === 'No keyword') {
                out = out.filter((b) => !b.CustomKeyword || b.CustomKeyword.trim() === '' || b.CustomKeyword.toLowerCase() === 'no keyword');
            }
            else {
                out = out.filter((b) => b.CustomKeyword === keyword);
            }
        }
        // Global DaysOpen min/max filter (min and/or max; if equal, acts as exact)
        if (daysOpenMinGlobal.trim() !== '' || daysOpenMaxGlobal.trim() !== '') {
            const gmin = daysOpenMinGlobal.trim() === '' ? Number.NEGATIVE_INFINITY : Number(daysOpenMinGlobal);
            const gmax = daysOpenMaxGlobal.trim() === '' ? Number.POSITIVE_INFINITY : Number(daysOpenMaxGlobal);
            out = out.filter((b) => {
                const d = b.DaysOpen ?? 0;
                return d >= gmin && d <= gmax;
            });
        }
        if (customer !== 'All Customers') {
            if (customer === 'No customer') {
                out = out.filter((b) => !b.CustomerAffectedName || b.CustomerAffectedName.trim() === '' || b.CustomerAffectedName.toUpperCase() === 'N/A');
            }
            else {
                out = out.filter((b) => b.CustomerAffectedName === customer);
            }
        }
        // Engineer filter
        if (engineer !== 'All Engineers') {
            if (engineer === 'Unassigned') {
                out = out.filter((b) => !b.BugEngineerFullName || b.BugEngineerFullName.trim() === '');
            }
            else {
                out = out.filter((b) => b.BugEngineerFullName === engineer);
            }
        }
        // Disposition selection from chart
        if (selectedDisposition !== 'All Dispositions') {
            out = out.filter((b) => (b.Disposition || 'Unknown') === selectedDisposition);
        }
        if (selectedAction !== 'All Actions') {
            out = out.filter((b) => ((b?.BugAction || 'None') === selectedAction));
        }
        // Per-column table filters
        if (bugIdQuery.trim() !== '') {
            const q = bugIdQuery.trim().toLowerCase();
            out = out.filter((b) => String(b.BugId).toLowerCase().includes(q));
        }
        if (synopsisQuery.trim() !== '') {
            const q = synopsisQuery.trim().toLowerCase();
            out = out.filter((b) => (b.Synopsis || '').toLowerCase().includes(q));
        }
        if (dispFilter !== 'All Dispositions') {
            out = out.filter((b) => (b.Disposition || 'Unknown') === dispFilter);
        }
        if (prioFilter !== 'All Priorities') {
            out = out.filter((b) => (b.BugPriority || 'Unknown') === prioFilter);
        }
        if (customerQuery.trim() !== '') {
            const q = customerQuery.trim().toLowerCase();
            out = out.filter((b) => (b.CustomerAffectedName || '').toLowerCase().includes(q));
        }
        if (engineerCol !== 'All Engineers') {
            if (engineerCol === 'Unassigned') {
                out = out.filter((b) => !b.BugEngineerFullName || b.BugEngineerFullName.trim() === '');
            }
            else {
                out = out.filter((b) => b.BugEngineerFullName === engineerCol);
            }
        }
        // Table DaysOpen min/max filter
        if (daysMin.trim() !== '' || daysMax.trim() !== '') {
            const tmin = daysMin.trim() === '' ? Number.NEGATIVE_INFINITY : Number(daysMin);
            const tmax = daysMax.trim() === '' ? Number.POSITIVE_INFINITY : Number(daysMax);
            out = out.filter((b) => {
                const d = b.DaysOpen ?? 0;
                return d >= tmin && d <= tmax;
            });
        }
        return out;
    }, [prepared, recentDays, keyword, customer, daysOpenMinGlobal, daysOpenMaxGlobal, engineer, selectedDisposition, selectedAction, bugIdQuery, synopsisQuery, dispFilter, prioFilter, customerQuery, engineerCol, daysMin, daysMax]);
    // Metrics
    const metrics = useMemo(() => {
        console.log('Prepared bugs:', prepared.length);
        console.log('Filtered bugs:', filtered.length);
        const total = filtered.length;
        const open = filtered.filter((b) => (b.Disposition || '').toLowerCase().includes('bug') && !(b.Disposition || '').toLowerCase().includes('fixed')).length;
        const closed = total - open;
        const stale = filtered.filter((b) => (b.DaysOpen ?? 0) >= 30).length;
        const pctStale = total ? Math.round((stale / (open || 1)) * 100) : 0;
        const topCustomers = Object.entries(filtered.reduce((acc, b) => {
            const c = b.CustomerAffectedName || 'N/A';
            acc[c] = (acc[c] || 0) + 1;
            return acc;
        }, {}))
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3);
        return { total, open, closed, stale, pctStale, topCustomers };
    }, [filtered]);
    // Chart data
    const statusData = useMemo(() => {
        const openCount = filtered.filter((b) => (b.Disposition || '').toLowerCase().includes('bug') && !(b.Disposition || '').toLowerCase().includes('fixed')).length;
        const closedCount = filtered.length - openCount;
        return [
            { name: 'Open', value: openCount },
            { name: 'Closed', value: closedCount },
        ];
    }, [filtered]);
    const priorityData = useMemo(() => {
        const counts = filtered.reduce((acc, b) => {
            const p = b.BugPriority || 'Unknown';
            acc[p] = (acc[p] || 0) + 1;
            return acc;
        }, {});
        return Object.entries(counts).map(([name, value]) => ({ name, value }));
    }, [filtered]);
    const combinedPieData = useMemo(() => {
        if (pieMode === 'Disposition') {
            const map = filtered.reduce((acc, b) => {
                const key = b.Disposition || 'Unknown';
                acc[key] = (acc[key] || 0) + 1;
                return acc;
            }, {});
            return Object.entries(map).map(([name, value]) => ({ name, value }));
        }
        else {
            const map = filtered.reduce((acc, b) => {
                const key = (b?.BugAction || 'None');
                acc[key] = (acc[key] || 0) + 1;
                return acc;
            }, {});
            return Object.entries(map).map(([name, value]) => ({ name, value }));
        }
    }, [filtered, pieMode]);
    const engineerBarData = useMemo(() => {
        const counts = filtered.reduce((acc, b) => {
            const name = (b?.BugEngineerFullName || 'Unassigned');
            acc[name] = (acc[name] || 0) + 1;
            return acc;
        }, {});
        return Object.entries(counts)
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value);
    }, [filtered]);
    // Time series: open vs closed over time (affected by current filters)
    const timeSeriesData = useMemo(() => {
        const byDate = new Map();
        for (const b of filtered) {
            const isOpen = (b.Disposition || '').toLowerCase().includes('bug') && !(b.Disposition || '').toLowerCase().includes('fixed');
            const dateCandidate = isOpen ? (b.RequestDate || b.EffectiveDate || b.ModifiedDate) : (b.ModifiedDate || b.EffectiveDate || b.RequestDate);
            if (!dateCandidate)
                continue;
            const key = dayjs(dateCandidate).format('YYYY-MM-DD');
            const curr = byDate.get(key) || { open: 0, closed: 0 };
            if (isOpen)
                curr.open += 1;
            else
                curr.closed += 1;
            byDate.set(key, curr);
        }
        return Array.from(byDate.entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, v]) => ({ date, open: v.open, closed: v.closed }));
    }, [filtered]);
    // Burn rate = closed per day over the last N days, where N is DaysOpen max (or 30 if unset)
    const burnWindowDays = useMemo(() => {
        const raw = (daysOpenMaxGlobal || '').trim();
        const n = raw === '' ? 30 : Number(raw);
        return Number.isFinite(n) && n > 0 ? n : 30;
    }, [daysOpenMaxGlobal]);
    const burnRatePerDay = useMemo(() => {
        const closedInWindow = filtered.filter((b) => {
            const isOpen = (b.Disposition || '').toLowerCase().includes('bug') && !(b.Disposition || '').toLowerCase().includes('fixed');
            if (isOpen)
                return false;
            const days = b.DaysOpen ?? 0;
            return days <= burnWindowDays;
        }).length;
        return closedInWindow / (burnWindowDays || 1);
    }, [filtered, burnWindowDays]);
    // Options for filters
    const keywordOptions = useMemo(() => {
        const set = new Set(['All Keywords']);
        prepared.forEach((b) => set.add(b.CustomKeyword || 'No keyword'));
        return Array.from(set);
    }, [prepared]);
    const customerOptions = useMemo(() => {
        const set = new Set(['All Customers']);
        prepared.forEach((b) => set.add(b.CustomerAffectedName || 'No customer'));
        return Array.from(set);
    }, [prepared]);
    const engineerOptions = useMemo(() => {
        const set = new Set(['All Engineers']);
        prepared.forEach((b) => set.add(b.BugEngineerFullName || 'Unassigned'));
        return Array.from(set);
    }, [prepared]);
    const dispositionOptions = useMemo(() => {
        const set = new Set(['All Dispositions']);
        prepared.forEach((b) => set.add((b.Disposition || 'Unknown')));
        return Array.from(set);
    }, [prepared]);
    const priorityOptions = useMemo(() => {
        const set = new Set(['All Priorities']);
        prepared.forEach((b) => set.add((b.BugPriority || 'Unknown')));
        return Array.from(set);
    }, [prepared]);
    // Downsample for table
    const tableRows = useMemo(() => (filtered.length > 1000 ? filtered.slice(0, 1000) : filtered), [filtered]);
    // Export filtered data to CSV (Excel-compatible)
    const exportFilteredToCSV = () => {
        const rows = filtered;
        if (!rows || rows.length === 0)
            return;
        const headers = [
            'BugId',
            'Synopsis',
            'Disposition',
            'Priority',
            'Engineer',
            'Customer',
            'DaysOpen',
        ];
        const escapeCell = (v) => {
            const s = (v ?? '').toString();
            if (s.includes('"')) {
                return '"' + s.replace(/"/g, '""') + '"';
            }
            if (s.includes(',') || s.includes('\n') || s.includes('\r')) {
                return '"' + s + '"';
            }
            return s;
        };
        const lines = [headers.join(',')];
        for (const r of rows) {
            const line = [
                escapeCell(r.BugId),
                escapeCell(r.Synopsis),
                escapeCell(r.Disposition),
                escapeCell(r.BugPriority ?? ''),
                escapeCell(r.BugEngineerFullName ?? 'Unassigned'),
                escapeCell(r.CustomerAffectedName ?? ''),
                escapeCell(r.DaysOpen ?? ''),
            ].join(',');
            lines.push(line);
        }
        const csv = lines.join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const ts = dayjs().format('YYYYMMDD_HHmmss');
        a.href = url;
        a.download = `nvbugs_export_${ts}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };
    return (_jsxs("div", { className: "container", style: { fontFamily: 'Inter, system-ui, Arial' }, children: [_jsxs("div", { className: "header", children: [_jsxs("h1", { className: "header-title", children: [_jsx("span", { children: "NVBugs" }), " Dashboard"] }), _jsx("button", { className: "button", onClick: toggleTheme, children: theme === 'light' ? 'Dark mode' : 'Light mode' })] }), _jsxs("div", { className: "controls", style: { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }, children: [_jsxs("div", { style: { display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8 }, children: [_jsxs("label", { style: { display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }, children: [_jsx("input", { type: "radio", name: "searchMode", value: "module", checked: searchMode === 'module', onChange: (e) => setSearchMode(e.target.value) }), _jsx("span", { style: { fontSize: 14 }, children: "Module" })] }), _jsxs("label", { style: { display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }, children: [_jsx("input", { type: "radio", name: "searchMode", value: "saved", checked: searchMode === 'saved', onChange: (e) => setSearchMode(e.target.value) }), _jsx("span", { style: { fontSize: 14 }, children: "Saved Search" })] })] }), searchMode === 'module' ? (_jsx("input", { className: "input", style: { minWidth: 250 }, value: moduleName, onChange: (e) => setModuleName(e.target.value), placeholder: "Enter module name" })) : (_jsx("input", { className: "input", style: { minWidth: 200 }, value: savedSearchId, onChange: (e) => setSavedSearchId(e.target.value), placeholder: "Enter Saved Search ID", type: "number" })), _jsx("button", { className: "button", onClick: fetchBugs, disabled: loading, children: loading ? 'Loading…' : 'Refresh' }), _jsx("button", { className: "button", onClick: exportFilteredToCSV, children: "Export CSV" }), _jsx("select", { className: "select", style: { minWidth: 200 }, value: keyword, onChange: (e) => setKeyword(e.target.value), children: keywordOptions.map((k) => (_jsx("option", { value: k, children: k }, k))) }), _jsx("select", { className: "select", value: customer, onChange: (e) => setCustomer(e.target.value), children: customerOptions.map((c) => (_jsx("option", { value: c, children: c }, c))) }), _jsx("select", { className: "select", value: engineer, onChange: (e) => setEngineer(e.target.value), children: engineerOptions.map((p) => (_jsx("option", { value: p, children: p }, p))) }), _jsxs("label", { style: { display: 'flex', alignItems: 'center', gap: 8 }, children: [_jsx("span", { style: { color: 'var(--muted)', fontSize: 12 }, children: "Days Open:" }), _jsx("input", { className: "input number", type: "number", min: 0, value: daysOpenMinGlobal, onChange: (e) => setDaysOpenMinGlobal(e.target.value), style: { width: 50 }, placeholder: "Min" }), _jsx("span", { style: { color: 'var(--muted)', fontSize: 12 }, children: "to" }), _jsx("input", { className: "input number", type: "number", min: 0, value: daysOpenMaxGlobal, onChange: (e) => setDaysOpenMaxGlobal(e.target.value), style: { width: 50 }, placeholder: "Max" })] })] }), _jsxs("div", { style: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 16 }, children: [_jsxs("div", { style: { background: 'var(--panel)', border: '1px solid var(--border)', padding: 12, borderRadius: 8 }, children: [_jsx("div", { children: "Total" }), _jsx("div", { style: { fontSize: 20, fontWeight: 700 }, children: metrics.total })] }), _jsxs("div", { style: { background: 'var(--panel)', border: '1px solid var(--border)', padding: 12, borderRadius: 8 }, children: [_jsx("div", { children: "Open" }), _jsx("div", { style: { fontSize: 20, fontWeight: 700 }, children: metrics.open })] }), _jsxs("div", { style: { background: 'var(--panel)', border: '1px solid var(--border)', padding: 12, borderRadius: 8 }, children: [_jsx("div", { children: "Closed" }), _jsx("div", { style: { fontSize: 20, fontWeight: 700 }, children: metrics.closed })] }), _jsxs("div", { style: { background: 'var(--panel)', border: '1px solid var(--border)', padding: 12, borderRadius: 8 }, children: [_jsx("div", { style: { display: 'flex', alignItems: 'center', gap: 6 }, children: _jsxs("span", { children: ["Burn rate", ' ', _jsxs("span", { style: { fontSize: 12, fontStyle: 'italic', color: 'var(--muted)' }, children: ["(closed/day, last ", burnWindowDays, "d)"] })] }) }), _jsx("div", { style: { fontSize: 20, fontWeight: 700 }, children: burnRatePerDay.toFixed(2) })] })] }), _jsxs("div", { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginBottom: 24 }, children: [_jsxs("div", { style: { background: 'var(--panel)', border: '1px solid var(--border)', padding: 12, borderRadius: 8, minHeight: 400 }, children: [_jsx("h3", { children: "Open vs Closed Bugs" }), _jsx(ResponsiveContainer, { width: "100%", height: 360, children: _jsxs(PieChart, { margin: { right: 200, left: 20, top: 0, bottom: 0 }, children: [_jsx(Pie, { data: statusData, dataKey: "value", nameKey: "name", cx: "75%", cy: "50%", outerRadius: 120, children: statusData.map((entry, index) => (_jsx(Cell, { fill: COLORS[index % COLORS.length] }, `cell-${index}`))) }), _jsx(Tooltip, {}), _jsx(Legend, { layout: "horizontal", align: "left", verticalAlign: "top", wrapperStyle: { fontSize: 12, color: 'var(--muted)' } })] }) })] }), _jsxs("div", { style: { background: 'var(--panel)', border: '1px solid var(--border)', padding: 20, borderRadius: 8, minHeight: 280 }, children: [_jsx("h3", { children: "Bugs by Priority" }), _jsx(ResponsiveContainer, { width: "100%", height: 330, children: _jsxs(BarChart, { data: priorityData, children: [_jsx(CartesianGrid, { strokeDasharray: "2 2", stroke: "var(--border)" }), _jsx(XAxis, { dataKey: "name" }), _jsx(YAxis, { allowDecimals: false }), _jsx(Tooltip, {}), _jsx(Bar, { dataKey: "value", fill: "#76B900" })] }) })] }), _jsxs("div", { style: { background: 'var(--panel)', border: '1px solid var(--border)', padding: 12, borderRadius: 8, minHeight: 400 }, children: [_jsxs("div", { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }, children: [_jsx("h3", { style: { margin: 0 }, children: "Bugs by Disposition/Bug Action" }), _jsxs("select", { className: "select", value: pieMode, onChange: (e) => setPieMode(e.target.value), children: [_jsx("option", { value: "Disposition", children: "Disposition" }), _jsx("option", { value: "Action", children: "Bug Action" })] }), (pieMode === 'Disposition' && selectedDisposition !== 'All Dispositions') && (_jsx("button", { className: "button", onClick: () => setSelectedDisposition('All Dispositions'), children: "Clear" })), (pieMode === 'Action' && selectedAction !== 'All Actions') && (_jsx("button", { className: "button", onClick: () => setSelectedAction('All Actions'), children: "Clear" }))] }), _jsx(ResponsiveContainer, { width: "100%", height: 360, children: _jsxs(PieChart, { margin: { right: 60, left: 20, top: 0, bottom: 0 }, children: [_jsx(Pie, { data: combinedPieData, dataKey: "value", nameKey: "name", cx: "55%", cy: "50%", outerRadius: 120, 
                                            // labelLine={true}
                                            // label={renderOutsideLabel}
                                            onClick: (d) => {
                                                const n = (d && d.name);
                                                if (!n)
                                                    return;
                                                if (pieMode === 'Disposition') {
                                                    setSelectedDisposition((prev) => (prev === n ? 'All Dispositions' : n));
                                                }
                                                else {
                                                    setSelectedAction((prev) => (prev === n ? 'All Actions' : n));
                                                }
                                            }, children: combinedPieData.map((s, index, arr) => {
                                                const color = arr.length <= NICE_CATEGORICAL.length
                                                    ? NICE_CATEGORICAL[index]
                                                    : `hsl(${Math.round((index * 360) / Math.max(arr.length, 1))}, 62%, 54%)`;
                                                return _jsx(Cell, { fill: color }, `sum-${s.name}`);
                                            }) }), _jsx(Tooltip, {}), _jsx(Legend, { layout: "horizontal", align: "left", verticalAlign: "top", wrapperStyle: { fontSize: 12, color: 'var(--muted)', whiteSpace: 'normal', width: "auto", right: -25 } })] }) })] }), _jsxs("div", { style: { background: 'var(--panel)', border: '1px solid var(--border)', padding: 20, borderRadius: 8, minHeight: 280 }, children: [_jsxs("div", { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' }, children: [_jsx("h3", { children: "Bugs by Engineer" }), engineer !== 'All Engineers' && (_jsx("button", { className: "button", onClick: () => setEngineer('All Engineers'), children: "Clear" }))] }), _jsx(ResponsiveContainer, { width: "100%", height: 300, children: _jsxs(BarChart, { data: engineerBarData, layout: "vertical", margin: { left: 8 }, children: [_jsx(CartesianGrid, { strokeDasharray: "3 3", stroke: "var(--border)" }), _jsx(XAxis, { type: "number", allowDecimals: false }), _jsx(YAxis, { dataKey: "name", type: "category", width: 140, tick: { fill: 'var(--text)', fontSize: 14 } }), _jsx(Tooltip, {}), _jsx(Bar, { dataKey: "value", name: "Number of bugs", fill: "#76B900", onClick: (_, index) => {
                                                const n = engineerBarData[index]?.name;
                                                if (!n)
                                                    return;
                                                setEngineer((prev) => (prev === n ? 'All Engineers' : n));
                                            } })] }) })] })] }), _jsxs("div", { className: "panel", style: { marginBottom: 16 }, children: [_jsx("h3", { children: "Open vs Closed Bugs Over Time" }), _jsx(ResponsiveContainer, { width: "100%", height: 300, children: _jsxs(LineChart, { data: timeSeriesData, children: [_jsx(CartesianGrid, { strokeDasharray: "3 3", stroke: "var(--border)" }), _jsx(XAxis, { dataKey: "date" }), _jsx(YAxis, { allowDecimals: false }), _jsx(Tooltip, {}), _jsx(Legend, {}), _jsx(Line, { type: "monotone", dataKey: "open", stroke: "#22c55e", dot: false, strokeWidth: 2 }), _jsx(Line, { type: "monotone", dataKey: "closed", stroke: "#ef4444", dot: false, strokeWidth: 2 }), _jsx(Brush, { dataKey: "date", height: 20, stroke: "var(--accent)" })] }) })] }), error && _jsxs("div", { style: { color: 'crimson' }, children: ["Error: ", error] }), !loading && !error && bugs.length === 0 && (_jsxs("div", { style: { padding: '40px', textAlign: 'center', background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 8, marginBottom: 16 }, children: [_jsx("h3", { style: { marginBottom: 8 }, children: "No bugs found" }), searchMode === 'module' ? (_jsxs(_Fragment, { children: [_jsxs("p", { style: { color: 'var(--muted)' }, children: ["Module \"", moduleName, "\" returned 0 bugs. Try a different module name."] }), _jsx("p", { style: { color: 'var(--muted)', fontSize: 12, marginTop: 16 }, children: "Example modules: \"NIM BP - Foundational RAG\"" })] })) : (_jsxs("p", { style: { color: 'var(--muted)' }, children: ["Saved Search ID \"", savedSearchId, "\" returned 0 bugs. Try a different search ID."] }))] })), _jsxs("table", { className: "table", cellPadding: 8, style: { borderCollapse: 'collapse', width: '100%' }, children: [_jsxs("thead", { children: [_jsxs("tr", { children: [_jsx("th", { align: "left", style: { width: 10, whiteSpace: 'nowrap' }, children: "Bug Id" }), _jsx("th", { align: "left", children: "Synopsis" }), _jsx("th", { align: "left", children: "Disposition" }), _jsx("th", { align: "left", children: "Priority" }), _jsx("th", { align: "left", children: "Engineer" }), _jsx("th", { align: "left", style: { width: 50, whiteSpace: 'nowrap' }, children: "Customer" }), _jsx("th", { align: "left", style: { width: 20, whiteSpace: 'nowrap' }, children: "Days Open" })] }), _jsxs("tr", { children: [_jsx("th", { align: "left", children: _jsx("input", { className: "input", style: { width: 60 }, placeholder: "Search", value: bugIdQuery, onChange: (e) => setBugIdQuery(e.target.value) }) }), _jsx("th", { align: "left", children: _jsx("input", { className: "input", style: { width: '100%' }, placeholder: "Search", value: synopsisQuery, onChange: (e) => setSynopsisQuery(e.target.value) }) }), _jsx("th", { align: "left", children: _jsx("select", { className: "select", value: dispFilter, onChange: (e) => setDispFilter(e.target.value), children: dispositionOptions.map((d) => (_jsx("option", { value: d, children: d }, d))) }) }), _jsx("th", { align: "left", children: _jsx("select", { className: "select", value: prioFilter, onChange: (e) => setPrioFilter(e.target.value), children: priorityOptions.map((p) => (_jsx("option", { value: p, children: p }, p))) }) }), _jsx("th", { align: "left", children: _jsx("select", { className: "select", value: engineerCol, onChange: (e) => setEngineerCol(e.target.value), children: engineerOptions.map((p) => (_jsx("option", { value: p, children: p }, p))) }) }), _jsx("th", { align: "left", children: _jsx("input", { className: "input", style: { width: 160 }, placeholder: "Search", value: customerQuery, onChange: (e) => setCustomerQuery(e.target.value) }) }), _jsxs("th", { align: "left", style: { display: 'flex', gap: 6, whiteSpace: 'nowrap' }, children: [_jsx("input", { className: "input number", style: { width: 10 }, placeholder: "Min", value: daysMin, onChange: (e) => setDaysMin(e.target.value) }), _jsx("input", { className: "input number", style: { width: 10 }, placeholder: "Max", value: daysMax, onChange: (e) => setDaysMax(e.target.value) })] })] })] }), _jsx("tbody", { children: tableRows.map((b) => (_jsxs("tr", { children: [_jsx("td", { style: { width: 20, whiteSpace: 'nowrap' }, children: _jsx("a", { href: `https://nvbugspro.nvidia.com/bug/${b.BugId}`, target: "_blank", rel: "noreferrer", children: b.BugId }) }), _jsx("td", { children: b.Synopsis }), _jsx("td", { children: b.Disposition }), _jsx("td", { children: b.BugPriority ?? '-' }), _jsx("td", { children: b.BugEngineerFullName || 'Unassigned' }), _jsx("td", { style: { width: 160, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }, children: b.CustomerAffectedName ?? '-' }), _jsx("td", { style: { width: 60, whiteSpace: 'nowrap' }, children: b.DaysOpen ?? '-' })] }, b.BugId))) })] })] }));
}
