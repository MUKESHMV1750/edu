import React, { useRef, useState } from 'react';
import { FileSpreadsheet, Upload, Download, CheckCircle2, AlertCircle } from 'lucide-react';
import { parseExcelFilePreview, downloadTemplateExcel } from '../services/excelService';

export default function ExcelImport({
  title = 'Excel Import',
  subtitle = 'Upload .xlsx / .xls / .csv file',
  templateRows = [],
  templateFilename = 'template.xlsx',
  onUpload,
  extraControls = null,
}) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  const handleFileChange = async (e) => {
    const selected = e.target.files?.[0];
    setResult(null);
    setError('');
    if (!selected) return;
    setFile(selected);
    try {
      const rows = await parseExcelFilePreview(selected);
      setPreview(rows.slice(0, 5));
    } catch {
      setError('Unable to parse Excel file preview.');
    }
  };

  const handleSubmit = async () => {
    if (!file) return setError('Please select an Excel file first.');
    setUploading(true);
    setError('');
    try {
      const res = await onUpload(file);
      setResult(res);
      setFile(null);
      setPreview([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      const msg = err.response?.data?.error || 'Import failed';
      const details = err.response?.data?.details;
      setError(details ? `${msg}: ${details}` : msg);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-card space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-500 flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-extrabold text-sm text-slateDark">{title}</h3>
            <p className="text-xs text-gray-400">{subtitle}</p>
          </div>
        </div>
        {templateRows.length > 0 && (
          <button
            type="button"
            onClick={() => downloadTemplateExcel(templateRows, templateFilename)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-brandSoft text-brand text-xs font-bold hover:bg-brand hover:text-white transition"
          >
            <Download className="w-3.5 h-3.5" />
            Download Template
          </button>
        )}
      </div>

      {extraControls}

      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleFileChange}
          className="block w-full max-w-full min-w-0 text-xs text-gray-500 file:mr-3 file:py-2 file:px-3.5 file:rounded-full file:border-0 file:text-xs file:font-bold file:bg-brandSoft file:text-brand hover:file:bg-brand hover:file:text-white"
        />
        <button
          type="button"
          disabled={!file || uploading}
          onClick={handleSubmit}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-brand hover:bg-brandDark text-white text-xs font-bold shadow-fab disabled:opacity-50 shrink-0 transition"
        >
          <Upload className="w-4 h-4" />
          {uploading ? 'Importing...' : 'Validate & Import'}
        </button>
      </div>

      {preview.length > 0 && (
        <div className="overflow-x-auto border border-slate-100 rounded-2xl">
          <p className="px-3.5 py-2 bg-appBg text-[11px] font-bold text-gray-500 border-b border-slate-100">
            Preview (First {preview.length} rows)
          </p>
          <table className="w-full text-xs">
            <thead className="bg-appBg">
              <tr>
                {Object.keys(preview[0]).map((k) => (
                  <th key={k} className="px-3 py-2 text-left font-bold text-slateDark">{k}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {preview.map((row, idx) => (
                <tr key={idx}>
                  {Object.values(row).map((val, i) => (
                    <td key={i} className="px-3 py-2 text-gray-600">{String(val)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 p-3 rounded-2xl bg-rose-50 text-rose-600 text-xs font-bold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs space-y-1">
          <div className="flex items-center gap-2 font-bold">
            <CheckCircle2 className="w-4 h-4" />
            <span>
              Import complete: {result.imported ?? result.updated ?? 0} imported
              {result.updated !== undefined && result.imported !== undefined ? `, ${result.updated} updated` : ''}
            </span>
          </div>
          {result.errors?.length > 0 && (
            <ul className="list-disc pl-5 text-amber-700 font-medium">
              {result.errors.map((e, i) => <li key={i}>{e}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
