import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import { Check, Copy, Download, FileCode2, FileText } from 'lucide-react';

interface ProjectFilesPayload {
  files: Record<string, string>;
  pdfBase64: string | null;
}

export function Cia3BundleView() {
  const [data, setData] = useState<ProjectFilesPayload | null>(null);
  const [selectedFile, setSelectedFile] = useState<string>('app.py');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/project-files')
      .then((res) => res.json())
      .then((payload: ProjectFilesPayload) => {
        setData(payload);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  async function handleDownloadZip() {
    if (!data) return;
    setDownloading(true);
    try {
      const zip = new JSZip();
      const folder = zip.folder('AI_Smart_Library_Assistant');
      if (folder) {
        for (const [name, content] of Object.entries(data.files)) {
          folder.file(name, content);
        }
        if (data.pdfBase64) {
          folder.file('project_report.pdf', data.pdfBase64, { base64: true });
        }
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'AI_Smart_Library_Assistant.zip';
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  }

  function handleDownloadPdf() {
    if (!data?.pdfBase64) return;
    const bytes = Uint8Array.from(atob(data.pdfBase64), (c) => c.charCodeAt(0));
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'project_report.pdf';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopyCode() {
    if (!data?.files[selectedFile]) return;
    await navigator.clipboard.writeText(data.files[selectedFile]);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
        Loading Python project source files and CIA-3 documentation...
      </div>
    );
  }

  const fileNames = data ? Object.keys(data.files) : [];
  const activeContent = data?.files[selectedFile] ?? '';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Python, Streamlit & CIA-3 Assignment Bundle
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Complete runnable Windows VS Code project folder with SQLite, Scikit-learn TF-IDF, automated unit tests, and PDF report.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {data?.pdfBase64 && (
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <FileText className="h-4 w-4" />
              <span>Download project_report.pdf</span>
            </button>
          )}
          <button
            type="button"
            disabled={downloading || !data}
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            <span>{downloading ? 'Preparing ZIP...' : 'Download Complete ZIP'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-4">
          <h3 className="px-2 pb-3 text-xs font-semibold text-slate-500">
            AI_Smart_Library_Assistant/
          </h3>
          <div className="space-y-1">
            {fileNames.map((name) => {
              const active = name === selectedFile;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => setSelectedFile(name)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                    active
                      ? 'bg-blue-50 font-medium text-blue-800'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <FileCode2 className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="truncate font-mono text-xs">{name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white lg:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <span className="font-mono text-xs font-semibold text-slate-800">
              {selectedFile}
            </span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy File</span>
                </>
              )}
            </button>
          </div>
          <pre className="max-h-[540px] overflow-auto p-5 font-mono text-xs leading-relaxed text-slate-800">
            {activeContent}
          </pre>
        </div>
      </div>
    </div>
  );
}
