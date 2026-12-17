import * as XLSX from 'xlsx';
import api from './api';

export function parseExcelFilePreview(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const wb = XLSX.read(e.target.result, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
        resolve(rows);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = reject;
    reader.readAsArrayBuffer(file);
  });
}

export function downloadTemplateExcel(rows, filename) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template');
  XLSX.writeFile(wb, filename);
}

export async function uploadStudentsExcel(file) {
  const fd = new FormData();
  fd.append('file', file);
  const { data } = await api.post('/people/students/import', fd);
  return data;
}

export async function uploadMarksExcel(file, { subjectId, semester }) {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('subjectId', subjectId);
  fd.append('semester', semester);
  const { data } = await api.post('/academics/marks/import', fd);
  return data;
}

export async function downloadBackendExcel(endpoint, filename) {
  const response = await api.get(endpoint, { responseType: 'blob' });
  const url = URL.createObjectURL(new Blob([response.data]));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
