/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const ENV_CHECKS = [
  { label: 'ОС', value: 'Linux 4.19.0-gvisor x86_64', status: 'Не Windows' },
  { label: 'CPU', value: '4 vCPU', status: 'Мало для сборки Gecko' },
  { label: 'ОЗУ', value: '4.0 GiB (Swap: 0B)', status: 'Недостаточно' },
  { label: 'Свободный диск', value: '378G', status: 'Достаточно' },
  { label: 'git / node / npm / bun / python3', value: '2.34.1 / v22.24.0 / 10.9.9 / 1.4.5 / 3.11.2', status: 'Установлено' },
  { label: 'rustc / cargo / MSVC / MozillaBuild', value: 'Не обнаружены', status: 'Отсутствуют' },
];

const DOC_FILES = [
  {
    path: 'docs/ARCHITECTURE.md',
    summary: 'Аудит среды, выбор GitHub Actions CI, стек Firefox + surfer, разделение с Rust, приватность/uBO, MAR-обновления и ограничения (Widevine, SmartScreen).',
  },
  {
    path: 'docs/ROADMAP.md',
    summary: 'Поэтапный план от Этапа 0 до v1.0 с критериями приёмки и вопросами для подтверждения перед переходом к MVP v0.1.',
  },
  {
    path: 'docs/REFERENCES_AUDIT.md',
    summary: 'Разбор всех 20 прикреплённых кадров: палитра, сетка, меню, страница обновлений, логика эффектов и дефект _backup в установщике референса.',
  },
];

const OPEN_QUESTIONS = [
  'Подтвердить стек (Mozilla Firefox + zen-browser/surfer + GitHub Actions CI для Windows x64).',
  'Указать, планируется ли также локальная сборка на вашем Windows ПК (CPU / ОЗУ / SSD / ОС).',
  'Выбрать режим uBlock Origin в policies.json: force_installed или normal_installed.',
  'Выбрать основу будущего установщика (Этап 4): Rust + Tauri/WebView2 или Rust + Slint/Win32.',
];

export default function App() {
  return (
    <div className="min-h-screen bg-[#080a0e] text-[#ecedf2] antialiased">
      <main className="mx-auto max-w-4xl px-6 py-14 sm:px-8">
        <header className="border-b border-white/10 pb-8">
          <p className="font-mono text-xs tracking-[0.22em] text-[#8e96a4] uppercase">
            Этап 0 · Технический аудит завершён
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-[0.14em] text-[#f3f4f6]">
            SUTEMI
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#a3aab8]">
            Этот экран — сводка результатов аудита перед началом Этапа 1 (MVP v0.1). Он не является
            макетом браузера: сам SUTEMI проектируется как полноценный форк Mozilla Firefox (Gecko)
            через zen-browser/surfer.
          </p>
        </header>

        <section className="mt-10">
          <h2 className="text-sm font-medium tracking-wide text-[#f3f4f6]">
            Проверка текущей среды сборки
          </h2>
          <p className="mt-2 text-sm text-[#a3aab8]">
            Полная локальная сборка Windows-версии Firefox в этом контейнере невозможна (Linux,
            4.0 GiB RAM, нет MSVC и MozillaBuild). Рекомендуемый путь —{' '}
            <span className="text-[#ecedf2]">GitHub Actions CI (windows-latest)</span> с sccache.
          </p>
          <div className="mt-4 divide-y divide-white/8 rounded-xl border border-white/10 bg-[#11141b]">
            {ENV_CHECKS.map((item) => (
              <div
                key={item.label}
                className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="text-[#a3aab8]">{item.label}</span>
                <div className="flex flex-wrap items-center gap-3 sm:justify-end">
                  <span className="font-mono text-xs text-[#ecedf2] tabular-nums">{item.value}</span>
                  <span className="text-xs text-[#8e96a4]">{item.status}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-sm font-medium tracking-wide text-[#f3f4f6]">
            Созданные документы Этапа 0
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {DOC_FILES.map((doc) => (
              <article
                key={doc.path}
                className="rounded-xl border border-white/10 bg-[#11141b] p-4"
              >
                <h3 className="font-mono text-xs text-[#f3f4f6]">{doc.path}</h3>
                <p className="mt-2 text-xs leading-relaxed text-[#a3aab8]">{doc.summary}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-sm font-medium tracking-wide text-[#f3f4f6]">
            Ожидает подтверждения перед Этапом 1
          </h2>
          <ol className="mt-4 space-y-2 rounded-xl border border-white/10 bg-[#11141b] p-5 text-sm text-[#a3aab8]">
            {OPEN_QUESTIONS.map((q, idx) => (
              <li key={q} className="flex gap-3">
                <span className="font-mono text-xs text-[#8e96a4] tabular-nums pt-0.5">
                  0{idx + 1}
                </span>
                <span>{q}</span>
              </li>
            ))}
          </ol>
        </section>
      </main>
    </div>
  );
}
