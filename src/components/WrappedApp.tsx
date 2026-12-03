"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { ArrowDown, ArrowLeft, ArrowRight, Copy, Download, FileText, Link2, Maximize2, MessageCircle, Minimize2, Moon, Share2, Sparkles, Trophy, Upload, Users, Zap } from "lucide-react";
import { calculateStats, MONTHS } from "@/lib/analytics";
import { parseWhatsAppTextDetailed, type ParseResult } from "@/lib/parser";
import type { ChatMessage, ChatStats } from "@/types/chat";

const palettes = [
  "from-[#d5ff00] via-[#b6f000] to-[#80b900]",
  "from-[#ff4f9a] via-[#f72585] to-[#8b1ee8]",
  "from-[#7b2cff] via-[#4b19a8] to-[#17103e]",
  "from-[#00d5a4] via-[#00a887] to-[#075e50]",
  "from-[#ffb000] via-[#ff6b00] to-[#b32900]",
  "from-[#00b9ff] via-[#246bfe] to-[#171c74]"
];

function formatNumber(value: number) { return new Intl.NumberFormat("pt-BR").format(value); }
function formatDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "long" });
}
function formatDuration(hours: number) {
  if (!Number.isFinite(hours) || hours <= 0) return "—";
  if (hours < 24) return `${Math.round(hours)} horas`;
  return `${Math.floor(hours/24)} dias`;
}

export default function WrappedApp({ shareId }: { shareId?: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [fileName, setFileName] = useState("");
  const [groupName, setGroupName] = useState("");
  const [year, setYear] = useState(new Date().getFullYear());
  const [slide, setSlide] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<ParseResult | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [sharedStats, setSharedStats] = useState<ChatStats | null>(null);
  const [shareLoading, setShareLoading] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [presentationMode, setPresentationMode] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);

  const years = useMemo(() => [...new Set(messages.map(m=>m.timestamp.getFullYear()))].sort((a,b)=>b-a), [messages]);
  const stats: ChatStats | null = useMemo(() => sharedStats ?? (messages.length && confirmed ? calculateStats(messages, year, groupName) : null), [sharedStats, messages, year, groupName, confirmed]);
  const totalSlides = 17;
  const showRecap = slide === totalSlides - 1;

  async function handleFile(file?: File) {
    if (!file) return;
    setLoading(true); setError("");
    try {
      const raw = await file.text();
      const result = parseWhatsAppTextDetailed(raw);
      if (!result.messages.length) throw new Error("Não encontrei mensagens reconhecíveis. Exporte a conversa como TXT e tente novamente.");
      setPreview(result); setMessages(result.messages); setFileName(file.name); setConfirmed(false);
      const suggestedName = file.name.replace(/\.txt$/i, "").replace(/[-_]/g, " ").replace(/^(?:WhatsApp )?Chat (?:with\s+|[-–]\s*)/i, "").trim();
      setGroupName(/^(chat|whatsapp chat|conversa|conversation)$/i.test(suggestedName) ? "" : suggestedName);
      setYear(result.years[0]);
      setSlide(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível ler o arquivo.");
    } finally { setLoading(false); }
  }

  async function exportCard() {
    if (!cardRef.current) return;
    try {
      const dataUrl = await toPng(cardRef.current, { pixelRatio: 2, cacheBust: true });
      const link = document.createElement("a");
      link.download = `whatsapp-wrapped-${year}-slide-${slide+1}.png`;
      link.href = dataUrl; link.click();
    } catch { setError("Não foi possível gerar a imagem neste navegador."); }
  }

  async function shareCard() {
    if (!cardRef.current) return;
    try {
      const dataUrl = await toPng(cardRef.current, { pixelRatio: 2, cacheBust: true });
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], `whatsapp-wrapped-${year}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "WhatsApp Wrapped" });
      else await exportCard();
    } catch { await exportCard(); }
  }

  async function createShareLink() {
    if (!stats) return;
    setShareLoading(true); setError(""); setShareUrl("");
    try {
      const response = await fetch("/api/share", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(stats) });
      const result = await response.json() as { id?: string; error?: string };
      if (!response.ok || !result.id) throw new Error(result.error ?? "Não foi possível criar o link.");
      const url = `${window.location.origin}/r/${result.id}`;
      setShareUrl(url);
      try { await navigator.clipboard.writeText(url); } catch { /* Link remains available for manual copying. */ }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível criar o link.");
    } finally { setShareLoading(false); }
  }

  useEffect(() => {
    if (!shareId) return;
    let cancelled = false;
    fetch(`/api/share?id=${encodeURIComponent(shareId)}`, { cache: "no-store" })
      .then(async response => {
        const result = await response.json() as { stats?: ChatStats; error?: string };
        if (!response.ok || !result.stats) throw new Error(result.error ?? "Este link expirou ou não existe mais.");
        if (!cancelled) { setSharedStats(result.stats); setYear(result.stats.year); setGroupName(result.stats.groupName); }
      })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : "Não foi possível abrir o link."); });
    return () => { cancelled = true; };
  }, [shareId]);

  const next = () => setSlide(s=>Math.min(totalSlides-1,s+1));
  const prev = () => setSlide(s=>Math.max(0,s-1));
  useEffect(() => {
    if (!stats) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") next();
      if (event.key === "ArrowLeft") prev();
      if (event.key === "Escape") setPresentationMode(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [stats]);

  if (!stats) return (
    <main className="min-h-screen overflow-hidden bg-[#111] text-white">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-8">
        <header className="flex items-center gap-2 text-sm font-black tracking-tight"><span className="grid h-8 w-8 place-items-center rounded-full bg-[#d5ff00] text-black"><MessageCircle size={17}/></span> WHATSAPP <span className="text-[#d5ff00]">WRAPPED</span></header>
        <section className="grid flex-1 items-center gap-12 py-16 md:grid-cols-[1.05fr_.95fr]">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2 text-xs uppercase tracking-[.2em] text-white/65"><Sparkles size={14} className="text-[#d5ff00]"/> {shareId ? "Retrospectiva compartilhada" : "Sua retrospectiva começa aqui"}</div>
            {shareId && !error && <p className="mb-3 text-sm text-white/60">Carregando retrospectiva…</p>}
            <h1 className="max-w-3xl text-6xl font-black leading-[.88] tracking-[-.07em] sm:text-8xl">O ANO<br/><span className="text-[#d5ff00]">EM</span><br/>MENSAGENS.</h1>
            <p className="mt-8 max-w-lg text-lg leading-relaxed text-white/65">Descubra quem dominou o grupo, quando a conversa pegou fogo e os recordes que ninguém sabia que existiam.</p>
            <label className="mt-9 flex max-w-md cursor-pointer items-center justify-center gap-3 rounded-2xl bg-[#d5ff00] px-6 py-5 font-black text-black transition hover:scale-[1.02]">
              <Upload size={20}/>{loading ? "LENDO CONVERSA..." : "ENVIAR EXPORTAÇÃO DO WHATSAPP"}
              <input type="file" accept=".txt,text/plain" className="hidden" onChange={e=>handleFile(e.target.files?.[0])}/>
            </label>
            <p className="mt-3 text-xs text-white/40">Use Exportar conversa → Sem mídia. Seu arquivo é processado neste navegador.</p>
            {error && <p role="alert" className="mt-4 max-w-md rounded-xl border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-200">{error}</p>}
            {preview && <div className="mt-6 max-w-md rounded-2xl border border-white/15 bg-white/[.06] p-5">
              <h2 className="text-lg font-black">Prévia do arquivo</h2>
              <p className="mt-1 text-xs text-white/45">{fileName} · processado neste navegador</p>
              <label className="mt-4 block text-xs text-white/60">Nome do grupo
                <input aria-label="Nome do grupo" value={groupName} placeholder="Ex.: Amigos da faculdade" onChange={e=>{setGroupName(e.target.value);setError("");}} className="mt-1 w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[#d5ff00]" />
              </label>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><b className="text-[#d5ff00]">{formatNumber(preview.messages.length)}</b><div className="text-xs text-white/50">mensagens encontradas</div></div>
                <div><b className="text-[#d5ff00]">{preview.participantCount}</b><div className="text-xs text-white/50">participantes</div></div>
                <div><b className="text-[#d5ff00]">{preview.firstDate?.toLocaleDateString("pt-BR")} – {preview.lastDate?.toLocaleDateString("pt-BR")}</b><div className="text-xs text-white/50">período coberto</div></div>
                <div><b className="text-[#d5ff00]">{formatNumber(preview.ignoredLines + preview.invalidTimestamps)}</b><div className="text-xs text-white/50">linhas ignoradas/inválidas</div></div>
              </div>
              {preview.years.length > 0 && <label className="mt-4 block text-xs text-white/60">Ano da retrospectiva
                <select aria-label="Ano da retrospectiva" value={year} onChange={e=>setYear(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-white/15 bg-[#222] px-3 py-2 text-white">{preview.years.map(y=><option key={y} value={y}>{y}</option>)}</select>
              </label>}
              <button onClick={()=>groupName.trim() ? setConfirmed(true) : setError("Digite o nome do grupo para continuar.")} className="mt-4 w-full rounded-xl bg-[#d5ff00] px-4 py-3 font-black text-black">GERAR RETROSPECTIVA</button>
              {preview.invalidTimestamps > 0 && <p className="mt-3 text-xs text-amber-200">Algumas linhas tinham data ou horário inválido. Revise se o período parece incompleto.</p>}
            </div>}
          </div>
          <div className="relative mx-auto aspect-[.78] w-full max-w-sm rotate-3">
            <div className="absolute inset-0 rotate-[-9deg] rounded-[2rem] bg-[#ff4f9a] p-7 text-black shadow-2xl"><div className="text-xs font-black tracking-[.25em]">YOUR GROUP, UNFILTERED</div><div className="mt-16 text-6xl font-black leading-[.85] tracking-[-.08em]">2026<br/>WAS<br/>LOUD.</div><div className="absolute bottom-7 text-sm font-bold">MESSAGES. MEMORIES. CHAOS.</div></div>
            <div className="absolute inset-0 rounded-[2rem] bg-[#d5ff00] p-7 text-black shadow-2xl"><div className="text-xs font-black tracking-[.25em]">WHATSAPP WRAPPED</div><div className="mt-16 text-7xl font-black leading-[.82] tracking-[-.09em]">SEU<br/>GRUPO<br/>EM<br/>DADOS.</div><div className="absolute bottom-7 flex items-center gap-2 text-sm font-bold"><Zap size={17}/> APERTE O PLAY</div></div>
          </div>
        </section>
        <footer className="flex flex-wrap justify-between gap-2 border-t border-white/10 pt-5 text-xs text-white/35"><span>FEITO PARA OS GRUPOS QUE NUNCA PARAM.</span><span>SEUS DADOS NÃO SAEM DO NAVEGADOR.</span></footer>
      </div>
    </main>
  );

  const top = stats.topTalker;
  const peakHour = stats.messagesByHour.indexOf(Math.max(...stats.messagesByHour));
  const peakMonth = stats.busiestMonth;
  const peakMonthName = peakMonth ? new Intl.DateTimeFormat("pt-BR", { month: "long" }).format(new Date(stats.year, peakMonth.month, 1)) : null;
  const slides = [
    { kicker: "WHATSAPP WRAPPED", title: "A HISTÓRIA DO GRUPO", value: stats.groupName || "SEU GRUPO", sub: `Sua retrospectiva de ${stats.year} começa agora.`, color: palettes[0] },
    { kicker: "MUITO PAPO", title: "MENSAGENS. UMA POR UMA.", value: formatNumber(stats.totalMessages), sub: `enviadas em ${stats.activeDays} dias diferentes`, color: palettes[1] },
    { kicker: "O PROTAGONISTA", title: "NÃO SOLTOU O CELULAR.", value: top?.name ?? "—", sub: `${formatNumber(top?.messages ?? 0)} mensagens. O grupo tem um(a) comunicador(a) oficial.`, color: palettes[2] },
    { kicker: "O GRUPO NÃO DORME", title: "DEPOIS DA MEIA-NOITE…", value: stats.nightOwl?.name ?? "—", sub: `${formatNumber(stats.nightOwl?.nightMessages ?? 0)} mensagens entre 00h e 05h59.`, color: palettes[3] },
    { kicker: "SEM DAR ESPAÇO", title: "UMA SEQUÊNCIA HISTÓRICA.", value: stats.longestRun ? `${stats.longestRun.count} mensagens` : "—", sub: stats.longestRun ? `${stats.longestRun.author} mandou tudo isso sem ninguém interromper.` : "Sem dados suficientes.", color: palettes[4] },
    { kicker: "DIA DE CAOS", title: "NINGUÉM FICOU QUIETO.", value: stats.busiestDay ? formatDate(stats.busiestDay.date) : "—", sub: `${formatNumber(stats.busiestDay?.count ?? 0)} mensagens em um único dia.`, color: palettes[5] },
    { kicker: "PICO DE ATIVIDADE", title: "O HORÁRIO OFICIAL DO GRUPO.", value: `${String(peakHour).padStart(2,"0")}H`, sub: `${formatNumber(stats.messagesByHour[peakHour])} mensagens enviadas nesse horário.`, color: palettes[2] },
    { kicker: "PRESENÇA CONFIRMADA", title: "NÃO FOI SÓ UM OI E TCHAU.", value: `${stats.longestGroupStreak} dias`, sub: `maior sequência de dias consecutivos com pelo menos uma mensagem.`, color: palettes[1] },
    { kicker: "PRESENÇA VIP", title: "APARECEU EM MAIS DIAS.", value: stats.mostPresent?.name ?? "—", sub: stats.mostPresent ? `${stats.mostPresent.activeDays} dias diferentes no grupo.` : "Sem dados suficientes.", color: palettes[4] },
    { kicker: "PRÊMIO TAGARELA", title: "UMA PESSOA, MUITOS PAPOS.", value: stats.topTalker?.name ?? "—", sub: stats.topTalker ? `${stats.topTalker.sharePercent.toFixed(1)}% de todas as mensagens do grupo.` : "Sem dados suficientes.", color: palettes[2] },
    { kicker: "RECORDE INDIVIDUAL", title: "DIA DE NÃO PARAR.", value: stats.biggestSingleDay?.name ?? "—", sub: stats.biggestSingleDay ? `${stats.biggestSingleDay.busiestDayCount} mensagens em um só dia.` : "Sem dados suficientes.", color: palettes[3] },
    { kicker: "O FANTASMA", title: "APARECEU NO PRÓPRIO RITMO.", value: stats.leastTalkative?.name ?? "—", sub: stats.leastTalkative ? `${formatNumber(stats.leastTalkative.messages)} mensagens no ano.` : "Sem participantes para comparar.", color: palettes[5] },
    { kicker: "EMOJI DO ANO", title: "FALOU COM FIGURINHAS… QUASE.", value: stats.mostEmojis?.name ?? "—", sub: stats.mostEmojis ? `${formatNumber(stats.mostEmojis.emojiCount)} emojis nas mensagens.` : "Não encontramos emojis nas mensagens deste ano.", color: palettes[1] },
    { kicker: "EMOJI MAIS USADO", title: "O EMOJI OFICIAL DO GRUPO.", value: stats.mostUsedEmoji?.emoji ?? "—", sub: stats.mostUsedEmoji ? `${formatNumber(stats.mostUsedEmoji.count)} aparições nas mensagens.` : "Não encontramos emojis nas mensagens deste ano.", color: palettes[0] },
    { kicker: "LINK DO GRUPO", title: "SEMPRE TINHA UMA REFERÊNCIA.", value: stats.mostLinks?.name ?? "—", sub: stats.mostLinks ? `${formatNumber(stats.mostLinks.linkCount)} mensagens com links.` : "Nenhuma mensagem com link neste ano.", color: palettes[4] },
    { kicker: "MÊS CAMPEÃO", title: "FOI QUANDO A CONVERSA PEGOU.", value: peakMonthName?.toLocaleUpperCase("pt-BR") ?? "—", sub: peakMonth ? `${formatNumber(peakMonth.count)} mensagens neste mês.` : "Sem mensagens para identificar um mês campeão.", color: palettes[2] },
    { kicker: "ATÉ A PRÓXIMA", title: "O GRUPO DE VOCÊS É ÚNICO.", value: "FIM.", sub: `${formatNumber(stats.totalMessages)} mensagens • ${stats.participants.length} participantes • média de ${stats.averageMessagesPerActiveDay.toFixed(1)} por dia ativo.`, color: palettes[0] }
  ];
  const current = slides[slide];

  return (
    <main className={`min-h-screen bg-[#111] px-3 py-4 text-white sm:px-6 sm:py-7 ${presentationMode ? "presentation-mode" : ""}`}>
      <div className={`mx-auto ${presentationMode ? "max-w-7xl" : "max-w-6xl"}`}>
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-black tracking-tight"><span className="grid h-8 w-8 place-items-center rounded-full bg-[#d5ff00] text-black"><MessageCircle size={17}/></span> WHATSAPP <span className="text-[#d5ff00]">WRAPPED</span></div>
          <div className="flex items-center gap-2">
            {!shareId && <>
            <input aria-label="Nome do grupo" value={groupName} onChange={e=>setGroupName(e.target.value)} className="w-32 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs outline-none focus:border-[#d5ff00] sm:w-48"/>
            <select aria-label="Ano" value={year} onChange={e=>{setYear(Number(e.target.value));setSlide(0);}} className="rounded-lg border border-white/15 bg-[#222] px-3 py-2 text-xs outline-none">{years.map(y=><option key={y} value={y}>{y}</option>)}</select>
            <label className="cursor-pointer rounded-lg border border-white/15 p-2 text-white/70 hover:bg-white/10" title="Trocar arquivo"><Upload size={16}/><input type="file" accept=".txt,text/plain" className="hidden" onChange={e=>handleFile(e.target.files?.[0])}/></label>
            </>}
            <button onClick={()=>setPresentationMode(value=>!value)} aria-pressed={presentationMode} className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-white/75 hover:bg-white/10" title={presentationMode ? "Sair do modo apresentação (Esc)" : "Abrir modo apresentação"}>{presentationMode ? <Minimize2 size={15}/> : <Maximize2 size={15}/>}<span className="hidden sm:inline">{presentationMode ? "Sair" : "Apresentar"}</span></button>
          </div>
        </header>
        <div className={`grid gap-5 ${presentationMode || !showRecap ? "grid-cols-1" : "lg:grid-cols-[minmax(0,1fr)_280px]"}`}>
          <section className="min-w-0">
            <div className="mb-3 flex items-center gap-1.5" aria-label={`Tela ${slide+1} de ${totalSlides}`}>
              {slides.map((s,i)=><button key={i} onClick={()=>setSlide(i)} aria-label={`Ir para tela ${i+1}`} aria-current={i===slide ? "step" : undefined} className={`story-progress-segment h-1.5 flex-1 rounded-full transition ${i<slide ? "bg-[#d5ff00]" : i===slide ? "story-progress-current bg-[#d5ff00]" : "bg-white/15"}`}/>)}
            </div>
              <div ref={cardRef} key={slide} onTouchStart={e=>{touchStartX.current=e.touches[0].clientX;}} onTouchEnd={e=>{const start=touchStartX.current;touchStartX.current=null;if(start===null)return;const delta=e.changedTouches[0].clientX-start;if(delta < -45)next();else if(delta > 45)prev();}} className={`story-card story-enter story-transition-${slide % 4} grain relative flex flex-col justify-between overflow-hidden rounded-[2rem] bg-gradient-to-br ${current.color} p-7 text-black sm:p-12 ${presentationMode ? "story-card-presentation" : ""}`}>
              <div className={`story-art story-art-${slide % 6}`} aria-hidden="true"><span className="art-shape art-shape-a"/><span className="art-shape art-shape-b"/><span className="art-shape art-shape-c"/><div className="art-bars">{Array.from({length: 9}, (_, i)=><i key={i}/>)}</div></div>
              <div className="relative z-10 flex items-center justify-between gap-3 text-[10px] font-black tracking-[.16em] sm:text-xs"><div className="flex min-w-0 flex-wrap items-center gap-2"><span className="story-kicker">{current.kicker}</span><span className="group-chip max-w-[48vw] truncate rounded-full border border-black/20 bg-black/10 px-3 py-1 tracking-[.08em] sm:max-w-xs" title={stats.groupName}>{stats.groupName.trim() || "Seu grupo"}</span></div><span className="shrink-0">{String(slide+1).padStart(2,"0")} / {String(slides.length).padStart(2,"0")}</span></div>
              <div className="relative z-10 my-12">
                <h2 className="story-title max-w-3xl text-4xl font-black uppercase leading-[.92] tracking-[-.065em] sm:text-6xl">{current.title}</h2>
                <div className={`story-value my-7 break-words text-6xl font-black leading-[.88] tracking-[-.08em] sm:text-8xl lg:text-9xl ${slide === 0 ? (stats.groupName.length > 18 ? "story-group-title story-group-title-long" : "story-group-title") : ""} ${current.kicker === "EMOJI MAIS USADO" ? "story-value-emoji" : ""}`}>{current.value}</div>
                <p className="story-sub max-w-xl text-base font-bold leading-relaxed sm:text-xl">{current.sub}</p>
              </div>
              <div className="relative z-10 flex items-end justify-between gap-4 text-[10px] font-black tracking-[.2em]"><span>WHATSAPP WRAPPED • {year}</span><span>SEU GRUPO, EM DADOS.</span></div>
            </div>
            <div className="mt-4 flex items-center justify-between gap-3">
              <button onClick={prev} disabled={slide===0} className="inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-3 text-sm font-bold disabled:opacity-30"><ArrowLeft size={16}/> Voltar</button>
              <div className="flex gap-2">
                <button onClick={exportCard} className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-3 text-sm font-bold hover:bg-white/10"><Download size={16}/> PNG</button>
                <button onClick={shareCard} className="inline-flex items-center gap-2 rounded-full bg-[#d5ff00] px-4 py-3 text-sm font-black text-black hover:bg-[#e3ff55]"><Share2 size={16}/> Compartilhar</button>
                {!shareId && <button onClick={createShareLink} disabled={shareLoading} className="inline-flex items-center gap-2 rounded-full border border-[#d5ff00]/50 px-4 py-3 text-sm font-bold text-[#d5ff00] hover:bg-white/10 disabled:opacity-50"><Link2 size={16}/>{shareLoading ? "Criando…" : "Link · 7 dias"}</button>}
              </div>
              <button onClick={next} disabled={slide===totalSlides-1} className="inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-3 text-sm font-bold disabled:opacity-30">Próximo <ArrowRight size={16}/></button>
            </div>
            {!shareId && <div className="mt-3 text-right text-[11px] leading-relaxed text-white/45">Criar link envia apenas nome do grupo, nomes dos participantes e estatísticas; as mensagens do TXT não são enviadas. O link expira em 7 dias.</div>}
            {shareUrl && <div className="mt-3 flex gap-2"><input aria-label="Link temporário para compartilhar" readOnly value={shareUrl} onFocus={e=>e.currentTarget.select()} className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs text-white"/><button onClick={()=>navigator.clipboard.writeText(shareUrl).catch(()=>{})} className="inline-flex items-center gap-2 rounded-lg bg-[#d5ff00] px-3 py-2 text-xs font-bold text-black"><Copy size={14}/> Copiar</button></div>}
            {error && <p role="alert" className="mt-3 text-right text-xs text-red-200">{error}</p>}
          </section>
          <aside className={`space-y-4 ${showRecap ? "" : "hidden"}`}>
            <div className="rounded-2xl border border-white/10 bg-white/[.04] p-5">
              <div className="mb-4 flex items-center gap-2 text-xs font-black tracking-widest text-white/50"><Trophy size={15}/> TOP 5 DO GRUPO</div>
              <div className="space-y-4">{stats.participants.slice(0,5).map((p,i)=><div key={p.name}><div className="mb-1 flex justify-between gap-2 text-sm"><span className="truncate"><b className="mr-2 text-[#d5ff00]">{i+1}.</b>{p.name}</span><b>{formatNumber(p.messages)}</b></div><div className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#d5ff00]" style={{width:`${Math.max(2,p.messages/(stats.topTalker?.messages || 1)*100)}%`}}/></div></div>)}</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[.04] p-5">
              <div className="mb-3 flex items-center gap-2 text-xs font-black tracking-widest text-white/50"><Users size={15}/> RESUMO</div>
              <div className="grid grid-cols-2 gap-4">
                <div><div className="text-2xl font-black text-[#d5ff00]">{stats.participants.length}</div><div className="text-xs text-white/45">participantes</div></div>
                <div><div className="text-2xl font-black text-[#d5ff00]">{stats.activeDays}</div><div className="text-xs text-white/45">dias ativos</div></div>
                <div><div className="text-2xl font-black text-[#d5ff00]">{formatNumber(stats.totalMessages)}</div><div className="text-xs text-white/45">mensagens</div></div>
                <div><div className="text-2xl font-black text-[#d5ff00]">{formatDuration(stats.longestSilenceHours)}</div><div className="text-xs text-white/45">maior silêncio*</div></div>
              </div>
              <p className="mt-4 text-[10px] leading-relaxed text-white/35">* Intervalo entre mensagens consecutivas dentro do ano selecionado.</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[.04] p-5">
              <div className="mb-2 flex items-center gap-2 text-xs font-black tracking-widest text-white/50"><Moon size={15}/> MAIS DA MADRUGADA</div>
              <div className="text-xl font-black">{stats.nightOwl?.name ?? "—"}</div>
              <div className="text-xs text-white/45">{formatNumber(stats.nightOwl?.nightMessages ?? 0)} mensagens entre 00h e 05h59</div>
            </div>
            <p className="px-1 text-[10px] leading-relaxed text-white/30">{shareId ? "Visualização compartilhada · as mensagens originais não estão incluídas." : `Arquivo: ${fileName}. As mensagens são processadas localmente e não são armazenadas pelo site.`}</p>
          </aside>
        </div>
      </div>
    </main>
  );
}
