import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import { MessageSquare, Zap, Database, GitBranch, Webhook, Bot, Mail, Send, Clock, BarChart2, User, Globe, Pencil } from 'lucide-react';

const icons: Record<string, any> = {
  message: MessageSquare,
  zap: Zap,
  database: Database,
  branch: GitBranch,
  webhook: Webhook,
  bot: Bot,
  mail: Mail,
  send: Send,
  clock: Clock,
  chart: BarChart2,
  user: User,
  globe: Globe,
  pencil: Pencil,
};

const handleStyle = { width: '12px', height: '12px', border: '2px solid white', zIndex: 10 };

export const TriggerNode = memo(({ data, isConnectable }: any) => {
  const Icon = icons[data.icon] || Zap;
  return (
    <div className="bg-white rounded-xl shadow-md border border-slate-200 min-w-[260px] relative">
      <div className="absolute top-0 left-0 w-2 h-full bg-emerald-500 rounded-l-xl"></div>
      <div className="p-4 pl-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Icon className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Trigger</div>
            <div className="font-semibold text-slate-900 text-sm">{data.label}</div>
          </div>
        </div>
        <div className="text-xs text-slate-500">{data.description || 'Inicia el flujo'}</div>
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} style={{ ...handleStyle, background: '#10b981' }} />
    </div>
  );
});

export const ActionNode = memo(({ data, isConnectable }: any) => {
  const Icon = icons[data.icon] || Zap;
  return (
    <div className="bg-white rounded-xl shadow-md border border-slate-200 min-w-[260px] relative">
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} style={{ ...handleStyle, background: '#6366f1' }} />
      <div className="absolute top-0 left-0 w-2 h-full bg-indigo-500 rounded-l-xl"></div>
      <div className="p-4 pl-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Icon className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-indigo-600 uppercase tracking-wider">Acción</div>
            <div className="font-semibold text-slate-900 text-sm">{data.label}</div>
          </div>
        </div>
        <div className="text-xs text-slate-500">{data.description || 'Ejecuta una tarea'}</div>
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} style={{ ...handleStyle, background: '#6366f1' }} />
    </div>
  );
});

export const ConditionNode = memo(({ data, isConnectable }: any) => {
  const Icon = icons[data.icon] || GitBranch;
  return (
    <div className="bg-white rounded-xl shadow-md border border-slate-200 min-w-[260px] relative">
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} style={{ ...handleStyle, background: '#f59e0b' }} />
      <div className="absolute top-0 left-0 w-2 h-full bg-amber-500 rounded-l-xl"></div>
      <div className="p-4 pl-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <Icon className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-amber-600 uppercase tracking-wider">Condición</div>
            <div className="font-semibold text-slate-900 text-sm">{data.label}</div>
          </div>
        </div>
        <div className="text-xs text-slate-500">{data.description || 'Evalúa reglas lógicas'}</div>
      </div>
      <Handle type="source" position={Position.Bottom} id="true" isConnectable={isConnectable} style={{ ...handleStyle, background: '#10b981', left: '30%' }} />
      <Handle type="source" position={Position.Bottom} id="false" isConnectable={isConnectable} style={{ ...handleStyle, background: '#f43f5e', left: '70%' }} />
      <div className="absolute -bottom-6 left-0 w-full flex justify-between px-12 text-[10px] font-bold">
        <span className="text-emerald-600">TRUE</span>
        <span className="text-rose-600">FALSE</span>
      </div>
    </div>
  );
});

export const IntegrationNode = memo(({ data, isConnectable }: any) => {
  const Icon = icons[data.icon] || Webhook;
  return (
    <div className="bg-slate-900 rounded-xl shadow-md border border-slate-700 min-w-[260px] relative text-white">
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} style={{ ...handleStyle, background: '#94a3b8' }} />
      <div className="absolute top-0 left-0 w-2 h-full bg-slate-500 rounded-l-xl"></div>
      <div className="p-4 pl-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-8 h-8 rounded-lg bg-slate-800 text-slate-300 flex items-center justify-center">
            <Icon className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">Integración</div>
            <div className="font-semibold text-white text-sm">{data.label}</div>
          </div>
        </div>
        <div className="text-xs text-slate-400">{data.description || 'Envía datos a Make/n8n'}</div>
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} style={{ ...handleStyle, background: '#94a3b8' }} />
    </div>
  );
});

// ── Mejora 4: Nuevos nodos ────────────────────────────────────────────────────

/** Delay — amarillo, icono reloj */
export const DelayNode = memo(({ data, isConnectable }: any) => (
  <div className="bg-white rounded-xl shadow-md border border-yellow-200 min-w-[260px] relative">
    <Handle type="target" position={Position.Top} isConnectable={isConnectable} style={{ ...handleStyle, background: '#eab308' }} />
    <div className="absolute top-0 left-0 w-2 h-full bg-yellow-400 rounded-l-xl" />
    <div className="p-4 pl-6">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-8 h-8 rounded-lg bg-yellow-50 text-yellow-600 flex items-center justify-center">
          <Clock className="w-4 h-4" />
        </div>
        <div>
          <div className="text-xs font-bold text-yellow-600 uppercase tracking-wider">Delay</div>
          <div className="font-semibold text-slate-900 text-sm">{data.label || 'Esperar'}</div>
        </div>
      </div>
      <div className="text-xs text-slate-500 bg-yellow-50 rounded-lg px-3 py-1.5 font-mono">
        ⏱ {data.config?.duration || 30} {data.config?.unit || 'minutos'}
      </div>
    </div>
    <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} style={{ ...handleStyle, background: '#eab308' }} />
  </div>
));

/** If/Else — azul, dos salidas true/false */
export const IfElseNode = memo(({ data, isConnectable }: any) => (
  <div className="bg-white rounded-xl shadow-md border border-blue-200 min-w-[260px] relative">
    <Handle type="target" position={Position.Top} isConnectable={isConnectable} style={{ ...handleStyle, background: '#3b82f6' }} />
    <div className="absolute top-0 left-0 w-2 h-full bg-blue-500 rounded-l-xl" />
    <div className="p-4 pl-6">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
          <GitBranch className="w-4 h-4" />
        </div>
        <div>
          <div className="text-xs font-bold text-blue-600 uppercase tracking-wider">Condición If/Else</div>
          <div className="font-semibold text-slate-900 text-sm">{data.label || 'Evaluar condición'}</div>
        </div>
      </div>
      <div className="text-xs text-slate-500 bg-blue-50 rounded-lg px-3 py-1.5 font-mono">
        if ({data.config?.condition || 'score > 70'})
      </div>
    </div>
    <Handle type="source" position={Position.Bottom} id="true" isConnectable={isConnectable} style={{ ...handleStyle, background: '#10b981', left: '30%' }} />
    <Handle type="source" position={Position.Bottom} id="false" isConnectable={isConnectable} style={{ ...handleStyle, background: '#f43f5e', left: '70%' }} />
    <div className="absolute -bottom-6 left-0 w-full flex justify-between px-12 text-[10px] font-bold">
      <span className="text-emerald-600">TRUE</span>
      <span className="text-rose-600">FALSE</span>
    </div>
  </div>
));

/** A/B Test — púrpura, dos salidas con porcentajes */
export const ABTestNode = memo(({ data, isConnectable }: any) => {
  const splitA = data.config?.splitA ?? 50;
  const splitB = 100 - splitA;
  return (
    <div className="bg-white rounded-xl shadow-md border border-purple-200 min-w-[260px] relative">
      <Handle type="target" position={Position.Top} isConnectable={isConnectable} style={{ ...handleStyle, background: '#8b5cf6' }} />
      <div className="absolute top-0 left-0 w-2 h-full bg-purple-500 rounded-l-xl" />
      <div className="p-4 pl-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
            <BarChart2 className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-purple-600 uppercase tracking-wider">A/B Test</div>
            <div className="font-semibold text-slate-900 text-sm">{data.label || 'Split de tráfico'}</div>
          </div>
        </div>
        <div className="text-xs text-slate-500 bg-purple-50 rounded-lg px-3 py-1.5">
          Split: <strong className="text-purple-700">{splitA}%</strong> / <strong className="text-purple-700">{splitB}%</strong>
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} id="a" isConnectable={isConnectable} style={{ ...handleStyle, background: '#8b5cf6', left: '30%' }} />
      <Handle type="source" position={Position.Bottom} id="b" isConnectable={isConnectable} style={{ ...handleStyle, background: '#a78bfa', left: '70%' }} />
      <div className="absolute -bottom-6 left-0 w-full flex justify-between px-12 text-[10px] font-bold">
        <span className="text-purple-600">A ({splitA}%)</span>
        <span className="text-purple-400">B ({splitB}%)</span>
      </div>
    </div>
  );
});

/** Asignar Agente — verde */
export const AssignAgentNode = memo(({ data, isConnectable }: any) => (
  <div className="bg-white rounded-xl shadow-md border border-green-200 min-w-[260px] relative">
    <Handle type="target" position={Position.Top} isConnectable={isConnectable} style={{ ...handleStyle, background: '#22c55e' }} />
    <div className="absolute top-0 left-0 w-2 h-full bg-green-500 rounded-l-xl" />
    <div className="p-4 pl-6">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-8 h-8 rounded-lg bg-green-50 text-green-600 flex items-center justify-center">
          <User className="w-4 h-4" />
        </div>
        <div>
          <div className="text-xs font-bold text-green-600 uppercase tracking-wider">Asignar Agente</div>
          <div className="font-semibold text-slate-900 text-sm">{data.label || 'Asignar a humano'}</div>
        </div>
      </div>
      <div className="text-xs text-slate-500 bg-green-50 rounded-lg px-3 py-1.5">
        👤 {data.config?.agentName || 'Agente disponible'}
      </div>
    </div>
    <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} style={{ ...handleStyle, background: '#22c55e' }} />
  </div>
));

/** Webhook externo — gris */
export const WebhookCallNode = memo(({ data, isConnectable }: any) => (
  <div className="bg-white rounded-xl shadow-md border border-slate-300 min-w-[260px] relative">
    <Handle type="target" position={Position.Top} isConnectable={isConnectable} style={{ ...handleStyle, background: '#64748b' }} />
    <div className="absolute top-0 left-0 w-2 h-full bg-slate-500 rounded-l-xl" />
    <div className="p-4 pl-6">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
          <Globe className="w-4 h-4" />
        </div>
        <div>
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Webhook Externo</div>
          <div className="font-semibold text-slate-900 text-sm">{data.label || 'Llamar URL'}</div>
        </div>
      </div>
      <div className="text-xs text-slate-400 bg-slate-50 rounded-lg px-3 py-1.5 font-mono truncate">
        POST {data.config?.url || 'https://...'}
      </div>
    </div>
    <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} style={{ ...handleStyle, background: '#64748b' }} />
  </div>
));

/** Actualizar Lead — teal */
export const UpdateLeadNode = memo(({ data, isConnectable }: any) => (
  <div className="bg-white rounded-xl shadow-md border border-teal-200 min-w-[260px] relative">
    <Handle type="target" position={Position.Top} isConnectable={isConnectable} style={{ ...handleStyle, background: '#14b8a6' }} />
    <div className="absolute top-0 left-0 w-2 h-full bg-teal-500 rounded-l-xl" />
    <div className="p-4 pl-6">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
          <Pencil className="w-4 h-4" />
        </div>
        <div>
          <div className="text-xs font-bold text-teal-600 uppercase tracking-wider">Actualizar Lead</div>
          <div className="font-semibold text-slate-900 text-sm">{data.label || 'Modificar campo'}</div>
        </div>
      </div>
      <div className="text-xs text-slate-500 bg-teal-50 rounded-lg px-3 py-1.5">
        <span className="font-semibold">{data.config?.field || 'status'}</span>
        {' → '}
        <span className="text-teal-700">{data.config?.value || 'Calificado'}</span>
      </div>
    </div>
    <Handle type="source" position={Position.Bottom} isConnectable={isConnectable} style={{ ...handleStyle, background: '#14b8a6' }} />
  </div>
));
