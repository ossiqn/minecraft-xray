import { useEffect, useRef, useState, useCallback } from 'react';
import { XRayEngine, OreData, WorldStats } from './engine';

function StatusBadge({ active }: { active: boolean }) {
  return (
    <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono font-semibold tracking-wider transition-all duration-500 ${active ? 'glass-active text-green-400' : 'glass text-zinc-400'}`}>
      <div className={`w-2 h-2 rounded-full transition-all duration-500 ${active ? 'bg-green-400 shadow-[0_0_8px_rgba(0,255,136,0.8)]' : 'bg-zinc-600'}`} />
      {active ? 'X-RAY ACTIVE' : 'X-RAY OFF'}
    </div>
  );
}

function StatsPanel({ stats }: { stats: WorldStats }) {
  return (
    <div className="glass rounded-xl p-3 animate-slide-left">
      <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-2">Performance</div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1">
        <StatRow label="FPS" value={stats.fps} color={stats.fps >= 50 ? 'text-green-400' : stats.fps >= 30 ? 'text-yellow-400' : 'text-red-400'} />
        <StatRow label="Draw Calls" value={stats.drawCalls} color="text-blue-400" />
        <StatRow label="Blocks" value={stats.totalBlocks.toLocaleString()} color="text-zinc-300" />
        <StatRow label="Ores" value={stats.totalOres.toLocaleString()} color="text-purple-400" />
        <StatRow label="Chunks" value={stats.chunks} color="text-zinc-300" />
      </div>
    </div>
  );
}

function StatRow({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-[10px] font-mono text-zinc-500">{label}</span>
      <span className={`text-[11px] font-mono font-semibold ${color}`}>{value}</span>
    </div>
  );
}

function OrePanel({ ores, onToggle }: { ores: OreData[]; onToggle: (id: string) => void }) {
  const totalOres = ores.reduce((s, o) => s + o.count, 0);

  return (
    <div className="glass rounded-xl p-3 animate-slide-right min-w-[220px]">
      <div className="flex items-center justify-between mb-3">
        <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">Ore Scanner</div>
        <div className="text-[10px] font-mono text-zinc-400">{totalOres} total</div>
      </div>
      <div className="space-y-0.5 max-h-[360px] overflow-y-auto pr-1">
        {ores.sort((a, b) => b.count - a.count).map(ore => (
          <OreRow key={ore.id} ore={ore} onToggle={onToggle} />
        ))}
      </div>
    </div>
  );
}

function OreRow({ ore, onToggle }: { ore: OreData; onToggle: (id: string) => void }) {
  const pct = ore.count > 0 ? Math.max(5, Math.min(100, ore.count / 2)) : 0;

  return (
    <button
      onClick={() => onToggle(ore.id)}
      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg transition-all duration-200 hover:bg-white/5 group ${!ore.visible ? 'opacity-30' : ''}`}
    >
      <span className="text-sm flex-shrink-0">{ore.icon}</span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-zinc-300 truncate">{ore.name}</span>
          <span className="text-[11px] font-mono font-semibold text-zinc-400 ml-2">{ore.count}</span>
        </div>
        <div className="w-full h-1 bg-zinc-800 rounded-full mt-0.5 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{
              width: `${pct}%`,
              backgroundColor: ore.color,
              boxShadow: `0 0 6px ${ore.glowColor}40`,
            }}
          />
        </div>
      </div>
    </button>
  );
}

function Keybind({ k, label }: { k: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <kbd className="px-2 py-0.5 rounded bg-zinc-800 border border-zinc-700 text-[11px] font-mono font-bold text-zinc-300 min-w-[28px] text-center">{k}</kbd>
      <span className="text-[11px] text-zinc-500">{label}</span>
    </div>
  );
}

function ControlsPanel({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div className="glass rounded-xl p-4 animate-fade-in">
      <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-3">Controls</div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-2">
        <Keybind k="X" label="X-Ray ON" />
        <Keybind k="C" label="X-Ray OFF" />
        <Keybind k="R" label="New World" />
        <Keybind k="H" label="Toggle Help" />
        <Keybind k="Drag" label="Rotate" />
        <Keybind k="Scroll" label="Zoom" />
      </div>
    </div>
  );
}

function MobileControls({ xray, onToggleXRay, onNewWorld }: { xray: boolean; onToggleXRay: () => void; onNewWorld: () => void }) {
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 flex gap-3 z-50 md:hidden">
      <button
        onClick={onToggleXRay}
        className={`px-5 py-3 rounded-xl font-mono text-sm font-bold transition-all duration-300 ${xray ? 'bg-green-500/20 text-green-400 border border-green-500/30 shadow-[0_0_20px_rgba(0,255,136,0.2)]' : 'glass text-zinc-400'}`}
      >
        {xray ? '[ X-RAY ON ]' : '[ X-RAY OFF ]'}
      </button>
      <button
        onClick={onNewWorld}
        className="px-4 py-3 rounded-xl glass text-zinc-400 font-mono text-sm font-bold"
      >
        NEW
      </button>
    </div>
  );
}

export default function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<XRayEngine | null>(null);
  const [xray, setXray] = useState(false);
  const [stats, setStats] = useState<WorldStats>({ totalBlocks: 0, totalOres: 0, chunks: 0, fps: 0, drawCalls: 0 });
  const [ores, setOres] = useState<OreData[]>([]);
  const [showHelp, setShowHelp] = useState(true);
  const [showNotification, setShowNotification] = useState('');

  const notify = useCallback((msg: string) => {
    setShowNotification(msg);
    setTimeout(() => setShowNotification(''), 2000);
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;
    const engine = new XRayEngine(containerRef.current);
    engineRef.current = engine;

    engine.setOnStatsUpdate(setStats);
    engine.setOnOreUpdate(setOres);
    setOres(engine.getOreData());

    const handleKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'x') {
        engine.setXRay(true);
        setXray(true);
        notify('X-Ray Activated');
      } else if (key === 'c') {
        engine.setXRay(false);
        setXray(false);
        notify('X-Ray Deactivated');
      } else if (key === 'r') {
        engine.generateWorld();
        setOres(engine.getOreData());
        notify('World Regenerated');
      } else if (key === 'h') {
        setShowHelp(p => !p);
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      engine.dispose();
    };
  }, [notify]);

  const handleToggleOre = useCallback((id: string) => {
    engineRef.current?.toggleOreVisibility(id);
  }, []);

  const handleToggleXRay = useCallback(() => {
    const next = !xray;
    engineRef.current?.setXRay(next);
    setXray(next);
    notify(next ? 'X-Ray Activated' : 'X-Ray Deactivated');
  }, [xray, notify]);

  const handleNewWorld = useCallback(() => {
    engineRef.current?.generateWorld();
    if (engineRef.current) setOres(engineRef.current.getOreData());
    notify('World Regenerated');
  }, [notify]);

  return (
    <div className="relative w-full h-full bg-[#0a0a0f] select-none">
      <div ref={containerRef} className="absolute inset-0" />

      {xray && <div className="scan-effect" />}

      <div className="absolute top-0 left-0 right-0 z-10 pointer-events-none">
        <div className="flex items-start justify-between p-4 md:p-5">
          <div className="flex flex-col gap-3 pointer-events-auto">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-lg transition-all duration-500 ${xray ? 'bg-green-500/20 shadow-[0_0_15px_rgba(0,255,136,0.3)]' : 'bg-zinc-800/80'}`}>
                  💎
                </div>
                <div>
                  <h1 className="text-sm font-bold text-white tracking-tight leading-none">MC X-Ray Vision</h1>
                  <p className="text-[10px] text-zinc-500 font-mono mt-0.5">v2.0 PRO</p>
                </div>
              </div>
              <StatusBadge active={xray} />
            </div>
            <StatsPanel stats={stats} />
            <ControlsPanel show={showHelp} />
          </div>

          <div className="pointer-events-auto">
            <OrePanel ores={ores} onToggle={handleToggleOre} />
          </div>
        </div>
      </div>

      {xray && (
        <div className="absolute inset-0 pointer-events-none z-5">
          <div className="absolute top-0 left-0 w-32 h-32 border-l-2 border-t-2 border-green-500/20 rounded-tl-xl m-3" />
          <div className="absolute top-0 right-0 w-32 h-32 border-r-2 border-t-2 border-green-500/20 rounded-tr-xl m-3" />
          <div className="absolute bottom-0 left-0 w-32 h-32 border-l-2 border-b-2 border-green-500/20 rounded-bl-xl m-3" />
          <div className="absolute bottom-0 right-0 w-32 h-32 border-r-2 border-b-2 border-green-500/20 rounded-br-xl m-3" />
        </div>
      )}

      {showNotification && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 animate-fade-in">
          <div className={`px-6 py-3 rounded-xl font-mono text-sm font-bold tracking-wider ${xray ? 'glass-active text-green-400' : 'glass text-zinc-300'}`}>
            {showNotification}
          </div>
        </div>
      )}

      <MobileControls xray={xray} onToggleXRay={handleToggleXRay} onNewWorld={handleNewWorld} />

      <div className="absolute bottom-4 left-4 z-10 hidden md:block">
        <p className="text-[10px] font-mono text-zinc-600">
          SEED: {engineRef.current ? '0x' + (Date.now() % 0xFFFFFF).toString(16).toUpperCase() : '...'}
        </p>
      </div>
    </div>
  );
}
