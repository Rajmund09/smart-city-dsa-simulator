import React, { useState, useMemo } from 'react';
import { useAppSelector, useAppDispatch } from '../store/store';
import { setActiveTab, setAutoOpenAnalyticsOnProcess, fetchCityData } from '../store/workspaceSlice';
import { resetSimulation } from '../store/simulatorSlice';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Activity,
  Cpu,
  Database,
  GitFork,
  ArrowUpRight,
  Compass,
  FileText,
  ChevronDown,
  ChevronUp,
  Play,
  Search,
  Building2,
  MapPin,
  Clock,
  Sparkles,
  Route,
  Layers,
  Code2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { getAlgorithmDetails, type AlgorithmMeta } from '../utils/algorithmDetails';
import { Dropdown } from './Dropdown';

// Curated earthy editorial palette (Pinterest-inspired)
const PIN_CHART_COLORS = ['#4E8A78', '#7668A6', '#528294', '#7A9E7E', '#C46E7D', '#5E7C99'];

export const AnalyticsDashboard: React.FC = () => {
  const dispatch = useAppDispatch();
  const { cities, activeCityId, activeCityName, nodes, autoOpenAnalyticsOnProcess } = useAppSelector(
    (state) => state.workspace
  );
  const simulator = useAppSelector((state) => state.simulator);

  const [showTraceLogs, setShowTraceLogs] = useState(false);
  const [logSearch, setLogSearch] = useState('');

  // Fetch graph stats via react-query
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['analyticsStats', activeCityId],
    queryFn: async () => {
      if (!activeCityId) return null;
      const res = await fetch(`/api/analytics/stats?cityId=${activeCityId}`);
      if (!res.ok) throw new Error('Failed to load stats');
      return res.json();
    },
    enabled: !!activeCityId,
  });

  // Fetch performance benchmarks via react-query
  const { data: performance, isLoading: perfLoading } = useQuery({
    queryKey: ['analyticsPerformance', activeCityId],
    queryFn: async () => {
      if (!activeCityId) return null;
      const res = await fetch(`/api/analytics/performance?cityId=${activeCityId}`);
      if (!res.ok) throw new Error('Failed to load performance metrics');
      return res.json();
    },
    enabled: !!activeCityId,
  });

  const algoMeta: AlgorithmMeta = useMemo(
    () => getAlgorithmDetails(simulator.algorithm),
    [simulator.algorithm]
  );

  const getNode = (id?: string) => {
    if (!id) return null;
    return nodes.find((n) => n.id === id) || null;
  };

  // Aggregated step telemetry
  const stepStats = useMemo(() => {
    let visits = 0;
    let examines = 0;
    let relaxes = 0;
    let updates = 0;
    const visitedSet = new Set<string>();

    simulator.steps.forEach((s) => {
      if (s.nodeId) visitedSet.add(s.nodeId);
      if (s.sourceId) visitedSet.add(s.sourceId);
      if (s.targetId) visitedSet.add(s.targetId);

      if (s.type === 'visit_node') visits++;
      else if (s.type === 'examine_edge') examines++;
      else if (s.type === 'relax_edge') relaxes++;
      else if (s.type === 'update_distance') updates++;
    });

    return {
      totalSteps: simulator.steps.length,
      visits,
      examines,
      relaxes,
      updates,
      uniqueNodesVisited: visitedSet.size,
    };
  }, [simulator.steps]);

  const coveragePct = stats?.nodes
    ? Math.min(100, Math.round((stepStats.uniqueNodesVisited / stats.nodes) * 100))
    : 0;

  // Formatted step logs for audit inspection
  const formattedSteps = useMemo(() => {
    return simulator.steps.map((step, index) => {
      const srcNode = nodes.find((n) => n.id === step.sourceId);
      const dstNode = nodes.find((n) => n.id === step.targetId);
      const cur = nodes.find((n) => n.id === step.nodeId);

      const srcName = srcNode ? srcNode.name : step.sourceId;
      const dstName = dstNode ? dstNode.name : step.targetId;
      const curName = cur ? cur.name : step.nodeId;

      let badge = step.type.replace('_', ' ').toUpperCase();
      let pillStyle =
        'bg-stone-200/80 text-stone-700 dark:bg-stone-800 dark:text-stone-300';
      let message = '';

      switch (step.type) {
        case 'visit_node':
          badge = 'Visit Node';
          pillStyle =
            'bg-[#EBF2EE] text-[#3E6B5D] dark:bg-[#5F8D7E]/20 dark:text-[#9FC7B9]';
          message = `Evaluated "${curName || step.nodeId}" with accumulated cost ${step.value.toFixed(1)}m and expanded its neighbors.`;
          break;
        case 'examine_edge':
          badge = 'Inspect Edge';
          pillStyle =
            'bg-[#EEF0F8] text-[#4E538B] dark:bg-[#7A7FB8]/20 dark:text-[#B9BDEB]';
          message = `Checked link "${srcName}" → "${dstName}" (segment weight ${step.value.toFixed(1)}m).`;
          break;
        case 'update_distance':
          badge = 'Estimate Updated';
          pillStyle =
            'bg-[#FAF3E3] text-[#8C6821] dark:bg-[#D4A857]/20 dark:text-[#EED091]';
          message = `Shorter route candidate to "${curName || step.nodeId}" revised to ${step.value.toFixed(1)}m.`;
          break;
        case 'relax_edge':
          badge = 'Relax Edge';
          pillStyle =
            'bg-[#ECE9F6] text-[#554785] dark:bg-[#7668A6]/20 dark:text-[#C8BEEB]';
          message = `Relaxed connection "${srcName}" → "${dstName}", lowering distance to ${step.value.toFixed(1)}m.`;
          break;
        case 'mst_add':
          badge = 'MST Link';
          pillStyle =
            'bg-[#EBF2EE] text-[#3E6B5D] dark:bg-[#5F8D7E]/20 dark:text-[#9FC7B9]';
          message = `Added backbone edge "${srcName}" — "${dstName}" (${step.value.toFixed(1)}m) to the spanning tree.`;
          break;
        case 'flow_update':
          badge = 'Flow Update';
          pillStyle =
            'bg-[#E9F2F5] text-[#2F6173] dark:bg-[#528294]/20 dark:text-[#9CC8D9]';
          message = `Adjusted residual pipeline capacity for "${srcName}" → "${dstName}" to ${step.value.toFixed(1)}.`;
          break;
        case 'color_node':
          badge = 'Partition';
          pillStyle =
            'bg-[#F8ECEF] text-[#8E3F4F] dark:bg-[#C46E7D]/20 dark:text-[#E8A9B4]';
          message = `Assigned "${curName || step.nodeId}" to group ${step.value === 1 ? 'A (Power)' : 'B (Demand)'}.`;
          break;
        default:
          message = `Processed step on "${curName || step.nodeId}" (value: ${step.value.toFixed(1)}).`;
          break;
      }

      return {
        index: index + 1,
        badge,
        pillStyle,
        message,
        nodeId: step.nodeId,
      };
    });
  }, [simulator.steps, nodes]);

  const filteredSteps = useMemo(() => {
    if (!logSearch.trim()) return formattedSteps;
    const q = logSearch.toLowerCase();
    return formattedSteps.filter(
      (s) =>
        s.message.toLowerCase().includes(q) ||
        s.badge.toLowerCase().includes(q) ||
        (s.nodeId && s.nodeId.toLowerCase().includes(q))
    );
  }, [formattedSteps, logSearch]);

  const nodeTypeData = stats?.nodeTypes
    ? Object.keys(stats.nodeTypes).map((key) => ({
        name: key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        value: stats.nodeTypes[key],
      }))
    : [];

  const hasAlgorithmResults =
    simulator.steps.length > 0 || simulator.executionTimeMs > 0 || simulator.isComputing;

  if (!activeCityId) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-10 atlas-mat-bg text-stone-800 dark:text-[#F3EFE9] overflow-hidden">
        <div className="pointer-events-none fixed inset-x-0 top-0 h-4 atlas-ruler-top opacity-70 z-10" />
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-10 max-w-md w-full rounded-[32px] p-10 bg-[#FFFDF9] dark:bg-[#1A1815] border border-stone-200/80 dark:border-stone-700/60 shadow-[0_28px_70px_-20px_rgba(4,20,14,0.48)] text-center space-y-5"
        >
          <div className="w-16 h-16 rounded-full mx-auto bg-[#E7F3EF] dark:bg-[#4E8A78]/20 flex items-center justify-center">
            <Database className="w-7 h-7 text-[#4E8A78]" />
          </div>
          <div className="space-y-2">
            <p className="text-[11px] uppercase tracking-[0.2em] font-semibold text-stone-400">
              Curated Board
            </p>
            <h2 className="font-display text-3xl text-stone-900 dark:text-[#F5F1EB] leading-tight">
              No city selected yet
            </h2>
            <p className="text-sm text-stone-500 dark:text-stone-400 leading-relaxed">
              Choose or create a city workspace on the simulation canvas to pin live telemetry and topology cards here.
            </p>
          </div>
          <button
            onClick={() => dispatch(setActiveTab('workspace'))}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold bg-[#4E8A78] text-white hover:bg-[#3B7060] transition cursor-pointer shadow-lg shadow-[#4E8A78]/25"
          >
            <Compass className="w-4 h-4" />
            <span>Open Simulation Canvas</span>
          </button>
        </motion.div>
      </div>
    );
  }

  // SVG progress ring values for traversal coverage pin
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (coveragePct / 100) * ringCircumference;

  return (
    <div className="w-full h-full overflow-y-auto atlas-mat-bg text-stone-900 dark:text-[#F5F1EB] scrollbar-thin">
      {/* Subtle architectural cutting-mat ruler ticks along top edge */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-4 atlas-ruler-top opacity-75 z-10" />

      <div className="relative z-10 max-w-[1440px] mx-auto px-6 md:px-12 pt-11 pb-36 space-y-10">

        {/* ───────── Editorial Masthead ───────── */}
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-stone-900/15 dark:border-[#E8FAF0]/20">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.26em] text-stone-700 dark:text-[#CBE6DA]/90">
              <span>Smart City Telemetry Board</span>
            </div>
            <h1 className="font-display text-4xl md:text-5xl font-bold tracking-[-0.03em] text-stone-900 dark:text-[#FAF7F2] leading-[1.06] drop-shadow-[0_2px_10px_rgba(0,0,0,0.18)]">
              <span className="text-[#2D6353] dark:text-[#9FD3C2]">{activeCityName}</span>{' '}
              Network Atlas
            </h1>
            <p className="text-sm text-stone-700 dark:text-[#D4EAE0]/90 max-w-xl leading-relaxed">
              A curated snapshot of urban graph topology, shortest-path journeys, and live C++20 engine benchmarks.
            </p>
          </div>

          {/* Airy Pill Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Dropdown
              variant="pill"
              ariaLabel="Select city"
              icon={<Building2 className="w-3.5 h-3.5 text-[#4E8A78]" />}
              value={activeCityId ? String(activeCityId) : ''}
              onChange={(val) => {
                const id = Number(val);
                if (id) dispatch(fetchCityData(id));
              }}
              options={cities.map((city) => ({
                value: String(city.id),
                label: city.name,
              }))}
              placeholder="Select city"
            />

            <label className="inline-flex items-center gap-2 cursor-pointer select-none text-xs font-medium text-stone-600 dark:text-stone-300 bg-[#FFFDF9] dark:bg-[#1C1A17] px-4 py-2.5 rounded-full border border-stone-200/90 dark:border-stone-800 shadow-sm hover:border-[#4E8A78]/50 transition">
              <input
                type="checkbox"
                checked={autoOpenAnalyticsOnProcess}
                onChange={(e) => dispatch(setAutoOpenAnalyticsOnProcess(e.target.checked))}
                className="w-3.5 h-3.5 rounded accent-[#4E8A78] cursor-pointer"
              />
              <span>Auto-open when done</span>
            </label>

            <button
              onClick={() => dispatch(setActiveTab('workspace'))}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-semibold bg-stone-900 text-[#FAF7F2] dark:bg-[#F5F1EB] dark:text-stone-900 hover:opacity-90 active:scale-[0.98] transition cursor-pointer shadow-sm"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Canvas Map</span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-70" />
            </button>
          </div>
        </header>

        {/* ───────── Pinterest Masonry Board ───────── */}
        <div className="columns-1 md:columns-2 xl:columns-3 gap-6 space-y-6">

          {/* PIN 1 — Signature Hero Algorithm Card (Color-blocked Terracotta) */}
          <motion.article
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="break-inside-avoid rounded-[30px] p-7 bg-[#2E5E52] text-[#F4FAF8] shadow-[0_18px_45px_-20px_rgba(34,76,65,0.65)] border border-[#7CB8A5]/20 relative overflow-hidden"
          >
            <div className="pointer-events-none absolute -right-12 -top-12 w-44 h-44 rounded-full bg-white/10" />
            <div className="pointer-events-none absolute -left-8 -bottom-10 w-32 h-32 rounded-full bg-black/10" />

            <div className="relative z-10 space-y-6">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/18 backdrop-blur-sm text-[11px] font-semibold tracking-wide">
                  <Sparkles className="w-3 h-3" />
                  {hasAlgorithmResults ? algoMeta.category : 'Engine Ready'}
                </span>
                <span className="text-[11px] font-mono opacity-80">
                  {hasAlgorithmResults ? algoMeta.paradigm : 'C++20 Core'}
                </span>
              </div>

              <div className="space-y-3">
                <h2 className="font-display text-3xl font-medium leading-[1.12] tracking-tight">
                  {hasAlgorithmResults ? algoMeta.name : 'Choose a route to explore'}
                </h2>
                <p className="text-sm leading-relaxed text-[#FFF3EC]/90">
                  {hasAlgorithmResults
                    ? algoMeta.description
                    : 'Pick start and target landmarks on the simulation canvas, run any of the 16 C++ graph algorithms, and watch this pin come alive.'}
                </p>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                {hasAlgorithmResults ? (
                  <button
                    onClick={() => {
                      dispatch(resetSimulation());
                      dispatch(setActiveTab('workspace'));
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold bg-[#F4FAF8] text-[#224C41] hover:scale-[1.02] active:scale-[0.98] transition cursor-pointer shadow-md"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Replay Animation</span>
                  </button>
                ) : (
                  <button
                    onClick={() => dispatch(setActiveTab('workspace'))}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold bg-[#F4FAF8] text-[#224C41] hover:scale-[1.02] transition cursor-pointer shadow-md"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Open Canvas</span>
                  </button>
                )}

                {hasAlgorithmResults && !simulator.isComputing && (
                  <span className="text-xs font-mono text-[#FFF8F4]/90">
                    {(simulator.executionTimeMs * 1000).toFixed(0)} µs total
                  </span>
                )}
              </div>
            </div>
          </motion.article>

          {/* PIN 2 — Network Snapshot Collage (Tinted Pastel Bento inside a Pin) */}
          <motion.article
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.05 }}
            className="break-inside-avoid rounded-[30px] p-7 bg-[#FFFDF9] dark:bg-[#1A1815] border border-stone-200/80 dark:border-stone-800/80 shadow-[0_12px_36px_-22px_rgba(31,27,24,0.2)] space-y-5"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400">
                  Topology Snapshot
                </p>
                <h3 className="font-display text-2xl text-stone-900 dark:text-[#FAF7F2] mt-0.5">
                  City Scale
                </h3>
              </div>
              <MapPin className="w-5 h-5 text-[#5F8D7E]" />
            </div>

            {statsLoading ? (
              <div className="py-12 text-center text-xs text-stone-400">Loading topology...</div>
            ) : (
              <div className="grid grid-cols-2 gap-3.5">
                <div className="rounded-2xl p-4 bg-[#EBF2EE] dark:bg-[#5F8D7E]/15">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#467364] dark:text-[#9FC7B9]">
                    Vertices
                  </span>
                  <div className="font-display text-4xl font-semibold text-stone-900 dark:text-[#FAF7F2] mt-1 leading-none">
                    {stats?.nodes || 0}
                  </div>
                  <p className="text-[11px] text-[#557B6E] dark:text-stone-400 mt-1.5">
                    City landmarks
                  </p>
                </div>

                <div className="rounded-2xl p-4 bg-[#EEF0F8] dark:bg-[#7A7FB8]/15">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#555A91] dark:text-[#B9BDEB]">
                    Links
                  </span>
                  <div className="font-display text-4xl font-semibold text-stone-900 dark:text-[#FAF7F2] mt-1 leading-none">
                    {stats?.edges || 0}
                  </div>
                  <p className="text-[11px] text-[#616694] dark:text-stone-400 mt-1.5">
                    Connected spans
                  </p>
                </div>

                <div className="rounded-2xl p-4 bg-[#FAF3E3] dark:bg-[#D4A857]/15 col-span-2 flex items-center justify-between gap-4">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C6821] dark:text-[#EED091]">
                      Graph Density
                    </span>
                    <div className="font-mono text-2xl font-bold text-stone-900 dark:text-[#FAF7F2] mt-1">
                      {stats?.density ? stats.density.toFixed(4) : '0.0000'}
                    </div>
                  </div>
                  <div className="h-10 w-px bg-stone-300/70 dark:bg-stone-700/80" />
                  <div className="text-right">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C6821] dark:text-[#EED091]">
                      Avg Span
                    </span>
                    <div className="font-mono text-2xl font-bold text-stone-900 dark:text-[#FAF7F2] mt-1">
                      {stats?.avgWeight ? `${stats.avgWeight.toFixed(0)}m` : '0m'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </motion.article>

          {/* PIN 3 — Vertical Route Storyboard (Timeline Style) */}
          {hasAlgorithmResults && simulator.path && simulator.path.length > 0 && (
            <motion.article
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.08 }}
              className="break-inside-avoid rounded-[30px] p-7 bg-[#FFFDF9] dark:bg-[#1A1815] border border-stone-200/80 dark:border-stone-800/80 shadow-[0_12px_36px_-22px_rgba(31,27,24,0.2)] space-y-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400">
                    Optimal Journey
                  </p>
                  <h3 className="font-display text-2xl text-stone-900 dark:text-[#FAF7F2] mt-0.5">
                    Route Waypoints
                  </h3>
                </div>
                <span className="w-9 h-9 rounded-full bg-[#EBF2EE] dark:bg-[#5F8D7E]/20 text-[#5F8D7E] flex items-center justify-center shrink-0">
                  <Route className="w-4 h-4" />
                </span>
              </div>

              {/* Vertical connected stops */}
              <ol className="relative space-y-4 pl-2">
                {simulator.path.length > 1 && (
                  <div className="absolute left-[19px] top-4 bottom-4 w-0.5 border-l-2 border-dashed border-stone-300 dark:border-stone-700" />
                )}

                {simulator.path.map((nodeId, idx) => {
                  const n = getNode(nodeId);
                  const isFirst = idx === 0;
                  const isLast = idx === simulator.path.length - 1;
                  return (
                    <li key={`${nodeId}-${idx}`} className="relative flex items-center gap-4">
                      <span
                        className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold font-mono shrink-0 ring-4 ring-[#FFFDF9] dark:ring-[#1A1815] ${
                          isFirst
                            ? 'bg-[#5F8D7E] text-white'
                            : isLast
                            ? 'bg-[#7668A6] text-white'
                            : 'bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-200'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="flex-1 min-w-0 flex items-center justify-between gap-2 py-2 px-3.5 rounded-2xl bg-[#F6F2EB]/70 dark:bg-[#24211D]">
                        <span className="text-sm font-semibold text-stone-900 dark:text-[#FAF7F2] truncate">
                          {n ? n.name : nodeId}
                        </span>
                        {n?.type && (
                          <span className="text-[10px] uppercase tracking-wider font-medium text-stone-500 dark:text-stone-400 shrink-0">
                            {n.type.replace(/_/g, ' ')}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>

              {/* Footer distance highlight */}
              <div className="pt-5 border-t border-stone-200/80 dark:border-stone-800 flex items-baseline justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400 block">
                    Total Distance
                  </span>
                  <span className="text-xs text-stone-500 dark:text-stone-400">
                    {simulator.path.length} stops · {Math.max(0, simulator.path.length - 1)} spans
                  </span>
                </div>
                <span className="font-display text-3xl font-bold tracking-tight text-[#5F8D7E] dark:text-[#8BC0AE]">
                  {simulator.cost > 0 ? `${simulator.cost.toFixed(0)}m` : '0m'}
                </span>
              </div>
            </motion.article>
          )}

          {/* PIN 4 — Compute Benchmarks Chart Pin */}
          <motion.article
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.1 }}
            className="break-inside-avoid rounded-[30px] p-7 bg-[#FFFDF9] dark:bg-[#1A1815] border border-stone-200/80 dark:border-stone-800/80 shadow-[0_12px_36px_-22px_rgba(31,27,24,0.2)] space-y-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400">
                  History Comparison
                </p>
                <h3 className="font-display text-2xl text-stone-900 dark:text-[#FAF7F2] mt-0.5">
                  Compute Speed
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                  Average C++ runtime in milliseconds
                </p>
              </div>
              <Cpu className="w-5 h-5 text-[#D4A857] shrink-0 mt-1" />
            </div>

            <div className="h-60 w-full">
              {perfLoading ? (
                <div className="h-full flex items-center justify-center text-xs text-stone-400">
                  Loading benchmarks...
                </div>
              ) : !performance || performance.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center gap-2 rounded-2xl bg-[#F6F2EB]/70 dark:bg-[#23201C] p-6">
                  <Clock className="w-6 h-6 text-stone-400" />
                  <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
                    Run algorithms on the canvas to populate speed comparisons.
                  </p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={performance} margin={{ top: 8, right: 4, left: -24, bottom: 8 }}>
                    <XAxis
                      dataKey="algorithm"
                      tick={{ fontSize: 10, fill: '#8C857B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: '#8C857B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(217, 104, 70, 0.08)', radius: 10 }}
                      contentStyle={{
                        backgroundColor: '#1C1A17',
                        border: '1px solid #332F2A',
                        borderRadius: 14,
                        fontSize: 11,
                        color: '#FAF7F2',
                      }}
                      formatter={(value: unknown) => [
                        `${parseFloat(String(value ?? 0)).toFixed(4)} ms`,
                        'Avg Time',
                      ]}
                    />
                    <Bar dataKey="avgExecutionTimeMs" radius={[10, 10, 10, 10]} maxBarSize={42}>
                      {performance.map((_: unknown, index: number) => (
                        <Cell
                          key={`bar-${index}`}
                          fill={PIN_CHART_COLORS[index % PIN_CHART_COLORS.length]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </motion.article>

          {/* PIN 5 — Editorial Spec Sheet (Complexity & Runtime Numbers) */}
          {hasAlgorithmResults && (
            <motion.article
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.12 }}
              className="break-inside-avoid rounded-[30px] p-7 bg-[#1F1D19] dark:bg-[#211E1A] text-[#F5F1EB] shadow-[0_14px_40px_-20px_rgba(0,0,0,0.45)] space-y-6"
            >
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-stone-400">
                  Engine Spec Sheet
                </p>
                <Activity className="w-4 h-4 text-[#D4A857]" />
              </div>

              <div className="space-y-5">
                <div className="pb-4 border-b border-white/10">
                  <span className="text-[11px] text-stone-400 block mb-1">Execution Time</span>
                  <div className="font-mono text-3xl font-bold tracking-tight text-[#FAF7F2]">
                    {simulator.isComputing ? (
                      <span className="text-[#D4A857] animate-pulse">Computing...</span>
                    ) : (
                      `${simulator.executionTimeMs.toFixed(4)} ms`
                    )}
                  </div>
                </div>

                <div className="pb-4 border-b border-white/10 flex items-baseline justify-between gap-4">
                  <div>
                    <span className="text-[11px] text-stone-400 block">Time Bound</span>
                    <span className="font-mono text-lg font-bold text-[#EED091]">
                      {algoMeta.timeComplexity}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-stone-400 block">Space</span>
                    <span className="font-mono text-lg font-bold text-[#9FC7B9]">
                      {algoMeta.spaceComplexity}
                    </span>
                  </div>
                </div>

                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-[11px] text-stone-400">Peak Process RSS</span>
                  <span className="font-mono text-sm font-bold text-stone-200">
                    {simulator.memoryUsageBytes > 0
                      ? `${(simulator.memoryUsageBytes / 1024).toFixed(1)} KB`
                      : '0 B (in cache)'}
                  </span>
                </div>
              </div>
            </motion.article>
          )}

          {/* PIN 6 — Traversal Coverage Ring Pin */}
          {hasAlgorithmResults && (
            <motion.article
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.14 }}
              className="break-inside-avoid rounded-[30px] p-7 bg-[#EBF2EE] dark:bg-[#192420] border border-[#C9DDD2]/70 dark:border-[#5F8D7E]/25 space-y-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#4C7A6B] dark:text-[#9FC7B9]">
                    Exploration Efficiency
                  </p>
                  <h3 className="font-display text-2xl text-stone-900 dark:text-[#FAF7F2] mt-0.5">
                    Graph Coverage
                  </h3>
                </div>
                <Layers className="w-5 h-5 text-[#5F8D7E]" />
              </div>

              <div className="flex items-center gap-6">
                <div className="relative w-28 h-28 shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 112 112">
                    <circle
                      cx="56"
                      cy="56"
                      r={ringRadius}
                      fill="none"
                      stroke="currentColor"
                      className="text-[#CDE0D5] dark:text-[#5F8D7E]/20"
                      strokeWidth="9"
                    />
                    <circle
                      cx="56"
                      cy="56"
                      r={ringRadius}
                      fill="none"
                      stroke="#5F8D7E"
                      strokeWidth="9"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="transition-all duration-700"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-display text-2xl font-semibold text-stone-900 dark:text-[#FAF7F2]">
                      {coveragePct}%
                    </span>
                    <span className="text-[9px] uppercase tracking-wider font-bold text-[#4C7A6B] dark:text-[#9FC7B9]">
                      visited
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 flex-1 text-xs">
                  <div className="flex justify-between items-baseline">
                    <span className="text-[#4E6B61] dark:text-stone-400">Nodes visited</span>
                    <span className="font-mono font-bold text-stone-900 dark:text-white">
                      {stepStats.uniqueNodesVisited} / {stats?.nodes || 0}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="text-[#4E6B61] dark:text-stone-400">Queue pops</span>
                    <span className="font-mono font-bold text-stone-900 dark:text-white">
                      {stepStats.visits}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="text-[#4E6B61] dark:text-stone-400">Edges checked</span>
                    <span className="font-mono font-bold text-stone-900 dark:text-white">
                      {stepStats.examines}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="text-[#4E6B61] dark:text-stone-400">Relaxations</span>
                    <span className="font-mono font-bold text-stone-900 dark:text-white">
                      {stepStats.relaxes + stepStats.updates}
                    </span>
                  </div>
                </div>
              </div>
            </motion.article>
          )}

          {/* PIN 7 — Infrastructure Distribution Donut Pin */}
          <motion.article
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.16 }}
            className="break-inside-avoid rounded-[30px] p-7 bg-[#FFFDF9] dark:bg-[#1A1815] border border-stone-200/80 dark:border-stone-800/80 shadow-[0_12px_36px_-22px_rgba(31,27,24,0.2)] space-y-5"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-stone-400">
                  Urban Composition
                </p>
                <h3 className="font-display text-2xl text-stone-900 dark:text-[#FAF7F2] mt-0.5">
                  Node Mix
                </h3>
              </div>
              <GitFork className="w-5 h-5 text-[#7A7FB8]" />
            </div>

            {statsLoading ? (
              <div className="h-52 flex items-center justify-center text-xs text-stone-400">
                Loading composition...
              </div>
            ) : nodeTypeData.length === 0 ? (
              <div className="h-52 flex items-center justify-center text-xs text-stone-400">
                Add nodes on the canvas to populate this pin.
              </div>
            ) : (
              <>
                <div className="relative h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={nodeTypeData}
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={82}
                        paddingAngle={4}
                        cornerRadius={6}
                        dataKey="value"
                        stroke="none"
                      >
                        {nodeTypeData.map((_, index) => (
                          <Cell
                            key={`pie-${index}`}
                            fill={PIN_CHART_COLORS[index % PIN_CHART_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#1C1A17',
                          border: '1px solid #332F2A',
                          borderRadius: 12,
                          fontSize: 11,
                          color: '#FAF7F2',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-display text-3xl font-semibold text-stone-900 dark:text-[#FAF7F2]">
                      {stats?.nodes || 0}
                    </span>
                    <span className="text-[10px] uppercase tracking-widest text-stone-400 font-bold">
                      Total
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {nodeTypeData.map((item, idx) => (
                    <span
                      key={item.name}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-[#F6F2EB] dark:bg-[#24211D] text-stone-700 dark:text-stone-300"
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{
                          backgroundColor: PIN_CHART_COLORS[idx % PIN_CHART_COLORS.length],
                        }}
                      />
                      {item.name} · <strong className="font-mono">{item.value}</strong>
                    </span>
                  ))}
                </div>
              </>
            )}
          </motion.article>

          {/* PIN 8 — Smart City Editorial Quote & Data Structures Pin */}
          <motion.article
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.18 }}
            className="break-inside-avoid rounded-[30px] p-7 bg-[#FAF3E3] dark:bg-[#241F15] border border-[#E9D9B4]/70 dark:border-[#D4A857]/25 space-y-5"
          >
            <div className="flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#8C6821] dark:text-[#EED091]">
                Real-World Role
              </p>
              <Code2 className="w-4 h-4 text-[#B68A36] dark:text-[#EED091]" />
            </div>

            <blockquote className="font-display font-medium text-lg leading-snug tracking-[-0.01em] text-stone-800 dark:text-[#F7F1E3]">
              &ldquo;{algoMeta.smartCityRole}&rdquo;
            </blockquote>

            <div className="space-y-2 pt-2 border-t border-[#E6D5AE]/70 dark:border-[#D4A857]/20">
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#8C6821]/80 dark:text-[#EED091]/80 block">
                C++20 Data Structures
              </span>
              <div className="flex flex-wrap gap-2">
                {algoMeta.dataStructures.map((ds, idx) => (
                  <span
                    key={idx}
                    className="text-[11px] font-mono px-3 py-1 rounded-full bg-white/75 dark:bg-black/25 text-stone-700 dark:text-[#F2E5C6] border border-[#E6D5AE]/80 dark:border-[#D4A857]/25"
                  >
                    {ds}
                  </span>
                ))}
              </div>
            </div>
          </motion.article>
        </div>

        {/* ───────── Full-Width Expandable Execution Trace Journal ───────── */}
        {hasAlgorithmResults && (
          <section className="rounded-[30px] bg-[#FFFDF9] dark:bg-[#1A1815] border border-stone-200/80 dark:border-stone-800/80 shadow-[0_12px_36px_-22px_rgba(31,27,24,0.2)] overflow-hidden">
            <button
              onClick={() => setShowTraceLogs(!showTraceLogs)}
              className="w-full px-7 py-5 flex items-center justify-between gap-4 text-left hover:bg-[#F6F2EB]/60 dark:hover:bg-[#221F1B] transition cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-10 h-10 rounded-full bg-[#E7F3EF] dark:bg-[#4E8A78]/20 text-[#4E8A78] flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-display text-xl text-stone-900 dark:text-[#FAF7F2] truncate">
                    Execution Trace Journal
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {formattedSteps.length} recorded C++ solver operations
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[#F6F2EB] dark:bg-[#26231E] text-stone-700 dark:text-stone-300 shrink-0">
                {showTraceLogs ? 'Hide Steps' : 'Read Journal'}
                {showTraceLogs ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </button>

            <AnimatePresence>
              {showTraceLogs && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22 }}
                  className="border-t border-stone-200/80 dark:border-stone-800 px-7 py-6 space-y-5"
                >
                  <div className="relative max-w-md">
                    <Search className="w-4 h-4 text-stone-400 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Filter steps by node, landmark, or action..."
                      className="w-full pl-11 pr-4 py-2.5 text-xs rounded-full bg-[#F6F2EB] dark:bg-[#11100E] border border-stone-200/80 dark:border-stone-700 focus:outline-none focus:border-[#4E8A78]"
                    />
                  </div>

                  <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1 scrollbar-thin">
                    {filteredSteps.length === 0 ? (
                      <div className="text-center py-8 text-xs text-stone-400">
                        No steps match &ldquo;{logSearch}&rdquo;.
                      </div>
                    ) : (
                      filteredSteps.map((step) => (
                        <div
                          key={step.index}
                          className="p-3.5 rounded-2xl bg-[#F6F2EB]/65 dark:bg-[#13110F] border border-stone-200/60 dark:border-stone-800/70 flex items-start gap-3.5"
                        >
                          <span className="font-mono text-[11px] font-bold text-stone-400 w-7 text-right pt-0.5 shrink-0">
                            {String(step.index).padStart(2, '0')}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${step.pillStyle}`}
                          >
                            {step.badge}
                          </span>
                          <span className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed flex-1">
                            {step.message}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        )}
      </div>
    </div>
  );
};
