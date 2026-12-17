import React, { useState, useMemo } from 'react';
import { Search } from 'lucide-react';

export default function DataTable({ columns, data = [], searchPlaceholder = 'Search...', emptyMessage = 'No records found.' }) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    if (!query.trim()) return data;
    const q = query.toLowerCase();
    return data.filter((row) =>
      columns.some((col) => {
        const val = typeof col.accessor === 'function' ? col.accessor(row) : row[col.accessor];
        return String(val ?? '').toLowerCase().includes(q);
      })
    );
  }, [data, query, columns]);

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
      <div className="p-3.5 sm:p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full h-10 pl-9 pr-3.5 text-xs font-medium bg-appBg border border-slate-200/70 rounded-xl text-slateDark placeholder-gray-400 focus:outline-none focus:border-brand"
          />
        </div>
        <span className="px-3 py-1 rounded-full bg-brandSoft text-brand text-[11px] font-bold self-start sm:self-auto">
          {filtered.length} of {data.length} records
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-appBg text-gray-500 text-[11px] uppercase font-bold tracking-wider border-b border-slate-100">
            <tr>
              {columns.map((col, idx) => (
                <th key={idx} className="px-4 py-3 whitespace-nowrap">
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-8 text-center text-xs text-gray-400">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              filtered.map((row, rIdx) => (
                <tr key={row.id || rIdx} className="hover:bg-brandSoft/30 transition-colors">
                  {columns.map((col, cIdx) => (
                    <td key={cIdx} className="px-4 py-3 whitespace-nowrap text-xs font-medium text-slateDark">
                      {col.render ? col.render(row, rIdx) : row[col.accessor]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
