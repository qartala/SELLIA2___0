import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MessageSquare, AtSign, Globe, Phone, X, ChevronRight,
  TrendingUp, Users, DollarSign, Target, Bot, User as UserIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api';

const STATUSES = ['Nuevo', 'Contactado', 'Calificado', 'En Negociación', 'Cerrado Ganado', 'Cerrado Perdido'] as const;
type Status = typeof STATUSES[number];

interface Lead {
  id: number;
  name: string;
  company: string;
  phone: string;
  email: string;
  channel: string;
  status: string;
  score: number;
  tags: string[];
  humanMode: boolean;
  created_at: string;
  updated_at: string;
}

const STATUS_COLORS: Record<Status, { header: string; dot: string; badge: string }> = {
  'Nuevo':           { header: 'bg-slate-100 dark:bg-slate-800',    dot: 'bg-slate-400',   badge: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300' },
  'Contactado':      { header: 'bg-blue-50 dark:bg-blue-900/20',    dot: 'bg-blue-500',    badge: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
  'Calificado':      { header: 'bg-indigo-50 dark:bg-indigo-900/20', dot: 'bg-indigo-500', badge: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' },
  'En Negociación':  { header: 'bg-amber-50 dark:bg-amber-900/20',  dot: 'bg-amber-500',   badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
  'Cerrado Ganado':  { header: 'bg-emerald-50 dark:bg-emerald-900/20', dot: 'bg-emerald-500', badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
  'Cerrado Perdido': { header: 'bg-rose-50 dark:bg-rose-900/20',    dot: 'bg-rose-500',    badge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300' },
};

function channelIcon(channel: string) {
  if (channel === 'Instagram') return <AtSign className="w-3 h-3" />;
  if (channel === 'Webchat') return <Globe className="w-3 h-3" />;
  if (channel === 'WhatsApp') return <Phone className="w-3 h-3" />;
  return <MessageSquare className="w-3 h-3" />;
}

function channelColor(channel: string) {
  if (channel === 'Instagram') return 'bg-purple-100 text-purple-600';
  if (channel === 'Webchat') return 'bg-blue-100 text-blue-600';
  if (channel === 'WhatsApp') return 'bg-green-100 text-green-600';
  return 'bg-slate-100 text-slate-500';
}

function scoreColor(score: number) {
  if (score >= 80) return 'bg-emerald-500';
  if (score >= 50) return 'bg-amber-500';
  return 'bg-rose-500';
}

function timeAgo(dateStr: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

function initials(name: string) {
  return name.split(' ').slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
}

// ─── Lead Card ───────────────────────────────────────────────────────────────

interface CardProps {
  lead: Lead;
  darkMode: boolean;
  onDragStart: (e: React.DragEvent, leadId: number, fromStatus: string) => void;
  onClick: (lead: Lead) => void;
}

function LeadCard({ lead, darkMode, onDragStart, onClick }: CardProps) {
  const dm = darkMode;
  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, lead.id, lead.status)}
      onClick={() => onClick(lead)}
      className={cn(
        'rounded-xl border p-3 cursor-pointer transition-all hover:shadow-md active:opacity-70 select-none',
        dm ? 'bg-slate-800 border-slate-700 hover:border-slate-600' : 'bg-white border-slate-200 hover:border-slate-300'
      )}
    >
      <div className="flex items-start gap-2.5 mb-2">
        <div className={cn('w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0', dm ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-100 text-indigo-700')}>
          {initials(lead.name)}
        </div>
        <div className="flex-1 min-w-0">
          <div className={cn('text-sm font-semibold truncate', dm ? 'text-white' : 'text-slate-900')}>{lead.name}</div>
          {lead.company && <div className={cn('text-xs truncate', dm ? 'text-slate-400' : 'text-slate-500')}>{lead.company}</div>}
        </div>
        <span className={cn('flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0', channelColor(lead.channel))}>
          {channelIcon(lead.channel)}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2">
        <div className="flex-1">
          <div className="flex justify-between text-[10px] mb-0.5">
            <span className={dm ? 'text-slate-500' : 'text-slate-400'}>Score</span>
            <span className={cn('font-semibold', lead.score >= 80 ? 'text-emerald-500' : lead.score >= 50 ? 'text-amber-500' : 'text-rose-500')}>{lead.score}</span>
          </div>
          <div className={cn('h-1 rounded-full overflow-hidden', dm ? 'bg-slate-700' : 'bg-slate-100')}>
            <div className={cn('h-full rounded-full transition-all', scoreColor(lead.score))} style={{ width: `${lead.score}%` }} />
          </div>
        </div>
        <div className={cn('text-[10px] shrink-0', dm ? 'text-slate-500' : 'text-slate-400')}>
          {timeAgo(lead.updated_at || lead.created_at)}
        </div>
      </div>

      {lead.humanMode && (
        <div className="mt-2 flex items-center gap-1">
          <UserIcon className="w-3 h-3 text-amber-500" />
          <span className="text-[10px] text-amber-500 font-medium">Modo humano</span>
        </div>
      )}
    </div>
  );
}

// ─── Lead Drawer ─────────────────────────────────────────────────────────────

interface DrawerProps {
  lead: Lead;
  darkMode: boolean;
  onClose: () => void;
  onStatusChange: (leadId: number, status: string) => void;
}

function LeadDrawer({ lead, darkMode, onClose, onStatusChange }: DrawerProps) {
  const navigate = useNavigate();
  const dm = darkMode;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className={cn('relative w-96 h-full flex flex-col shadow-2xl border-l overflow-y-auto', dm ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200')}>

        {/* Header */}
        <div className={cn('p-5 border-b flex items-start justify-between', dm ? 'border-slate-800' : 'border-slate-200')}>
          <div className="flex items-center gap-3">
            <div className={cn('w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold', dm ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-100 text-indigo-700')}>
              {initials(lead.name)}
            </div>
            <div>
              <div className={cn('font-bold text-base', dm ? 'text-white' : 'text-slate-900')}>{lead.name}</div>
              {lead.company && <div className={cn('text-sm', dm ? 'text-slate-400' : 'text-slate-500')}>{lead.company}</div>}
              <span className={cn('inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full mt-1', channelColor(lead.channel))}>
                {channelIcon(lead.channel)} {lead.channel}
              </span>
            </div>
          </div>
          <button onClick={onClose} className={cn('p-1.5 rounded-lg', dm ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-400 hover:bg-slate-100')}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Score */}
          <div>
            <div className="flex justify-between items-center mb-1.5">
              <span className={cn('text-sm font-semibold', dm ? 'text-slate-300' : 'text-slate-700')}>Score</span>
              <span className={cn('text-sm font-bold', lead.score >= 80 ? 'text-emerald-500' : lead.score >= 50 ? 'text-amber-500' : 'text-rose-500')}>{lead.score}/100</span>
            </div>
            <div className={cn('h-2.5 rounded-full overflow-hidden', dm ? 'bg-slate-700' : 'bg-slate-100')}>
              <div className={cn('h-full rounded-full transition-all', scoreColor(lead.score))} style={{ width: `${lead.score}%` }} />
            </div>
          </div>

          {/* Contact info */}
          <div className={cn('rounded-xl p-4 border space-y-2', dm ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200')}>
            <div className={cn('text-xs font-bold uppercase tracking-wider mb-2', dm ? 'text-slate-500' : 'text-slate-400')}>Contacto</div>
            {lead.phone && (
              <div className="flex items-center gap-2">
                <Phone className={cn('w-3.5 h-3.5', dm ? 'text-slate-500' : 'text-slate-400')} />
                <span className={cn('text-sm', dm ? 'text-slate-300' : 'text-slate-700')}>{lead.phone}</span>
              </div>
            )}
            {lead.email && (
              <div className="flex items-center gap-2">
                <MessageSquare className={cn('w-3.5 h-3.5', dm ? 'text-slate-500' : 'text-slate-400')} />
                <span className={cn('text-sm', dm ? 'text-slate-300' : 'text-slate-700')}>{lead.email}</span>
              </div>
            )}
          </div>

          {/* Status selector */}
          <div>
            <div className={cn('text-xs font-bold uppercase tracking-wider mb-2', dm ? 'text-slate-500' : 'text-slate-400')}>Estado</div>
            <div className="grid grid-cols-2 gap-1.5">
              {STATUSES.map(s => {
                const col = STATUS_COLORS[s];
                const active = lead.status === s;
                return (
                  <button
                    key={s}
                    onClick={() => onStatusChange(lead.id, s)}
                    className={cn(
                      'text-xs px-2 py-1.5 rounded-lg border font-medium transition-all text-left',
                      active
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                        : dm ? 'border-slate-700 text-slate-400 hover:border-slate-500' : 'border-slate-200 text-slate-500 hover:border-slate-300'
                    )}
                  >
                    <span className={cn('inline-block w-1.5 h-1.5 rounded-full mr-1.5', col.dot)} />
                    {s}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tags */}
          {lead.tags.length > 0 && (
            <div>
              <div className={cn('text-xs font-bold uppercase tracking-wider mb-2', dm ? 'text-slate-500' : 'text-slate-400')}>Tags</div>
              <div className="flex flex-wrap gap-1.5">
                {lead.tags.map(tag => (
                  <span key={tag} className={cn('text-xs px-2 py-0.5 rounded-full border', dm ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-100 border-slate-200 text-slate-600')}>
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* AI/Human indicator */}
          <div className={cn('flex items-center gap-2 p-3 rounded-lg border', dm ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200')}>
            {lead.humanMode
              ? <><UserIcon className="w-4 h-4 text-amber-500" /><span className={cn('text-sm', dm ? 'text-slate-300' : 'text-slate-700')}>Atendido por <strong>agente humano</strong></span></>
              : <><Bot className="w-4 h-4 text-indigo-500" /><span className={cn('text-sm', dm ? 'text-slate-300' : 'text-slate-700')}>Atendido por <strong>IA</strong></span></>
            }
          </div>

          {/* Actions */}
          <div className="space-y-2">
            <button
              onClick={() => navigate('/chats')}
              className="w-full flex items-center justify-center gap-2 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-sm font-semibold transition-colors"
            >
              <MessageSquare className="w-4 h-4" /> Ver conversación
            </button>
            <button
              onClick={onClose}
              className={cn('w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium border transition-colors', dm ? 'border-slate-700 text-slate-300 hover:bg-slate-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50')}
            >
              <ChevronRight className="w-4 h-4" /> Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Pipeline Page ────────────────────────────────────────────────────────────

export default function Pipeline() {
  const [darkMode, setDarkMode] = useState(false);
  const [columns, setColumns] = useState<Record<string, Lead[]>>({});
  const [loading, setLoading] = useState(true);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [channelFilter, setChannelFilter] = useState('Todos');
  const dragLeadRef = useRef<{ leadId: number; fromStatus: string } | null>(null);

  useEffect(() => {
    const sync = () => {
      const isDark = localStorage.getItem('theme') === 'dark' || document.documentElement.classList.contains('dark');
      setDarkMode(isDark);
    };
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  const fetchPipeline = useCallback(async () => {
    try {
      const data = await api.getPipeline();
      setColumns(data.columns);
    } catch (err) {
      console.error('Error cargando pipeline', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchPipeline(); }, [fetchPipeline]);

  const handleDragStart = (e: React.DragEvent, leadId: number, fromStatus: string) => {
    dragLeadRef.current = { leadId, fromStatus };
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDrop = async (e: React.DragEvent, toStatus: string) => {
    e.preventDefault();
    setDragOver(null);
    if (!dragLeadRef.current) return;
    const { leadId, fromStatus } = dragLeadRef.current;
    if (fromStatus === toStatus) return;

    // Optimistic update
    setColumns(prev => {
      const next = { ...prev };
      const lead = next[fromStatus]?.find(l => l.id === leadId);
      if (!lead) return prev;
      next[fromStatus] = next[fromStatus].filter(l => l.id !== leadId);
      next[toStatus] = [{ ...lead, status: toStatus }, ...(next[toStatus] || [])];
      return next;
    });

    // If drawer was open for this lead, update it
    if (selectedLead?.id === leadId) {
      setSelectedLead(prev => prev ? { ...prev, status: toStatus } : null);
    }

    try {
      await api.updateLead(leadId, { status: toStatus });
    } catch {
      fetchPipeline(); // revert on error
    }
  };

  const handleStatusChange = async (leadId: number, status: string) => {
    const fromStatus = Object.entries(columns).find(([, leads]) => leads.some(l => l.id === leadId))?.[0];
    if (!fromStatus || fromStatus === status) return;
    setColumns(prev => {
      const next = { ...prev };
      const lead = next[fromStatus]?.find(l => l.id === leadId);
      if (!lead) return prev;
      next[fromStatus] = next[fromStatus].filter(l => l.id !== leadId);
      next[status] = [{ ...lead, status }, ...(next[status] || [])];
      return next;
    });
    setSelectedLead(prev => prev?.id === leadId ? { ...prev, status } : prev);
    try {
      await api.updateLead(leadId, { status });
    } catch {
      fetchPipeline();
    }
  };

  const channels = ['Todos', ...Array.from(new Set(Object.values(columns).flat().map(l => l.channel)))];

  const filteredColumns = Object.fromEntries(
    STATUSES.map(s => [
      s,
      (columns[s] || []).filter(l => channelFilter === 'Todos' || l.channel === channelFilter),
    ])
  );

  // Metrics
  const allLeads = Object.values(columns).flat();
  const totalLeads = allLeads.length;
  const ganados = (columns['Cerrado Ganado'] || []).length;
  const perdidos = (columns['Cerrado Perdido'] || []).length;
  const convRate = ganados + perdidos > 0 ? Math.round((ganados / (ganados + perdidos)) * 100) : 0;
  const avgScore = totalLeads > 0 ? Math.round(allLeads.reduce((a, l) => a + l.score, 0) / totalLeads) : 0;

  const dm = darkMode;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full -m-8">

      {/* Header */}
      <div className={cn('px-8 py-4 border-b shrink-0', dm ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200')}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className={cn('text-xl font-bold', dm ? 'text-white' : 'text-slate-900')}>Pipeline</h1>
            <p className={cn('text-sm', dm ? 'text-slate-400' : 'text-slate-500')}>Gestiona tu embudo de ventas</p>
          </div>
          {/* Channel filter */}
          <div className="flex gap-2 flex-wrap">
            {channels.map(ch => (
              <button
                key={ch}
                onClick={() => setChannelFilter(ch)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors',
                  channelFilter === ch
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : dm ? 'border-slate-700 text-slate-400 hover:border-slate-500' : 'border-slate-200 text-slate-600 hover:border-slate-300'
                )}
              >
                {ch}
              </button>
            ))}
          </div>
        </div>

        {/* Metrics bar */}
        <div className="grid grid-cols-4 gap-4">
          {[
            { label: 'Total Leads', value: totalLeads, icon: Users, color: 'text-indigo-500' },
            { label: 'Score Promedio', value: avgScore, icon: TrendingUp, color: 'text-emerald-500' },
            { label: 'Cerrados Ganados', value: ganados, icon: DollarSign, color: 'text-emerald-500' },
            { label: 'Tasa Conversión', value: `${convRate}%`, icon: Target, color: 'text-amber-500' },
          ].map(m => (
            <div key={m.label} className={cn('flex items-center gap-3 p-3 rounded-xl border', dm ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200')}>
              <m.icon className={cn('w-5 h-5 shrink-0', m.color)} />
              <div>
                <div className={cn('text-lg font-bold leading-none', dm ? 'text-white' : 'text-slate-900')}>{m.value}</div>
                <div className={cn('text-xs mt-0.5', dm ? 'text-slate-400' : 'text-slate-500')}>{m.label}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Kanban board */}
      <div className={cn('flex-1 overflow-x-auto p-6', dm ? 'bg-slate-950' : 'bg-slate-100')}>
        <div className="flex gap-4 h-full min-w-max">
          {STATUSES.map(status => {
            const col = STATUS_COLORS[status];
            const leads = filteredColumns[status] || [];
            const isDragOver = dragOver === status;

            return (
              <div
                key={status}
                className={cn('w-72 flex flex-col rounded-xl border transition-all', dm ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200', isDragOver && 'ring-2 ring-indigo-500')}
                onDragOver={(e) => { e.preventDefault(); setDragOver(status); }}
                onDragLeave={() => setDragOver(null)}
                onDrop={(e) => handleDrop(e, status)}
              >
                {/* Column header */}
                <div className={cn('p-3 rounded-t-xl border-b', col.header, dm ? 'border-slate-800' : 'border-slate-200')}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className={cn('w-2.5 h-2.5 rounded-full', col.dot)} />
                      <span className={cn('text-sm font-semibold', dm ? 'text-white' : 'text-slate-800')}>{status}</span>
                    </div>
                    <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', col.badge)}>{leads.length}</span>
                  </div>
                </div>

                {/* Cards */}
                <div className="flex-1 overflow-y-auto p-2 space-y-2 min-h-[200px]">
                  {leads.length === 0 ? (
                    <div className={cn('flex items-center justify-center h-20 rounded-lg border-2 border-dashed text-xs', dm ? 'border-slate-700 text-slate-600' : 'border-slate-200 text-slate-400')}>
                      Arrastra leads aquí
                    </div>
                  ) : leads.map(lead => (
                    <LeadCard
                      key={lead.id}
                      lead={lead}
                      darkMode={dm}
                      onDragStart={handleDragStart}
                      onClick={setSelectedLead}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Lead drawer */}
      {selectedLead && (
        <LeadDrawer
          lead={selectedLead}
          darkMode={dm}
          onClose={() => setSelectedLead(null)}
          onStatusChange={handleStatusChange}
        />
      )}
    </div>
  );
}
