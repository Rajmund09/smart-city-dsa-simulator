import React, { useState, useEffect, useRef } from 'react';
import { Provider } from 'react-redux';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { store, useAppSelector, useAppDispatch } from './store/store';
import { setActiveTab } from './store/workspaceSlice';
import { ControlPanel } from './components/ControlPanel';
import { GraphWorkspace } from './components/GraphWorkspace';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { AlgorithmFlowPanel } from './components/AlgorithmFlowPanel';
import { Map, BarChart2, Moon, Sun } from 'lucide-react';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

const AppContent: React.FC = () => {
  const dispatch = useAppDispatch();
  const activeTab = useAppSelector((state) => state.workspace.activeTab);
  const autoOpenAnalyticsOnProcess = useAppSelector((state) => state.workspace.autoOpenAnalyticsOnProcess);
  const simulator = useAppSelector((state) => state.simulator);
  const [darkMode, setDarkMode] = useState(true); // Dark mode by default

  // Monitor simulation lifecycle to auto-open analytics ONLY when process animation finishes
  const wasRunningRef = useRef(false);
  const wasComputingRef = useRef(false);

  useEffect(() => {
    if (simulator.isComputing) {
      wasComputingRef.current = true;
    }
    if (simulator.isRunning) {
      wasRunningRef.current = true;
    }

    // Traversal completed all steps and stopped running
    if (
      wasRunningRef.current &&
      !simulator.isRunning &&
      !simulator.isPaused &&
      simulator.steps.length > 0 &&
      simulator.currentStepIndex === simulator.steps.length - 1
    ) {
      wasRunningRef.current = false;
      wasComputingRef.current = false;

      if (autoOpenAnalyticsOnProcess) {
        const timer = setTimeout(() => {
          dispatch(setActiveTab('analytics'));
        }, 1100);
        return () => clearTimeout(timer);
      }
    }

    // Direct solver without multi-step animation
    if (
      wasComputingRef.current &&
      !simulator.isComputing &&
      !simulator.isRunning &&
      simulator.steps.length === 0 &&
      simulator.executionTimeMs > 0
    ) {
      wasComputingRef.current = false;
      if (autoOpenAnalyticsOnProcess) {
        const timer = setTimeout(() => {
          dispatch(setActiveTab('analytics'));
        }, 900);
        return () => clearTimeout(timer);
      }
    }
  }, [
    simulator.isRunning,
    simulator.isPaused,
    simulator.isComputing,
    simulator.steps.length,
    simulator.currentStepIndex,
    simulator.executionTimeMs,
    autoOpenAnalyticsOnProcess,
    dispatch,
  ]);

  // Sync dark class on html element for Tailwind
  useEffect(() => {
    const root = window.document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
    }
  }, [darkMode]);

  const tabs = [
    { id: 'workspace', label: 'Simulation Canvas', icon: Map },
    { id: 'analytics', label: 'Analytics Dashboard', icon: BarChart2 },
  ] as const;

  return (
    <div className="w-screen h-screen relative bg-slate-50 dark:bg-dark-950 transition-colors duration-300 overflow-hidden text-slate-800 dark:text-slate-200">
      
      {/* Floating Left Control Panel - only on simulation canvas to keep analytics expansive and unblocked */}
      <AnimatePresence>
        {activeTab === 'workspace' && (
          <motion.div
            key="control-panel-wrap"
            initial={{ x: -36, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: -36, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 320, damping: 30 }}
            className="relative z-20"
          >
            <ControlPanel />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Right Algorithm Trace Panel - only on simulation canvas */}
      <AnimatePresence>
        {activeTab === 'workspace' && <AlgorithmFlowPanel />}
      </AnimatePresence>

      {/* Floating Bottom Pinterest-Style Animated Pill Dock */}
      <motion.nav
        aria-label="Primary navigation"
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 p-2 rounded-full flex items-center gap-1.5 glass-dock"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const shortLabel = tab.id === 'workspace' ? 'Canvas' : 'Atlas';
          return (
            <motion.button
              key={tab.id}
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => dispatch(setActiveTab(tab.id))}
              className={`relative px-5 py-2.5 rounded-full flex items-center gap-2 text-xs font-bold tracking-wide cursor-pointer transition-colors duration-200 ${
                isActive
                  ? 'text-[#FFF8F4]'
                  : 'text-stone-300 hover:text-white light:text-stone-600'
              }`}
              style={
                !isActive && !darkMode
                  ? { color: '#4A4036' }
                  : undefined
              }
              title={tab.label}
            >
              {isActive && (
                <motion.div
                  layoutId="activeTabBg"
                  className="absolute inset-0 rounded-full bg-[#4E8A78] shadow-[0_8px_22px_-4px_rgba(78,138,120,0.6)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                />
              )}
              <Icon className="w-4 h-4 relative z-10" />
              <span className="relative z-10 font-sans">{shortLabel}</span>
            </motion.button>
          );
        })}

        <div className="w-px h-6 mx-1 bg-stone-500/25 self-center" />

        {/* Theme Toggle Pill */}
        <motion.button
          type="button"
          whileHover={{ scale: 1.08, rotate: 12 }}
          whileTap={{ scale: 0.92 }}
          onClick={() => setDarkMode(!darkMode)}
          className="w-10 h-10 rounded-full flex items-center justify-center bg-white/8 hover:bg-white/15 border border-white/10 transition cursor-pointer"
          style={
            !darkMode
              ? {
                  backgroundColor: 'rgba(246, 242, 235, 0.95)',
                  borderColor: 'rgba(62, 50, 36, 0.14)',
                }
              : undefined
          }
          title={darkMode ? 'Switch to light drafting desk' : 'Switch to emerald cutting mat'}
          aria-label="Toggle color theme"
        >
          <motion.div
            key={darkMode ? 'dark' : 'light'}
            initial={{ rotate: -90, scale: 0.5, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            {darkMode ? (
              <Sun className="w-4 h-4 text-[#F2C97D] fill-[#F2C97D]/20" />
            ) : (
              <Moon className="w-4 h-4 text-[#4E538B] fill-[#4E538B]/15" />
            )}
          </motion.div>
        </motion.button>
      </motion.nav>

      {/* Main View Area (takes up entire screen) */}
      <div className="w-full h-full absolute inset-0 z-0">
        <AnimatePresence mode="wait">
          {activeTab === 'workspace' ? (
            <motion.div
              key="workspace"
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.985 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="w-full h-full"
            >
              <GraphWorkspace />
            </motion.div>
          ) : (
            <motion.div
              key="analytics"
              initial={{ opacity: 0, scale: 0.985, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.985, y: -10 }}
              transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="w-full h-full"
            >
              <AnalyticsDashboard />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion="user" transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
          <AppContent />
        </MotionConfig>
      </QueryClientProvider>
    </Provider>
  );
}
