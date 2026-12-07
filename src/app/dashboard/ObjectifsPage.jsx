'use client';

/* Page « Objectifs » : la semaine en cours (objectifs réglables, jours actifs), la série
   et le palier de score, dans le même langage que « Fiches et cours » et « Progression ». */

const OB_HEX = '#059669';
const OB_RGB = '5,150,105';
const tint = (rgb, a) => `linear-gradient(rgba(${rgb},${a}),rgba(${rgb},${a})), hsl(0 0% 95%)`;
const fmtMin = (m) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 > 0 ? ` ${String(m % 60).padStart(2, '0')}` : ''}` : `${m} min`);
const note20 = (pct) => String(Math.round(pct * 2) / 10).replace('.', ',');

const Icon = ({ d, size = 18, sw = 2 }) => (
  <svg width={size} height={size} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={sw} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>
);
const I = {
  bolt: 'm3.75 13.5 10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75Z',
  clock: 'M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  cal: 'M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5',
  check: 'm4.5 12.75 6 6 9-13.5',
  pen: 'm16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Z',
  flame: 'M15.362 5.214A8.252 8.252 0 0 1 12 21 8.25 8.25 0 0 1 6.038 7.047 8.287 8.287 0 0 0 9 9.601a8.983 8.983 0 0 1 3.361-6.867 8.21 8.21 0 0 0 3 2.48Z M12 18a3.75 3.75 0 0 0 .495-7.468 5.99 5.99 0 0 0-1.925 3.547 5.975 5.975 0 0 1-2.133-1.001A3.75 3.75 0 0 0 12 18Z',
  target: 'M9 12.75 11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 0 1-1.043 3.296 3.745 3.745 0 0 1-3.296 1.043A3.745 3.745 0 0 1 12 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 0 1-3.296-1.043 3.745 3.745 0 0 1-1.043-3.296A3.745 3.745 0 0 1 3 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 0 1 1.043-3.296 3.746 3.746 0 0 1 3.296-1.043A3.746 3.746 0 0 1 12 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 0 1 3.296 1.043 3.746 3.746 0 0 1 1.043 3.296A3.745 3.745 0 0 1 21 12Z',
};

export default function ObjectifsPage({
  data, streak = 0, goals: target, editing, onEdit, onCancelEdit, draft, setDraft, onSave, saving, onStart,
}) {
  const record = Math.max(data.bestStreak || 0, streak);
  const weekMins = Math.round((data.thisWeekTime || 0) / 60);
  const lastWeekMins = Math.round((data.lastWeekTime || 0) / 60);
  const days = data.thisWeekDays || [];
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const weekLabel = days.length
    ? `Semaine du ${days[0].date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} au ${days[6].date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`
    : 'Semaine en cours';

  const goals = [
    { key: 'sessions', label: 'Sessions', rgb: '79,70,229', icon: I.bolt, value: data.thisWeekSessions || 0, target: target.sessions, show: (v) => `${v}`, min: 1, max: 50, step: 1 },
    { key: 'timeMin', label: 'Temps d’étude', rgb: '217,119,6', icon: I.clock, value: weekMins, target: target.timeMin, show: fmtMin, min: 30, max: 600, step: 30 },
    { key: 'days', label: 'Jours actifs', rgb: OB_RGB, icon: I.cal, value: data.thisWeekActiveDays || 0, target: target.days, show: (v) => `${v}`, min: 1, max: 7, step: 1 },
  ].map((g) => ({ ...g, pct: Math.min(100, Math.round((g.value / Math.max(1, g.target)) * 100)) }));
  const weekPct = Math.round(goals.reduce((a, g) => a + g.pct, 0) / goals.length);
  const allDone = goals.every((g) => g.pct >= 100);
  const scorePct = Math.min(100, Math.round((data.overallAvg / Math.max(1, data.targetScore)) * 100));

  return (
    <div className="max-w-[1000px] mx-auto flex flex-col gap-[22px] text-[#0d0d0d]">
      {/* En-tête */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <p className="text-[13px] font-medium text-[#6b6b73] m-0">{weekLabel}</p>
          <h1 className="font-jakarta text-[30px] md:text-[40px] font-extrabold tracking-[-0.035em] leading-tight m-0">Tes <span style={{ color: OB_HEX }}>objectifs</span></h1>
        </div>
        {streak > 0 && (
          <span className="h-11 px-4 rounded-full inline-flex items-center gap-2 text-sm font-bold bg-white" style={{ color: '#b45309', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.08)' }}>
            <Icon d={I.flame} size={17} /> {streak} jour{streak > 1 ? 's' : ''} d&rsquo;affil&eacute;e
          </span>
        )}
      </div>

      {!data.hasAnySessions ? (
        <section className="rounded-[28px] sm:rounded-[32px] px-6 py-12 text-center flex flex-col items-center gap-3" style={{ background: tint(OB_RGB, 0.10), boxShadow: `inset 0 0 0 1px rgba(${OB_RGB},.12)` }}>
          <h2 className="m-0 font-jakarta text-[26px] font-extrabold tracking-[-0.03em]">Ta semaine commence ici</h2>
          <p className="m-0 text-sm text-[#45454d] max-w-sm">Fais une premi&egrave;re session : tes objectifs de la semaine se rempliront au fil de tes QCM.</p>
          <button type="button" onClick={onStart} className="mt-2 h-11 px-5 rounded-full bg-[#141414] text-white text-sm font-bold hover:bg-black/80">Commencer un QCM</button>
        </section>
      ) : (
        <>
          {/* La semaine : avancement global, trois objectifs, les jours */}
          <section aria-labelledby="ob-semaine" className="rounded-[28px] sm:rounded-[32px] px-5 pt-6 pb-5 sm:px-9 sm:pt-8 sm:pb-8 flex flex-col gap-6"
            style={{ background: tint(OB_RGB, 0.10), boxShadow: `inset 0 0 0 1px rgba(${OB_RGB},.12)` }}>
            <div className="flex flex-wrap items-end justify-between gap-5">
              <div className="flex flex-col gap-3 min-w-0">
                <p className="m-0 inline-flex items-center gap-2.5 text-[13px] font-bold">
                  <span className="w-[30px] h-[30px] rounded-[9px] grid place-items-center text-white" style={{ background: OB_HEX }}><Icon d={I.target} size={16} /></span>
                  Cette semaine
                </p>
                <h2 id="ob-semaine" className="m-0 font-jakarta text-[28px] sm:text-[36px] font-extrabold tracking-[-0.035em] leading-[1.1]">
                  {allDone ? <>Semaine <span style={{ color: OB_HEX }}>valid&eacute;e</span> ✓</> : <><span style={{ color: OB_HEX }}>{weekPct} %</span> de tes objectifs</>}
                </h2>
                <div className="flex items-center gap-3 text-sm text-[#45454d]">
                  <span className="w-[160px] h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(0,0,0,.08)' }}>
                    <span className="block h-1.5 rounded-full" style={{ width: `${weekPct}%`, background: OB_HEX }} />
                  </span>
                  <span>{goals.filter((g) => g.pct >= 100).length} sur 3 atteints</span>
                </div>
              </div>
              {!editing ? (
                <button type="button" onClick={onEdit} className="h-10 px-4 rounded-full bg-white/80 hover:bg-white text-[13px] font-bold inline-flex items-center gap-2" style={{ boxShadow: `inset 0 0 0 1px rgba(${OB_RGB},.2)` }}>
                  <Icon d={I.pen} size={14} /> Modifier mes objectifs
                </button>
              ) : (
                <div className="flex gap-2">
                  <button type="button" onClick={onCancelEdit} className="h-10 px-4 rounded-full bg-white/80 hover:bg-white text-[13px] font-bold">Annuler</button>
                  <button type="button" onClick={onSave} disabled={saving} className="h-10 px-4 rounded-full bg-[#141414] text-white text-[13px] font-bold hover:bg-black/80 disabled:opacity-60">{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {goals.map((g) => {
                const done = g.pct >= 100;
                return (
                  <div key={g.key} className="rounded-[20px] bg-white/75 px-4 py-4 flex flex-col gap-3" style={{ boxShadow: `inset 0 0 0 1px rgba(${g.rgb},.14)` }}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-[13px] font-bold">
                        <span className="w-8 h-8 rounded-[10px] grid place-items-center text-white" style={{ background: `rgb(${g.rgb})` }}><Icon d={g.icon} size={15} /></span>
                        {g.label}
                      </span>
                      {done && !editing && <span className="w-6 h-6 rounded-full grid place-items-center text-white" style={{ background: '#16a34a' }}><Icon d={I.check} size={13} sw={3} /></span>}
                    </div>
                    {editing ? (
                      <div className="flex items-center justify-between gap-2">
                        <button type="button" aria-label={`Moins de ${g.label}`} onClick={() => setDraft((d) => ({ ...d, [g.key]: Math.max(g.min, (d[g.key] || g.min) - g.step) }))}
                          className="w-10 h-10 rounded-full bg-white text-lg font-bold hover:brightness-95" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.1)' }}>&minus;</button>
                        <span className="font-jakarta text-[22px] font-extrabold tabular-nums">{g.show(draft[g.key])}<span className="text-[12px] font-semibold text-[#8a8a93]"> /sem.</span></span>
                        <button type="button" aria-label={`Plus de ${g.label}`} onClick={() => setDraft((d) => ({ ...d, [g.key]: Math.min(g.max, (d[g.key] || g.min) + g.step) }))}
                          className="w-10 h-10 rounded-full bg-white text-lg font-bold hover:brightness-95" style={{ boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.1)' }}>+</button>
                      </div>
                    ) : (
                      <>
                        <p className="m-0 font-jakarta font-extrabold tracking-[-0.02em] leading-none">
                          <span className="text-[30px]" style={{ color: done ? '#15803d' : '#0d0d0d' }}>{g.show(g.value)}</span>
                          <span className="text-[14px] text-[#8a8a93]"> / {g.show(g.target)}</span>
                        </p>
                        <span className="block h-2 rounded-full overflow-hidden" style={{ background: 'rgba(0,0,0,.07)' }}>
                          <span className="block h-2 rounded-full transition-[width] duration-500" style={{ width: `${g.pct}%`, background: done ? '#16a34a' : `rgb(${g.rgb})` }} />
                        </span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Les 7 jours de la semaine */}
            {days.length === 7 && (
              <div className="rounded-[20px] bg-white/60 px-3 py-3 sm:px-4 grid grid-cols-7 gap-1.5 sm:gap-3" aria-label="Tes jours d’entraînement cette semaine">
                {days.map((d) => {
                  const on = d.count > 0;
                  const isToday = d.key === todayKey;
                  const future = d.key > todayKey;
                  return (
                    <div key={d.key} className="flex flex-col items-center gap-1.5">
                      <span className={`text-[11.5px] font-bold ${isToday ? '' : 'text-[#6b6b73]'}`} style={isToday ? { color: OB_HEX } : undefined}>{d.label}</span>
                      <span className="w-9 h-9 sm:w-11 sm:h-11 rounded-full grid place-items-center text-[13px] font-extrabold"
                        title={on ? `${d.count} session${d.count > 1 ? 's' : ''}` : 'Pas de session'}
                        style={on ? { background: OB_HEX, color: '#fff' }
                          : { background: future ? 'transparent' : '#fff', color: '#b0b0b8', boxShadow: isToday ? `inset 0 0 0 2px ${OB_HEX}` : 'inset 0 0 0 1px rgba(0,0,0,.08)', borderStyle: future ? 'dashed' : undefined }}>
                        {on ? d.count : d.date.getDate()}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Série et palier de score */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-[18px]">
            <section className="rounded-[24px] px-5 py-5 sm:px-6 flex items-center gap-5" style={{ background: tint('217,119,6', 0.10), boxShadow: 'inset 0 0 0 1px rgba(217,119,6,.14)' }}>
              <span className="w-[72px] h-[72px] shrink-0 rounded-[22px] grid place-items-center text-white" style={{ background: '#d97706' }}><Icon d={I.flame} size={34} sw={1.8} /></span>
              <div className="min-w-0">
                <p className="m-0 text-[13px] font-bold">Ta s&eacute;rie</p>
                <p className="m-0 font-jakarta font-extrabold tracking-[-0.03em] leading-tight"><span className="text-[34px]">{streak}</span><span className="text-[16px] text-[#6b6b73]"> jour{streak > 1 ? 's' : ''} d&rsquo;affil&eacute;e</span></p>
                <p className="m-0 text-[13px] text-[#45454d]">Record : <strong className="text-[#0d0d0d]">{record} jour{record > 1 ? 's' : ''}</strong> · une session par jour suffit.</p>
              </div>
            </section>
            <section className="rounded-[24px] px-5 py-5 sm:px-6 flex flex-col gap-3" style={{ background: tint('47,111,237', 0.10), boxShadow: 'inset 0 0 0 1px rgba(47,111,237,.14)' }}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="m-0 text-[13px] font-bold">Ton prochain palier</p>
                <p className="m-0 text-[13px] text-[#45454d]">{lastWeekMins > 0 ? (weekMins >= lastWeekMins ? `+${fmtMin(weekMins - lastWeekMins)} de travail vs sem. dernière` : `${fmtMin(lastWeekMins)} la semaine dernière`) : ''}</p>
              </div>
              <p className="m-0 font-jakarta font-extrabold tracking-[-0.03em] leading-none">
                <span className="text-[34px]" style={{ color: '#2f6fed' }}>{note20(data.overallAvg)}</span>
                <span className="text-[16px] text-[#6b6b73]"> &rarr; {note20(data.targetScore)} /20</span>
              </p>
              <span className="block h-2 rounded-full overflow-hidden" style={{ background: 'rgba(0,0,0,.07)' }}>
                <span className="block h-2 rounded-full" style={{ width: `${scorePct}%`, background: data.overallAvg >= data.targetScore ? '#16a34a' : '#2f6fed' }} />
              </span>
              <p className="m-0 text-[13px] text-[#45454d]">Ta moyenne est de {data.overallAvg} %. Atteins {data.targetScore} % pour d&eacute;bloquer le palier suivant.</p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
