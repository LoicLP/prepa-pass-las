'use client';

import Link from 'next/link';
import DailyQcmMeter from '@/components/ui/DailyQcmMeter';

/* ============================================================
   ACCUEIL DU TABLEAU DE BORD — simple et droit au but :
   1. le salut et le compte à rebours ;
   2. au plus un bandeau (essai, faculté…) ;
   3. UNE recommandation « À faire maintenant » (+ la session en cours) ;
   4. les quatre accès.
   Style repris du header du site : capsules grises teintées d'une seule couleur
   d'accent, liseré de la même teinte, bouton noir en pilule.
   ============================================================ */

const ACCENT = '#4f46e5';
const ACCENT_RGB = '79,70,229';
const tint = (rgb, a) => `linear-gradient(rgba(${rgb},${a}), rgba(${rgb},${a})), hsl(0 0% 95%)`;
const ring = (rgb, a = 0.12) => `inset 0 0 0 1px rgba(${rgb},${a})`;

const ARROW = 'M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3';
const TILES = [
  { id: 'qcm', title: 'Entraînement QCM', rgb: '79,70,229', d: 'M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z' },
  { id: 'fiches', title: 'Fiches et cours disponibles', rgb: '124,58,237', d: 'M12 6.04A9 9 0 0 0 6 3.75c-1.05 0-2.06.18-3 .51v14.25A9 9 0 0 1 6 18c2.3 0 4.4.87 6 2.3m0-14.26a9 9 0 0 1 6-2.29c1.05 0 2.06.18 3 .51v14.25A9 9 0 0 0 18 18a9 9 0 0 0-6 2.3m0-14.26v14.26' },
  { id: 'mescours', title: 'Mes cours', rgb: '5,150,105', d: 'M19.5 14.25v-2.63a3.38 3.38 0 0 0-3.38-3.37h-1.5a1.13 1.13 0 0 1-1.12-1.13v-1.5a3.38 3.38 0 0 0-3.38-3.37H8.25m6.75 12-3-3m0 0-3 3m3-3v6M10.5 2.25H5.63c-.62 0-1.13.5-1.13 1.13v17.25c0 .62.5 1.12 1.13 1.12h12.75c.62 0 1.12-.5 1.12-1.12V11.25a9 9 0 0 0-9-9Z' },
  { id: 'examen', title: 'Examen blanc', rgb: '225,29,72', d: 'M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z' },
];

function Svg({ d, size = 18, sw = 2, ...rest }) {
  return <svg width={size} height={size} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={sw} aria-hidden="true" {...rest}><path strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>;
}
const Owl = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 9 Q5 4 8 3 L9 6 Q12 5 15 6 L16 3 Q19 4 19 9 V16 Q19 21 12 21 Q5 21 5 16 Z" /><circle cx="9.5" cy="11" r="2" /><circle cx="14.5" cy="11" r="2" /></svg>
);

export default function HomeOverview({
  hello = 'Bonjour', firstName, facLabel, onEditFac,
  days, examDateLabel, onEditDate,
  premiumLink = false,
  dailyQcm = null,    // questions de QCM utilisées aujourd'hui (plan gratuit), sinon null
  notice = null,      // { text, sub?, ctaLabel, href?, onClick?, onDismiss? }
  rec,                // { title, titleEnd?, text, cta, onCta, big, bigLabel }
  resume = null,      // { label, done, total, onResume, onDismiss }
  tileSubs = {},      // sous-titres des tuiles, par id
  onTile,             // (id) => void
}) {
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const capsule = { background: tint(ACCENT_RGB, 0.1), boxShadow: ring(ACCENT_RGB) };
  const pill = 'inline-flex items-center gap-2.5 h-12 px-[22px] rounded-full bg-[#141414] text-white text-[15px] font-bold hover:bg-black/80 transition-colors';

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-5 md:gap-[22px] md:pt-6 text-[#0d0d0d]">
      {/* En-tête */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex flex-col gap-1.5">
          <p className="text-[13px] font-medium text-[#6b6b73] first-letter:uppercase">
            {today}
            {facLabel
              ? <> · <button onClick={onEditFac} className="hover:text-[#0d0d0d] transition-colors">{facLabel}</button></>
              : <> · <button onClick={onEditFac} className="font-bold text-[#0d0d0d] hover:opacity-70">Renseigner ma facult&eacute;</button></>}
          </p>
          <h1 className="font-jakarta text-[32px] md:text-[40px] font-extrabold tracking-[-0.035em] leading-tight">
            {hello}{firstName ? <> <span style={{ color: ACCENT }}>{firstName}</span></> : ''}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {premiumLink && <Link href="/tarifs" className="hidden md:inline-flex items-center h-11 px-4 rounded-full bg-[#141414] text-white text-[0.95rem] font-bold hover:bg-black/80 transition-colors">Devenir premium</Link>}
          <button
            onClick={onEditDate}
            aria-label={days != null ? 'Modifier ma date de concours' : 'Renseigner ma date de concours'}
            className="flex items-center gap-3 h-14 pl-2 pr-5 rounded-full hover:opacity-80 transition-opacity"
            style={capsule}
          >
            {days != null ? (
              <>
                <span className="h-10 px-3 rounded-xl grid place-items-center font-jakarta text-[17px] font-extrabold text-white" style={{ background: ACCENT }}>{days === 0 ? 'Jour J' : `J-${days}`}</span>
                <span className="text-sm font-bold whitespace-nowrap">{days === 0 ? 'Bon concours !' : 'avant le concours'} <span className="font-medium text-[#6b6b73]">· {examDateLabel}</span></span>
              </>
            ) : (
              <span className="pl-3 text-sm font-bold">Fixer ma date de concours</span>
            )}
          </button>
        </div>
      </div>

      {/* Compteur des QCM du jour (plan gratuit) */}
      {dailyQcm != null && <DailyQcmMeter used={dailyQcm} />}

      {/* Un seul bandeau, le plus utile */}
      {notice && (
        <div className="flex flex-wrap items-center gap-3 rounded-[20px] pl-4 pr-2.5 py-2.5" style={capsule}>
          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: ACCENT }} aria-hidden="true" />
          <span className="flex-[1_1_240px] min-w-0 text-sm text-[#45454d]">
            <strong className="text-[#0d0d0d]">{notice.text}</strong>{notice.sub ? <span> · {notice.sub}</span> : null}
          </span>
          {notice.href
            ? <Link href={notice.href} className="h-10 px-4 rounded-full bg-[#141414] text-white text-[13px] font-bold grid place-items-center hover:bg-black/80 transition-colors">{notice.ctaLabel}</Link>
            : <button onClick={notice.onClick} className="h-10 px-4 rounded-full bg-[#141414] text-white text-[13px] font-bold hover:bg-black/80 transition-colors">{notice.ctaLabel}</button>}
          {notice.onDismiss && (
            <button onClick={notice.onDismiss} aria-label="Fermer" className="w-10 h-10 grid place-items-center rounded-full text-[#6b6b73] hover:text-[#0d0d0d] hover:bg-black/5"><Svg d="M6 18 18 6M6 6l12 12" size={15} /></button>
          )}
        </div>
      )}

      {/* À faire maintenant */}
      <section aria-labelledby="home-now" className="rounded-[32px] overflow-hidden" style={capsule}>
        <div className="px-6 py-7 md:px-10 md:py-9 flex flex-wrap items-center justify-between gap-8">
          <div className="flex-[1_1_380px] min-w-0 flex flex-col gap-3.5">
            <p className="inline-flex items-center gap-2.5 text-[13px] font-bold">
              <span className="w-[30px] h-[30px] rounded-[9px] grid place-items-center text-white" style={{ background: ACCENT }}><Owl /></span>
              &Agrave; faire maintenant
            </p>
            <h2 id="home-now" className="font-jakarta text-[28px] md:text-[36px] font-extrabold tracking-[-0.035em] leading-[1.1]">
              {rec.title}{rec.titleEnd ? <> <span style={{ color: ACCENT }}>{rec.titleEnd}</span></> : null}
            </h2>
            <p className="max-w-[470px] text-[15.5px] leading-relaxed text-[#45454d]">{rec.text}</p>
            <p className="sm:hidden self-start inline-flex items-baseline gap-1.5 rounded-full bg-white px-3 py-1.5 text-[13px] text-[#6b6b73]"><strong className="font-jakarta text-base font-extrabold" style={{ color: ACCENT }}>{rec.big}</strong>{rec.bigLabel}</p>
            <div className="flex flex-wrap items-center gap-[18px] mt-1.5">
              <button onClick={rec.onCta} className={pill}>{rec.cta}<Svg d={ARROW} size={16} sw={2.5} /></button>
            </div>
          </div>
          <div className="hidden sm:flex w-[150px] h-[150px] md:w-[168px] md:h-[168px] shrink-0 rounded-full bg-white flex-col items-center justify-center gap-1 shadow-[0_1px_0_rgba(0,0,0,.04),0_20px_40px_-26px_rgba(0,0,0,.35)]">
            <span className="font-jakarta text-[48px] md:text-[56px] font-extrabold leading-none tracking-[-0.04em]" style={{ color: ACCENT }}>{rec.big}</span>
            <span className="max-w-[110px] text-center text-[12.5px] font-semibold leading-tight text-[#6b6b73]">{rec.bigLabel}</span>
          </div>
        </div>
        {resume && (
          <div className="px-6 md:px-10 py-3 flex flex-wrap items-center gap-3.5" style={{ borderTop: `1px solid rgba(${ACCENT_RGB},.14)` }}>
            <span className="flex-[1_1_240px] min-w-0 flex items-center gap-3 text-sm text-[#45454d]">
              <span className="w-16 h-1.5 rounded-full bg-black/[0.08] overflow-hidden shrink-0" aria-hidden="true">
                <span className="block h-full rounded-full" style={{ background: ACCENT, width: `${Math.round((resume.done / Math.max(1, resume.total)) * 100)}%` }} />
              </span>
              <span className="truncate"><strong className="text-[#0d0d0d]">Session en cours</strong> · {resume.label}, {resume.done} sur {resume.total}</span>
            </span>
            <button onClick={resume.onResume} className="h-10 inline-flex items-center gap-1.5 text-sm font-bold hover:opacity-70 transition-opacity">Reprendre<Svg d={ARROW} size={14} sw={2.5} /></button>
            <button onClick={resume.onDismiss} aria-label="Abandonner la session" className="w-10 h-10 grid place-items-center rounded-full text-[#6b6b73] hover:text-[#0d0d0d] hover:bg-black/5"><Svg d="M6 18 18 6M6 6l12 12" size={14} /></button>
          </div>
        )}
      </section>

      {/* Les quatre accès */}
      <nav aria-label="Accès rapides" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {TILES.map((t) => (
          <button
            key={t.id}
            onClick={() => onTile(t.id)}
            className="group text-left rounded-[24px] p-4 md:p-5 flex flex-col gap-5 md:gap-6 transition-transform duration-200 hover:-translate-y-0.5"
            style={{ background: tint(t.rgb, 0.06), boxShadow: ring(t.rgb, 0.1) }}
          >
            <span className="flex items-center justify-between">
              <span className="w-[42px] h-[42px] rounded-xl grid place-items-center text-white" style={{ background: `rgb(${t.rgb})` }}><Svg d={t.d} size={21} sw={1.9} /></span>
              <span className="transition-transform duration-200 group-hover:translate-x-[3px]"><Svg d={ARROW} size={18} sw={2.2} /></span>
            </span>
            <span className="flex flex-col gap-0.5">
              <span className="font-jakarta text-[15px] md:text-[17px] font-extrabold tracking-[-0.01em] leading-snug">{t.title}</span>
              <span className="text-[12.5px] md:text-[13px] text-[#6b6b73]">{tileSubs[t.id]}</span>
            </span>
          </button>
        ))}
      </nav>

      <Link href="/contact" className="hidden md:block self-center text-[13px] text-[#6b6b73] hover:text-[#0d0d0d] transition-colors">
        Un bug ou une suggestion ? <span className="font-bold text-[#0d0d0d]">Signale-le</span>
      </Link>
    </div>
  );
}
