import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  StepForward,
  StepBack,
  Cpu,
  Layers,
  Clock,
  Activity,
  BookOpen,
  BarChart2,
  FlaskConical,
  Sliders,
  Plus,
  Trash2,
  Shuffle,
  Download,
  CheckCircle2,
  AlertCircle,
  Info,
  ArrowRight,
  GitCompare,
  Sparkles,
  Terminal,
  ShieldAlert,
  ChevronRight,
  ChevronLeft,
  Eye,
  Gauge,
  RefreshCw,
  Award,
  FileText,
  Users
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts';

// ============================================================================
// 1. TYPES & DATA STRUCTURES (Strictly scoped to the 5 required algorithms)
// ============================================================================

export type AlgorithmId = 'FCFS' | 'SJF' | 'SRTF' | 'PRIORITY' | 'RR';

export type SchedulingMode = 'NON_PREEMPTIVE' | 'PREEMPTIVE';

export type PriorityConvention = 'SMALLER_HIGHER' | 'LARGER_HIGHER';

export type ProcessState = 'NEW' | 'READY' | 'RUNNING' | 'WAITING' | 'TERMINATED';

export interface ProcessInput {
  id: string;
  arrivalTime: number;
  burstTime: number;
  priority: number;
  color: string;
}

export interface ProcessRuntime {
  id: string;
  arrivalTime: number;
  burstTime: number;
  remainingTime: number;
  basePriority: number;
  effectivePriority: number;
  state: ProcessState;
  color: string;
  firstStartTime: number | null;
  completionTime: number | null;
  waitingTime: number;
  cpuExecutedTime: number;
  programCounter: string;
  registers: { AX: string; BX: string; SP: string };
}

export interface GanttBlock {
  id: string;
  type: 'PROCESS' | 'IDLE' | 'CONTEXT_SWITCH';
  processId: string;
  label: string;
  startTime: number;
  endTime: number;
  duration: number;
  color: string;
  reason?: string;
}

export type EventCategory =
  | 'ARRIVAL'
  | 'DISPATCH'
  | 'EXECUTION'
  | 'PREEMPTION'
  | 'QUANTUM_EXPIRED'
  | 'AGING'
  | 'CONTEXT_SWITCH'
  | 'COMPLETION'
  | 'IDLE'
  | 'FINISHED';

export interface ExplanationEntry {
  time: number;
  category: EventCategory;
  message: string;
  detail?: string;
}

export interface StateTransitionInfo {
  processId: string;
  from: ProcessState;
  to: ProcessState;
  reason: string;
}

export interface SimulationSnapshot {
  stepIndex: number;
  time: number;
  cpuStatus: 'IDLE' | 'EXECUTING' | 'SWITCHING';
  runningProcessId: string | null;
  quantumRemaining: number | null;
  quantumTotal: number | null;
  readyQueue: string[]; // Ordered list of PIDs in Ready Queue
  processes: Record<string, ProcessRuntime>;
  ganttBlocks: GanttBlock[];
  logs: ExplanationEntry[];
  latestEvent: ExplanationEntry;
  activeTransition: StateTransitionInfo | null;
  completedCount: number;
  totalProcesses: number;
  contextSwitches: number;
}

export interface ProcessMetricRow {
  id: string;
  color: string;
  arrivalTime: number;
  burstTime: number;
  priority: number;
  completionTime: number;
  turnaroundTime: number;
  waitingTime: number;
  responseTime: number;
}

export interface SimulationResult {
  algorithm: AlgorithmId;
  mode: SchedulingMode;
  label: string;
  snapshots: SimulationSnapshot[];
  metricsTable: ProcessMetricRow[];
  summary: {
    avgWaitingTime: number;
    avgTurnaroundTime: number;
    avgResponseTime: number;
    cpuUtilization: number;
    throughput: number;
    totalContextSwitches: number;
    totalSimulationTime: number;
    totalBusyTime: number;
  };
}

export interface SimulationConfig {
  algorithm: AlgorithmId;
  mode: SchedulingMode; // Used for PRIORITY; fixed for others
  timeQuantum: number; // Used for RR
  priorityConvention: PriorityConvention; // Used for PRIORITY
  agingEnabled: boolean; // Used for PRIORITY
  agingInterval: number; // Boost priority every N waiting ticks
  contextSwitchTime: number; // 0, 1, or 2
}

// ============================================================================
// 2. COLOR PALETTE & PRESETS
// ============================================================================

const PROCESS_COLORS = [
  '#0D9488', // Deep Teal
  '#D97706', // Terracotta / Amber
  '#2563EB', // Academic Cobalt
  '#7C3AED', // Royal Plum
  '#E11D48', // Crimson Rose
  '#059669', // Forest Emerald
  '#4F46E5', // Deep Indigo
  '#C2410C', // Burnt Rust
  '#0891B2', // Cerulean Cyan
  '#65A30D'  // Botanical Olive
];

export const ALGORITHM_META: Record<
  AlgorithmId,
  {
    id: AlgorithmId;
    name: string;
    shortName: string;
    typeBadge: 'Non-Preemptive' | 'Preemptive' | 'Both Modes';
    defaultMode: SchedulingMode;
    tagline: string;
    description: string;
  }
> = {
  FCFS: {
    id: 'FCFS',
    name: 'First Come First Served (FCFS)',
    shortName: 'FCFS',
    typeBadge: 'Non-Preemptive',
    defaultMode: 'NON_PREEMPTIVE',
    tagline: 'Strict arrival-order FIFO execution without interruption.',
    description:
      'Processes are dispatched strictly in the order they enter the Ready Queue. Once a process acquires the CPU, it holds it until its entire CPU burst completes.'
  },
  SJF: {
    id: 'SJF',
    name: 'Shortest Job First (SJF)',
    shortName: 'SJF',
    typeBadge: 'Non-Preemptive',
    defaultMode: 'NON_PREEMPTIVE',
    tagline: 'Minimizes average waiting time among ready jobs non-preemptively.',
    description:
      'Among all processes currently present in the Ready Queue, the scheduler picks the one with the smallest total CPU burst time. Ties break via FCFS.'
  },
  SRTF: {
    id: 'SRTF',
    name: 'Shortest Remaining Time First (SRTF)',
    shortName: 'SRTF',
    typeBadge: 'Preemptive',
    defaultMode: 'PREEMPTIVE',
    tagline: 'Preemptive version of SJF that interrupts when a shorter job arrives.',
    description:
      'Whenever a new process arrives, its burst time is compared against the remaining burst time of the currently running process. If strictly shorter, the CPU preempts the running process.'
  },
  PRIORITY: {
    id: 'PRIORITY',
    name: 'Priority Scheduling',
    shortName: 'Priority',
    typeBadge: 'Both Modes',
    defaultMode: 'NON_PREEMPTIVE',
    tagline: 'Allocates CPU based on process priority rank (supports Aging).',
    description:
      'Each process is assigned a priority rank. Supports both Non-Preemptive and Preemptive modes, configurable priority ordering, and optional Aging to prevent starvation.'
  },
  RR: {
    id: 'RR',
    name: 'Round Robin (RR)',
    shortName: 'Round Robin',
    typeBadge: 'Preemptive',
    defaultMode: 'PREEMPTIVE',
    tagline: 'Time-sliced circular FIFO scheduling built for interactive responsiveness.',
    description:
      'Each process receives a fixed CPU time slice (Time Quantum). If it does not finish within the quantum, a timer interrupt preempts it and moves it to the tail of the circular Ready Queue.'
  }
};

export const PRESET_DATASETS: Record<
  string,
  { name: string; description: string; recommendedAlgo: AlgorithmId; processes: ProcessInput[] }
> = {
  standard: {
    name: 'Standard Balanced Workload',
    description: '4 staggered processes ideal for comparing all 5 algorithms clearly.',
    recommendedAlgo: 'SRTF',
    processes: [
      { id: 'P1', arrivalTime: 0, burstTime: 7, priority: 2, color: PROCESS_COLORS[0] },
      { id: 'P2', arrivalTime: 2, burstTime: 4, priority: 1, color: PROCESS_COLORS[1] },
      { id: 'P3', arrivalTime: 4, burstTime: 1, priority: 3, color: PROCESS_COLORS[2] },
      { id: 'P4', arrivalTime: 5, burstTime: 4, priority: 2, color: PROCESS_COLORS[3] }
    ]
  },
  convoy: {
    name: 'Convoy Effect Demo (FCFS vs SJF)',
    description: 'One heavy CPU-bound process (P1 = 10ms) arrives right before three short jobs.',
    recommendedAlgo: 'FCFS',
    processes: [
      { id: 'P1', arrivalTime: 0, burstTime: 10, priority: 3, color: PROCESS_COLORS[0] },
      { id: 'P2', arrivalTime: 1, burstTime: 2, priority: 2, color: PROCESS_COLORS[1] },
      { id: 'P3', arrivalTime: 2, burstTime: 1, priority: 1, color: PROCESS_COLORS[2] },
      { id: 'P4', arrivalTime: 3, burstTime: 2, priority: 2, color: PROCESS_COLORS[3] }
    ]
  },
  preemption: {
    name: 'Preemption Showcase (SRTF & Priority)',
    description: 'Staggered arrivals with progressively shorter bursts & higher priorities.',
    recommendedAlgo: 'SRTF',
    processes: [
      { id: 'P1', arrivalTime: 0, burstTime: 8, priority: 4, color: PROCESS_COLORS[0] },
      { id: 'P2', arrivalTime: 1, burstTime: 4, priority: 2, color: PROCESS_COLORS[1] },
      { id: 'P3', arrivalTime: 2, burstTime: 2, priority: 1, color: PROCESS_COLORS[2] },
      { id: 'P4', arrivalTime: 3, burstTime: 3, priority: 3, color: PROCESS_COLORS[3] }
    ]
  },
  starvation: {
    name: 'Priority Starvation & Aging',
    description: 'Low-priority P1 (Priority 5) waits while higher-priority processes keep arriving.',
    recommendedAlgo: 'PRIORITY',
    processes: [
      { id: 'P1', arrivalTime: 0, burstTime: 4, priority: 5, color: PROCESS_COLORS[0] },
      { id: 'P2', arrivalTime: 0, burstTime: 3, priority: 1, color: PROCESS_COLORS[1] },
      { id: 'P3', arrivalTime: 2, burstTime: 3, priority: 2, color: PROCESS_COLORS[2] },
      { id: 'P4', arrivalTime: 4, burstTime: 3, priority: 1, color: PROCESS_COLORS[3] },
      { id: 'P5', arrivalTime: 6, burstTime: 2, priority: 2, color: PROCESS_COLORS[4] }
    ]
  },
  roundRobin: {
    name: 'Time-Sharing Interactive Mix (RR)',
    description: '5 processes suited for testing Time Quantum q = 1, 2, 4, and 8.',
    recommendedAlgo: 'RR',
    processes: [
      { id: 'P1', arrivalTime: 0, burstTime: 5, priority: 2, color: PROCESS_COLORS[0] },
      { id: 'P2', arrivalTime: 1, burstTime: 3, priority: 1, color: PROCESS_COLORS[1] },
      { id: 'P3', arrivalTime: 2, burstTime: 6, priority: 3, color: PROCESS_COLORS[2] },
      { id: 'P4', arrivalTime: 3, burstTime: 2, priority: 2, color: PROCESS_COLORS[3] },
      { id: 'P5', arrivalTime: 4, burstTime: 4, priority: 4, color: PROCESS_COLORS[4] }
    ]
  }
};

// ============================================================================
// 3. DETERMINISTIC EVENT-DRIVEN SCHEDULING ENGINE (Pure TypeScript)
// ============================================================================

function cloneProcessesMap(src: Record<string, ProcessRuntime>): Record<string, ProcessRuntime> {
  const copy: Record<string, ProcessRuntime> = {};
  for (const key of Object.keys(src)) {
    copy[key] = {
      ...src[key],
      registers: { ...src[key].registers }
    };
  }
  return copy;
}

function cloneGantt(blocks: GanttBlock[]): GanttBlock[] {
  return blocks.map((b) => ({ ...b }));
}

function formatHex(num: number): string {
  return '0x' + Math.max(0, num).toString(16).toUpperCase().padStart(4, '0');
}

function isHigherPriority(
  candidate: ProcessRuntime,
  incumbent: ProcessRuntime,
  convention: PriorityConvention
): boolean {
  if (candidate.effectivePriority === incumbent.effectivePriority) {
    return false; // FCFS tie-breaking handled by queue order
  }
  return convention === 'SMALLER_HIGHER'
    ? candidate.effectivePriority < incumbent.effectivePriority
    : candidate.effectivePriority > incumbent.effectivePriority;
}

export function runSimulation(
  inputProcesses: ProcessInput[],
  rawConfig: SimulationConfig
): SimulationResult {
  // Enforce valid algorithm mode rules
  const effectiveMode: SchedulingMode =
    rawConfig.algorithm === 'FCFS' || rawConfig.algorithm === 'SJF'
      ? 'NON_PREEMPTIVE'
      : rawConfig.algorithm === 'SRTF' || rawConfig.algorithm === 'RR'
      ? 'PREEMPTIVE'
      : rawConfig.mode;

  const config: SimulationConfig = {
    ...rawConfig,
    mode: effectiveMode,
    timeQuantum: Math.max(1, Math.floor(rawConfig.timeQuantum || 2)),
    contextSwitchTime: Math.max(0, Math.min(5, Math.floor(rawConfig.contextSwitchTime || 0))),
    agingInterval: Math.max(1, Math.floor(rawConfig.agingInterval || 3))
  };

  // Preserve original input order for deterministic tie-breaking
  const pidOrder: Record<string, number> = {};
  inputProcesses.forEach((p, idx) => {
    pidOrder[p.id] = idx;
  });

  // Initialize runtime process structures
  const processes: Record<string, ProcessRuntime> = {};
  for (const p of inputProcesses) {
    processes[p.id] = {
      id: p.id,
      arrivalTime: p.arrivalTime,
      burstTime: p.burstTime,
      remainingTime: p.burstTime,
      basePriority: p.priority,
      effectivePriority: p.priority,
      state: 'NEW',
      color: p.color,
      firstStartTime: null,
      completionTime: null,
      waitingTime: 0,
      cpuExecutedTime: 0,
      programCounter: formatHex(0x1000 + (pidOrder[p.id] || 0) * 0x0100),
      registers: {
        AX: formatHex(0),
        BX: formatHex(p.burstTime),
        SP: formatHex(0x7ff0 - (pidOrder[p.id] || 0) * 0x0040)
      }
    };
  }

  const totalProcesses = inputProcesses.length;
  let completedCount = 0;
  let currentTime = 0;
  let runningPid: string | null = null;
  let lastExecutedPid: string | null = null;
  let quantumUsed = 0;
  let contextSwitchRemaining = 0;
  let pendingDispatchPid: string | null = null;
  let contextSwitches = 0;
  let totalBusyTime = 0;

  // Ready Queue stores PIDs in arrival / re-queue FIFO order
  const readyQueue: string[] = [];
  // Track per-process consecutive wait ticks for Aging
  const waitStreak: Record<string, number> = {};
  inputProcesses.forEach((p) => (waitStreak[p.id] = 0));

  const ganttBlocks: GanttBlock[] = [];
  const logs: ExplanationEntry[] = [];
  const snapshots: SimulationSnapshot[] = [];

  const appendGantt = (
    type: GanttBlock['type'],
    processId: string,
    label: string,
    startTime: number,
    endTime: number,
    color: string,
    reason?: string
  ) => {
    if (endTime <= startTime) return;
    const prev = ganttBlocks[ganttBlocks.length - 1];
    if (prev && prev.type === type && prev.processId === processId && prev.endTime === startTime) {
      prev.endTime = endTime;
      prev.duration = prev.endTime - prev.startTime;
    } else {
      ganttBlocks.push({
        id: `seg-${ganttBlocks.length}-${startTime}`,
        type,
        processId,
        label,
        startTime,
        endTime,
        duration: endTime - startTime,
        color,
        reason
      });
    }
  };

  const orderReadyQueueForDisplay = (): string[] => {
    if (config.algorithm === 'FCFS' || config.algorithm === 'RR') {
      return [...readyQueue];
    }
    if (config.algorithm === 'SJF') {
      return [...readyQueue].sort((a, b) => {
        const diff = processes[a].burstTime - processes[b].burstTime;
        return diff !== 0 ? diff : pidOrder[a] - pidOrder[b];
      });
    }
    if (config.algorithm === 'SRTF') {
      return [...readyQueue].sort((a, b) => {
        const diff = processes[a].remainingTime - processes[b].remainingTime;
        return diff !== 0 ? diff : pidOrder[a] - pidOrder[b];
      });
    }
    // PRIORITY
    return [...readyQueue].sort((a, b) => {
      const pa = processes[a].effectivePriority;
      const pb = processes[b].effectivePriority;
      if (pa !== pb) {
        return config.priorityConvention === 'SMALLER_HIGHER' ? pa - pb : pb - pa;
      }
      return pidOrder[a] - pidOrder[b];
    });
  };

  const recordSnapshot = (
    time: number,
    event: ExplanationEntry,
    transition: StateTransitionInfo | null
  ) => {
    logs.push(event);
    const orderedQueue = orderReadyQueueForDisplay();
    const cpuStatus: SimulationSnapshot['cpuStatus'] =
      contextSwitchRemaining > 0
        ? 'SWITCHING'
        : runningPid !== null
        ? 'EXECUTING'
        : 'IDLE';

    snapshots.push({
      stepIndex: snapshots.length,
      time,
      cpuStatus,
      runningProcessId: runningPid,
      quantumRemaining:
        config.algorithm === 'RR' && runningPid !== null
          ? Math.max(0, config.timeQuantum - quantumUsed)
          : null,
      quantumTotal: config.algorithm === 'RR' ? config.timeQuantum : null,
      readyQueue: orderedQueue,
      processes: cloneProcessesMap(processes),
      ganttBlocks: cloneGantt(ganttBlocks),
      logs: [...logs],
      latestEvent: event,
      activeTransition: transition,
      completedCount,
      totalProcesses,
      contextSwitches
    });
  };

  const selectNextFromReadyQueue = (): { pid: string; reason: string } | null => {
    if (readyQueue.length === 0) return null;

    if (config.algorithm === 'FCFS') {
      const pid = readyQueue.shift()!;
      return {
        pid,
        reason: `Selected ${pid} (arrived at t=${processes[pid].arrivalTime}) as it is at the front of the FIFO Ready Queue.`
      };
    }

    if (config.algorithm === 'RR') {
      const pid = readyQueue.shift()!;
      return {
        pid,
        reason: `Dispatched ${pid} from the front of the circular Ready Queue for a time quantum of ${config.timeQuantum} unit(s).`
      };
    }

    if (config.algorithm === 'SJF') {
      let bestIdx = 0;
      for (let i = 1; i < readyQueue.length; i++) {
        const cand = processes[readyQueue[i]];
        const best = processes[readyQueue[bestIdx]];
        if (
          cand.burstTime < best.burstTime ||
          (cand.burstTime === best.burstTime && pidOrder[cand.id] < pidOrder[best.id])
        ) {
          bestIdx = i;
        }
      }
      const [pid] = readyQueue.splice(bestIdx, 1);
      return {
        pid,
        reason: `Selected ${pid} because it has the shortest CPU burst time (${processes[pid].burstTime} units) among ready processes.`
      };
    }

    if (config.algorithm === 'SRTF') {
      let bestIdx = 0;
      for (let i = 1; i < readyQueue.length; i++) {
        const cand = processes[readyQueue[i]];
        const best = processes[readyQueue[bestIdx]];
        if (
          cand.remainingTime < best.remainingTime ||
          (cand.remainingTime === best.remainingTime && pidOrder[cand.id] < pidOrder[best.id])
        ) {
          bestIdx = i;
        }
      }
      const [pid] = readyQueue.splice(bestIdx, 1);
      return {
        pid,
        reason: `Selected ${pid} because it has the shortest remaining burst time (${processes[pid].remainingTime} units) in the Ready Queue.`
      };
    }

    // PRIORITY
    let bestIdx = 0;
    for (let i = 1; i < readyQueue.length; i++) {
      const cand = processes[readyQueue[i]];
      const best = processes[readyQueue[bestIdx]];
      if (
        isHigherPriority(cand, best, config.priorityConvention) ||
        (cand.effectivePriority === best.effectivePriority && pidOrder[cand.id] < pidOrder[best.id])
      ) {
        bestIdx = i;
      }
    }
    const [pid] = readyQueue.splice(bestIdx, 1);
    const pObj = processes[pid];
    const rankLabel =
      config.priorityConvention === 'SMALLER_HIGHER'
        ? `lowest priority number (${pObj.effectivePriority})`
        : `highest priority number (${pObj.effectivePriority})`;
    return {
      pid,
      reason: `Selected ${pid} because it holds the highest priority rank (${rankLabel}) among available processes.`
    };
  };

  // Initial snapshot at t = 0 before events
  recordSnapshot(
    0,
    {
      time: 0,
      category: 'IDLE',
      message: `Simulation initialized for ${ALGORITHM_META[config.algorithm].shortName} (${
        effectiveMode === 'PREEMPTIVE' ? 'Preemptive' : 'Non-Preemptive'
      }).`,
      detail: `${totalProcesses} process(es) loaded. Context switch overhead = ${config.contextSwitchTime} unit(s).`
    },
    null
  );

  // Safety bound against infinite loops
  const MAX_TIME = 500;

  while (completedCount < totalProcesses && currentTime < MAX_TIME) {
    // ------------------------------------------------------------------------
    // PHASE A: Admit any processes arriving at `currentTime`
    // ------------------------------------------------------------------------
    const arrivalsNow = inputProcesses
      .filter((p) => p.arrivalTime === currentTime)
      .sort((a, b) => pidOrder[a.id] - pidOrder[b.id]);

    for (const arr of arrivalsNow) {
      const proc = processes[arr.id];
      proc.state = 'READY';
      readyQueue.push(proc.id);
      waitStreak[proc.id] = 0;

      recordSnapshot(
        currentTime,
        {
          time: currentTime,
          category: 'ARRIVAL',
          message: `At t = ${currentTime}, ${proc.id} arrived (Burst = ${proc.burstTime}, Priority = ${proc.effectivePriority}) and entered the Ready Queue.`,
          detail: `State transition: NEW → READY (Process admitted by short-term scheduler).`
        },
        {
          processId: proc.id,
          from: 'NEW',
          to: 'READY',
          reason: 'Process Admitted'
        }
      );
    }

    // ------------------------------------------------------------------------
    // PHASE B: Handle ongoing Context Switch if any
    // ------------------------------------------------------------------------
    if (contextSwitchRemaining > 0) {
      appendGantt(
        'CONTEXT_SWITCH',
        'CS',
        'CS',
        currentTime,
        currentTime + 1,
        '#64748B',
        `Saving previous PCB & restoring ${pendingDispatchPid} PCB`
      );
      contextSwitchRemaining -= 1;

      // Increment waiting time for processes sitting in Ready Queue
      for (const rPid of readyQueue) {
        processes[rPid].waitingTime += 1;
      }

      const nextTime = currentTime + 1;
      if (contextSwitchRemaining === 0 && pendingDispatchPid) {
        const nextProc = processes[pendingDispatchPid];
        runningPid = pendingDispatchPid;
        pendingDispatchPid = null;
        quantumUsed = 0;
        nextProc.state = 'RUNNING';
        if (nextProc.firstStartTime === null) {
          nextProc.firstStartTime = nextTime;
        }

        recordSnapshot(
          nextTime,
          {
            time: nextTime,
            category: 'DISPATCH',
            message: `Context switch completed at t = ${nextTime}. Dispatcher allocated CPU to ${runningPid}.`,
            detail: `State transition: READY → RUNNING for ${runningPid}.`
          },
          {
            processId: runningPid,
            from: 'READY',
            to: 'RUNNING',
            reason: 'Scheduler Dispatch'
          }
        );
      } else {
        recordSnapshot(
          nextTime,
          {
            time: nextTime,
            category: 'CONTEXT_SWITCH',
            message: `CPU performing context switch overhead (${currentTime} → ${nextTime}) before dispatching ${pendingDispatchPid}.`,
            detail: `Saving old register state and loading ${pendingDispatchPid}'s Process Control Block (PCB).`
          },
          null
        );
      }

      currentTime = nextTime;
      continue;
    }

    // ------------------------------------------------------------------------
    // PHASE C: Preemption checks on currently running process (at start of tick)
    // ------------------------------------------------------------------------
    if (runningPid !== null) {
      const currentProc = processes[runningPid];

      // 1. Round Robin Quantum Expiration check
      if (config.algorithm === 'RR' && quantumUsed >= config.timeQuantum) {
        const preemptedId = runningPid;
        currentProc.state = 'READY';
        readyQueue.push(preemptedId);
        waitStreak[preemptedId] = 0;
        lastExecutedPid = preemptedId;
        runningPid = null;
        quantumUsed = 0;

        recordSnapshot(
          currentTime,
          {
            time: currentTime,
            category: 'QUANTUM_EXPIRED',
            message: `Time Quantum (${config.timeQuantum}) expired for ${preemptedId} at t = ${currentTime}. Remaining burst = ${currentProc.remainingTime}.`,
            detail: `${preemptedId} is preempted (RUNNING → READY) and placed at the tail of the circular Ready Queue.`
          },
          {
            processId: preemptedId,
            from: 'RUNNING',
            to: 'READY',
            reason: 'Time Quantum Expired'
          }
        );
      }
      // 2. SRTF Preemption check (if a ready process has strictly shorter remaining time)
      else if (config.algorithm === 'SRTF' && readyQueue.length > 0) {
        let shortestReadyId: string | null = null;
        for (const rPid of readyQueue) {
          const cand = processes[rPid];
          if (cand.remainingTime < currentProc.remainingTime) {
            if (
              shortestReadyId === null ||
              cand.remainingTime < processes[shortestReadyId].remainingTime ||
              (cand.remainingTime === processes[shortestReadyId].remainingTime &&
                pidOrder[cand.id] < pidOrder[shortestReadyId])
            ) {
              shortestReadyId = rPid;
            }
          }
        }

        if (shortestReadyId !== null) {
          const preemptedId = runningPid;
          const challenger = processes[shortestReadyId];
          currentProc.state = 'READY';
          readyQueue.push(preemptedId);
          waitStreak[preemptedId] = 0;
          lastExecutedPid = preemptedId;
          runningPid = null;

          recordSnapshot(
            currentTime,
            {
              time: currentTime,
              category: 'PREEMPTION',
              message: `SRTF Preemption at t = ${currentTime}: ${challenger.id} (remaining = ${challenger.remainingTime}) is shorter than running ${preemptedId} (remaining = ${currentProc.remainingTime}).`,
              detail: `${preemptedId} is interrupted (RUNNING → READY) and its remaining burst (${currentProc.remainingTime}) is saved in its PCB.`
            },
            {
              processId: preemptedId,
              from: 'RUNNING',
              to: 'READY',
              reason: `Preempted by ${challenger.id}`
            }
          );
        }
      }
      // 3. Preemptive Priority check
      else if (
        config.algorithm === 'PRIORITY' &&
        config.mode === 'PREEMPTIVE' &&
        readyQueue.length > 0
      ) {
        let highestReadyId: string | null = null;
        for (const rPid of readyQueue) {
          const cand = processes[rPid];
          if (isHigherPriority(cand, currentProc, config.priorityConvention)) {
            if (
              highestReadyId === null ||
              isHigherPriority(cand, processes[highestReadyId], config.priorityConvention) ||
              (cand.effectivePriority === processes[highestReadyId].effectivePriority &&
                pidOrder[cand.id] < pidOrder[highestReadyId])
            ) {
              highestReadyId = rPid;
            }
          }
        }

        if (highestReadyId !== null) {
          const preemptedId = runningPid;
          const challenger = processes[highestReadyId];
          currentProc.state = 'READY';
          readyQueue.push(preemptedId);
          waitStreak[preemptedId] = 0;
          lastExecutedPid = preemptedId;
          runningPid = null;

          recordSnapshot(
            currentTime,
            {
              time: currentTime,
              category: 'PREEMPTION',
              message: `Priority Preemption at t = ${currentTime}: ${challenger.id} (Priority ${challenger.effectivePriority}) preempts running ${preemptedId} (Priority ${currentProc.effectivePriority}).`,
              detail: `${preemptedId} returns to Ready Queue (RUNNING → READY) with remaining burst = ${currentProc.remainingTime}.`
            },
            {
              processId: preemptedId,
              from: 'RUNNING',
              to: 'READY',
              reason: `Preempted by higher-priority ${challenger.id}`
            }
          );
        }
      }
    }

    // ------------------------------------------------------------------------
    // PHASE D: Dispatch a process if CPU is free
    // ------------------------------------------------------------------------
    if (runningPid === null && readyQueue.length > 0) {
      const selection = selectNextFromReadyQueue();
      if (selection) {
        const { pid, reason } = selection;
        const needsContextSwitch =
          config.contextSwitchTime > 0 &&
          lastExecutedPid !== null &&
          lastExecutedPid !== pid;

        if (needsContextSwitch) {
          contextSwitches += 1;
          contextSwitchRemaining = config.contextSwitchTime;
          pendingDispatchPid = pid;

          recordSnapshot(
            currentTime,
            {
              time: currentTime,
              category: 'CONTEXT_SWITCH',
              message: `Scheduler selected ${pid} at t = ${currentTime}. Initiating Context Switch (${config.contextSwitchTime} unit overhead) from ${lastExecutedPid} to ${pid}.`,
              detail: reason
            },
            null
          );
          // Immediately re-enter loop at same `currentTime` so Phase B consumes the context switch tick
          continue;
        } else {
          if (lastExecutedPid !== null && lastExecutedPid !== pid) {
            contextSwitches += 1;
          }
          runningPid = pid;
          quantumUsed = 0;
          const proc = processes[pid];
          proc.state = 'RUNNING';
          waitStreak[pid] = 0;
          if (proc.firstStartTime === null) {
            proc.firstStartTime = currentTime;
          }

          recordSnapshot(
            currentTime,
            {
              time: currentTime,
              category: 'DISPATCH',
              message: `At t = ${currentTime}, CPU dispatched ${pid}. ${reason}`,
              detail: `State transition: READY → RUNNING. Remaining burst = ${proc.remainingTime}.`
            },
            {
              processId: pid,
              from: 'READY',
              to: 'RUNNING',
              reason: 'Scheduler Dispatch'
            }
          );
        }
      }
    }

    // ------------------------------------------------------------------------
    // PHASE E: Advance 1 CPU clock tick [currentTime -> currentTime + 1]
    // ------------------------------------------------------------------------
    const nextTime = currentTime + 1;

    if (runningPid !== null) {
      const activeProc = processes[runningPid];
      activeProc.remainingTime -= 1;
      activeProc.cpuExecutedTime += 1;
      quantumUsed += 1;
      totalBusyTime += 1;
      activeProc.programCounter = formatHex(
        parseInt(activeProc.programCounter, 16) + 4
      );
      activeProc.registers = {
        AX: formatHex(activeProc.cpuExecutedTime * 16),
        BX: formatHex(activeProc.remainingTime),
        SP: activeProc.registers.SP
      };

      appendGantt(
        'PROCESS',
        activeProc.id,
        activeProc.id,
        currentTime,
        nextTime,
        activeProc.color,
        `Executing ${activeProc.id}`
      );

      // Update waiting time and Aging for processes waiting in Ready Queue
      const agedMessages: string[] = [];
      for (const rPid of readyQueue) {
        const wProc = processes[rPid];
        wProc.waitingTime += 1;
        waitStreak[rPid] = (waitStreak[rPid] || 0) + 1;

        if (
          config.algorithm === 'PRIORITY' &&
          config.agingEnabled &&
          waitStreak[rPid] >= config.agingInterval
        ) {
          waitStreak[rPid] = 0;
          const oldPrio = wProc.effectivePriority;
          if (config.priorityConvention === 'SMALLER_HIGHER' && wProc.effectivePriority > 1) {
            wProc.effectivePriority -= 1;
            agedMessages.push(`${rPid} (${oldPrio} → ${wProc.effectivePriority})`);
          } else if (config.priorityConvention === 'LARGER_HIGHER') {
            wProc.effectivePriority += 1;
            agedMessages.push(`${rPid} (${oldPrio} → ${wProc.effectivePriority})`);
          }
        }
      }

      if (agedMessages.length > 0) {
        recordSnapshot(
          nextTime,
          {
            time: nextTime,
            category: 'AGING',
            message: `Aging Boost at t = ${nextTime}: Priority increased for waiting process(es) ${agedMessages.join(', ')} to prevent starvation.`,
            detail: `Processes waiting in Ready Queue for ${config.agingInterval} time units receive a gradual priority boost.`
          },
          null
        );
      }

      // Check if running process finished its CPU burst at `nextTime`
      if (activeProc.remainingTime === 0) {
        const finishedId = runningPid;
        activeProc.state = 'TERMINATED';
        activeProc.completionTime = nextTime;
        completedCount += 1;
        lastExecutedPid = finishedId;
        runningPid = null;
        quantumUsed = 0;

        const tat = nextTime - activeProc.arrivalTime;
        const wt = tat - activeProc.burstTime;

        recordSnapshot(
          nextTime,
          {
            time: nextTime,
            category: 'COMPLETION',
            message: `Process ${finishedId} completed its CPU burst at t = ${nextTime}! (TAT = ${tat}, WT = ${wt}).`,
            detail: `State transition: RUNNING → TERMINATED. ${completedCount}/${totalProcesses} processes finished.`
          },
          {
            processId: finishedId,
            from: 'RUNNING',
            to: 'TERMINATED',
            reason: 'CPU Burst Completed'
          }
        );
      } else if (agedMessages.length === 0) {
        recordSnapshot(
          nextTime,
          {
            time: nextTime,
            category: 'EXECUTION',
            message: `${activeProc.id} executed from t = ${currentTime} to ${nextTime}. Remaining burst = ${activeProc.remainingTime}.`,
            detail:
              config.algorithm === 'RR'
                ? `Quantum used: ${quantumUsed}/${config.timeQuantum}. Ready Queue: [${
                    orderReadyQueueForDisplay().join(', ') || 'Empty'
                  }].`
                : `Ready Queue waiting: [${orderReadyQueueForDisplay().join(', ') || 'Empty'}].`
          },
          null
        );
      }
    } else {
      // CPU is IDLE during [currentTime, nextTime]
      appendGantt(
        'IDLE',
        'IDLE',
        'IDLE',
        currentTime,
        nextTime,
        '#E7E2D8',
        'No processes in Ready Queue'
      );

      recordSnapshot(
        nextTime,
        {
          time: nextTime,
          category: 'IDLE',
          message: `CPU Idle from t = ${currentTime} to ${nextTime}. Ready Queue is empty; waiting for future process arrivals.`,
          detail: `No ready processes are available in memory to execute.`
        },
        null
      );
    }

    currentTime = nextTime;
  }

  // Final completion summary snapshot
  const totalSimulationTime = Math.max(1, currentTime);
  const metricsTable: ProcessMetricRow[] = inputProcesses.map((p) => {
    const rt = processes[p.id];
    const ct = rt.completionTime ?? currentTime;
    const tat = ct - p.arrivalTime;
    const wt = Math.max(0, tat - p.burstTime);
    const resp = (rt.firstStartTime ?? p.arrivalTime) - p.arrivalTime;
    return {
      id: p.id,
      color: p.color,
      arrivalTime: p.arrivalTime,
      burstTime: p.burstTime,
      priority: p.priority,
      completionTime: ct,
      turnaroundTime: tat,
      waitingTime: wt,
      responseTime: resp
    };
  });

  const n = Math.max(1, metricsTable.length);
  const sumWT = metricsTable.reduce((acc, r) => acc + r.waitingTime, 0);
  const sumTAT = metricsTable.reduce((acc, r) => acc + r.turnaroundTime, 0);
  const sumRT = metricsTable.reduce((acc, r) => acc + r.responseTime, 0);

  return {
    algorithm: config.algorithm,
    mode: effectiveMode,
    label:
      config.algorithm === 'PRIORITY'
        ? `Priority (${effectiveMode === 'PREEMPTIVE' ? 'Preemptive' : 'Non-Preemptive'})`
        : config.algorithm === 'RR'
        ? `Round Robin (q=${config.timeQuantum})`
        : ALGORITHM_META[config.algorithm].shortName,
    snapshots,
    metricsTable,
    summary: {
      avgWaitingTime: Number((sumWT / n).toFixed(2)),
      avgTurnaroundTime: Number((sumTAT / n).toFixed(2)),
      avgResponseTime: Number((sumRT / n).toFixed(2)),
      cpuUtilization: Number(((totalBusyTime / totalSimulationTime) * 100).toFixed(1)),
      throughput: Number((totalProcesses / totalSimulationTime).toFixed(3)),
      totalContextSwitches: contextSwitches,
      totalSimulationTime,
      totalBusyTime
    }
  };
}

// ============================================================================
// 4. LEARNING CENTER CONTENT (All 12 Required Lessons)
// ============================================================================

interface LessonItem {
  id: number;
  title: string;
  category: string;
  definition: string;
  workingPrinciple: string;
  stepByStepExample: string[];
  ganttExample: { label: string; start: number; end: number; color: string }[];
  advantages: string[];
  disadvantages: string[];
  examPoints: string[];
}

const LEARNING_LESSONS: LessonItem[] = [
  {
    id: 1,
    title: '1. What is CPU Scheduling?',
    category: 'Core Concept',
    definition:
      'CPU Scheduling is the fundamental Operating System mechanism of determining which process in the Ready Queue will be allocated the CPU core for execution when the CPU becomes free.',
    workingPrinciple:
      'In a multiprogramming operating system, multiple processes reside in main memory simultaneously. Whenever a running process waits for I/O or terminates, the short-term scheduler selects another ready process using a scheduling policy to maximize CPU utilization and responsiveness.',
    stepByStepExample: [
      'Step 1: Multiple programs (P1, P2, P3) are loaded into main memory and placed in the Ready Queue.',
      'Step 2: P1 executes on the CPU until it either finishes its CPU burst, requests I/O, or is interrupted by a timer.',
      'Step 3: The CPU Scheduler inspects the Ready Queue and picks P2 according to the active algorithm.',
      'Step 4: The Dispatcher performs a context switch and hands control of the CPU to P2.'
    ],
    ganttExample: [
      { label: 'P1', start: 0, end: 4, color: '#0D9488' },
      { label: 'P2', start: 4, end: 7, color: '#D97706' },
      { label: 'P3', start: 7, end: 10, color: '#2563EB' }
    ],
    advantages: [
      'Prevents the CPU from sitting idle while processes wait for slow I/O devices.',
      'Enables multitasking and fair sharing of processor resources among multiple users/apps.',
      'Improves overall system throughput and user interactivity.'
    ],
    disadvantages: [
      'Selecting the next process and switching contexts introduces minor CPU overhead.',
      'Poorly chosen policies can cause convoy effects or starvation of certain processes.'
    ],
    examPoints: [
      'The Short-Term Scheduler (CPU Scheduler) makes scheduling decisions milliseconds apart.',
      'CPU-I/O Burst Cycle: Process execution alternates between a CPU burst and an I/O burst.',
      'CPU scheduling is the basis of multiprogrammed operating systems.'
    ]
  },
  {
    id: 2,
    title: '2. What is Preemptive Scheduling?',
    category: 'Scheduling Paradigm',
    definition:
      'Preemptive Scheduling is a CPU allocation strategy in which the Operating System can forcibly interrupt and suspend a currently running process before its CPU burst completes, returning it to the Ready Queue.',
    workingPrinciple:
      'Preemption occurs on hardware timer interrupts (e.g., Round Robin quantum expiry) or when a higher-priority/shorter process arrives in the Ready Queue (e.g., SRTF, Preemptive Priority). The running process state is saved in its PCB and resumed later.',
    stepByStepExample: [
      'Step 1: At t = 0, P1 (Burst = 8) starts executing on the CPU.',
      'Step 2: At t = 2, P2 (Burst = 3) arrives. P1 has 6 units remaining.',
      'Step 3: Under SRTF, since 3 < 6, the OS interrupts P1 at t = 2 and saves P1’s remaining burst (6) in its PCB.',
      'Step 4: P2 executes from t = 2 to t = 5, after which P1 resumes for its remaining 6 units (t = 5 to 11).'
    ],
    ganttExample: [
      { label: 'P1', start: 0, end: 2, color: '#0D9488' },
      { label: 'P2', start: 2, end: 5, color: '#D97706' },
      { label: 'P1 (Resumed)', start: 5, end: 11, color: '#0D9488' }
    ],
    advantages: [
      'Guarantees fast response times for interactive and real-time tasks.',
      'Prevents a single long CPU-bound process from monopolizing the processor.'
    ],
    disadvantages: [
      'Higher context-switching overhead due to frequent interruptions.',
      'Requires synchronization mechanisms (mutexes/semaphores) when processes share data.'
    ],
    examPoints: [
      'Preemptive algorithms in our syllabus: SRTF, Preemptive Priority, and Round Robin.',
      'Scheduling decisions happen when a process switches from Running → Ready or Waiting → Ready.'
    ]
  },
  {
    id: 3,
    title: '3. What is Non-Preemptive Scheduling?',
    category: 'Scheduling Paradigm',
    definition:
      'Non-Preemptive (Cooperative) Scheduling is a strategy where once the CPU has been allocated to a process, the process keeps the CPU until it releases it either by terminating or by switching to the Waiting state.',
    workingPrinciple:
      'The Operating System never forcibly takes the CPU away from an active process. Even if an urgent or very short process arrives in the Ready Queue, it must wait until the currently running process finishes its CPU burst.',
    stepByStepExample: [
      'Step 1: At t = 0, P1 (Burst = 8) arrives and is dispatched to the CPU.',
      'Step 2: At t = 2, P2 (Burst = 2) arrives and enters the Ready Queue.',
      'Step 3: Because scheduling is non-preemptive, P1 continues uninterrupted until t = 8.',
      'Step 4: Only at t = 8 does the scheduler select P2 to run from t = 8 to t = 10.'
    ],
    ganttExample: [
      { label: 'P1 (Uninterrupted)', start: 0, end: 8, color: '#0D9488' },
      { label: 'P2', start: 8, end: 10, color: '#D97706' }
    ],
    advantages: [
      'Minimal context-switching overhead because processes run to burst completion.',
      'Simple to implement and avoids race conditions on kernel data structures.'
    ],
    disadvantages: [
      'Poor response time for short or interactive processes stuck behind long jobs.',
      'Unsuitable for time-sharing or real-time systems.'
    ],
    examPoints: [
      'Non-preemptive algorithms: FCFS, SJF, and Non-Preemptive Priority Scheduling.',
      'Scheduling decisions occur ONLY when a process moves from Running → Waiting or Running → Terminated.'
    ]
  },
  {
    id: 4,
    title: '4. Difference between Preemptive and Non-Preemptive Scheduling',
    category: 'Comparative Theory',
    definition:
      'The core difference lies in whether the Operating System can forcibly reclaim the CPU from an executing process before its CPU burst ends.',
    workingPrinciple:
      'Preemptive scheduling prioritizes responsiveness and fairness via interrupts and context switches, whereas Non-Preemptive scheduling prioritizes low overhead and simplicity by letting active bursts run to completion.',
    stepByStepExample: [
      'Workload: P1 (AT=0, BT=6) and P2 (AT=1, BT=2).',
      'Non-Preemptive (SJF): P1 runs 0→6, then P2 runs 6→8. P2 Response Time = 6 - 1 = 5.',
      'Preemptive (SRTF): P1 runs 0→1, P2 preempts and runs 1→3, P1 resumes 3→8. P2 Response Time = 1 - 1 = 0.',
      'Notice how preemption reduced P2’s waiting/response time at the cost of 1 extra context switch.'
    ],
    ganttExample: [
      { label: 'P1 (0-1)', start: 0, end: 1, color: '#0D9488' },
      { label: 'P2 (Preempts)', start: 1, end: 3, color: '#D97706' },
      { label: 'P1 (3-8)', start: 3, end: 8, color: '#0D9488' }
    ],
    advantages: [
      'Preemptive excels in interactive/multi-user OS (Windows, Linux, macOS).',
      'Non-Preemptive excels in simple batch systems with predictable execution times.'
    ],
    disadvantages: [
      'Preemptive incurs PCB save/restore overhead and concurrency complexity.',
      'Non-Preemptive suffers from Convoy Effect and high tail latency.'
    ],
    examPoints: [
      'Always compare across 5 dimensions in exams: CPU Allocation, Interrupts, Overhead, Response Time, and Examples.',
      'FCFS is strictly Non-Preemptive; Round Robin is strictly Preemptive.'
    ]
  },
  {
    id: 5,
    title: '5. FCFS (First Come First Served)',
    category: 'Scheduling Algorithm',
    definition:
      'First Come First Served (FCFS) is the simplest non-preemptive CPU scheduling algorithm that allocates the CPU to processes strictly in the order of their arrival in the Ready Queue.',
    workingPrinciple:
      'FCFS manages the Ready Queue as a standard FIFO (First-In, First-Out) queue. When a process enters the Ready Queue, its PCB is linked to the tail. When the CPU is free, the process at the head is dispatched and runs until completion.',
    stepByStepExample: [
      'Processes: P1 (AT=0, BT=5), P2 (AT=1, BT=3), P3 (AT=2, BT=2).',
      'At t=0: Only P1 is ready. P1 runs from 0 to 5 (CT=5, TAT=5, WT=0).',
      'At t=5: P2 arrived before P3, so P2 runs from 5 to 8 (CT=8, TAT=7, WT=4).',
      'At t=8: P3 runs from 8 to 10 (CT=10, TAT=8, WT=6). Average WT = (0+4+6)/3 = 3.33.'
    ],
    ganttExample: [
      { label: 'P1', start: 0, end: 5, color: '#0D9488' },
      { label: 'P2', start: 5, end: 8, color: '#D97706' },
      { label: 'P3', start: 8, end: 10, color: '#2563EB' }
    ],
    advantages: [
      'Extremely easy to understand and implement using a simple FIFO queue.',
      'Zero starvation: every process eventually gets executed.'
    ],
    disadvantages: [
      'Suffers from the Convoy Effect: short processes wait behind one long CPU-bound process.',
      'High average waiting time when burst times vary widely.'
    ],
    examPoints: [
      'FCFS is ALWAYS Non-Preemptive.',
      'Convoy Effect is the signature weakness of FCFS — be ready to illustrate it with a numerical example.'
    ]
  },
  {
    id: 6,
    title: '6. SJF (Shortest Job First)',
    category: 'Scheduling Algorithm',
    definition:
      'Shortest Job First (SJF) is a non-preemptive scheduling algorithm that selects the waiting process with the smallest total CPU burst time to execute next.',
    workingPrinciple:
      'When the CPU becomes available, the scheduler scans all processes currently in the Ready Queue and picks the one with the minimum burst time. If two processes have identical burst times, FCFS breaks the tie.',
    stepByStepExample: [
      'Processes: P1 (AT=0, BT=6), P2 (AT=1, BT=2), P3 (AT=2, BT=3).',
      'At t=0: Only P1 has arrived, so P1 must start and runs non-preemptively from 0 to 6.',
      'At t=6: Both P2 (BT=2) and P3 (BT=3) are ready. SJF picks P2 (2 < 3) to run from 6 to 8.',
      'At t=8: P3 runs from 8 to 11. Average WT = (0 + 5 + 6)/3 = 3.67.'
    ],
    ganttExample: [
      { label: 'P1', start: 0, end: 6, color: '#0D9488' },
      { label: 'P2', start: 6, end: 8, color: '#D97706' },
      { label: 'P3', start: 8, end: 11, color: '#2563EB' }
    ],
    advantages: [
      'Provably optimal for minimizing average waiting time among non-preemptive algorithms.',
      'Eliminates the convoy effect once short jobs are in the Ready Queue.'
    ],
    disadvantages: [
      'Can cause Starvation of long jobs if short jobs continuously arrive.',
      'Exact future CPU burst length is unknown in real systems (must be estimated via exponential averaging).'
    ],
    examPoints: [
      'SJF only considers processes that have ALREADY arrived by the decision time.',
      'Exponential Averaging formula: τ(n+1) = α·t(n) + (1 - α)·τ(n).'
    ]
  },
  {
    id: 7,
    title: '7. SRTF (Shortest Remaining Time First)',
    category: 'Scheduling Algorithm',
    definition:
      'Shortest Remaining Time First (SRTF) is the preemptive counterpart of SJF, where the CPU is always allocated to the available process with the smallest remaining CPU burst time.',
    workingPrinciple:
      'Whenever a new process arrives in the Ready Queue, the scheduler compares its burst time with the remaining burst time of the currently running process. If the new arrival has a strictly smaller remaining time, the running process is preempted.',
    stepByStepExample: [
      'Processes: P1 (AT=0, BT=6), P2 (AT=1, BT=2), P3 (AT=2, BT=3).',
      't=0..1: P1 runs for 1 unit (remaining = 5).',
      't=1: P2 arrives (BT=2 < 5). P1 is preempted! P2 runs 1..3 and completes.',
      't=3: Ready queue has P1 (rem=5) and P3 (rem=3). P3 runs 3..6 and completes.',
      't=6..11: P1 resumes and finishes. Average WT = ((6-1) + 0 + (3-2))/3 = 2.0.'
    ],
    ganttExample: [
      { label: 'P1', start: 0, end: 1, color: '#0D9488' },
      { label: 'P2', start: 1, end: 3, color: '#D97706' },
      { label: 'P3', start: 3, end: 6, color: '#2563EB' },
      { label: 'P1', start: 6, end: 11, color: '#0D9488' }
    ],
    advantages: [
      'Achieves the theoretical minimum average waiting time across all scheduling algorithms.',
      'Short interactive processes execute almost immediately upon arrival.'
    ],
    disadvantages: [
      'Severe starvation risk for long CPU-bound processes.',
      'Higher context-switch overhead than non-preemptive SJF.'
    ],
    examPoints: [
      'SRTF is strictly Preemptive.',
      'A tie between the running process and a newly arrived process does NOT cause preemption (FCFS tie-breaker keeps the running process).'
    ]
  },
  {
    id: 8,
    title: '8. Priority Scheduling',
    category: 'Scheduling Algorithm',
    definition:
      'Priority Scheduling associates a priority rank with every process and allocates the CPU to the ready process with the highest priority.',
    workingPrinciple:
      'Convention must be defined (typically smaller integer = higher priority, e.g., 1 > 5). In Non-Preemptive mode, the highest-priority ready job runs until completion. In Preemptive mode, a newly arrived higher-priority job immediately preempts the running process.',
    stepByStepExample: [
      'Convention: Smaller number = Higher priority. P1 (AT=0, BT=4, Prio=3), P2 (AT=1, BT=2, Prio=1).',
      'Preemptive Mode: P1 runs 0..1. At t=1, P2 (Prio=1 < 3) arrives and preempts P1.',
      'P2 runs 1..3 and finishes. P1 resumes 3..6 and finishes.',
      'Aging Solution: If a low-priority process waits every N ticks, decrease its priority number by 1 so it eventually runs.'
    ],
    ganttExample: [
      { label: 'P1 (Prio 3)', start: 0, end: 1, color: '#0D9488' },
      { label: 'P2 (Prio 1)', start: 1, end: 3, color: '#D97706' },
      { label: 'P1 (Resumed)', start: 3, end: 6, color: '#0D9488' }
    ],
    advantages: [
      'Allows critical system or real-time tasks to bypass routine background jobs.',
      'Supports both Preemptive and Non-Preemptive configurations.'
    ],
    disadvantages: [
      'Indefinite Blocking (Starvation): Low-priority processes may wait forever if high-priority jobs keep arriving.',
      'Priority Inversion can occur when a high-priority task waits on a lock held by a low-priority task.'
    ],
    examPoints: [
      'SJF is a special case of Priority Scheduling where priority = inverse of predicted burst time.',
      'Starvation is solved using Aging (gradually increasing the priority of processes waiting in the system).'
    ]
  },
  {
    id: 9,
    title: '9. Round Robin (RR)',
    category: 'Scheduling Algorithm',
    definition:
      'Round Robin (RR) is a preemptive scheduling algorithm designed specifically for time-sharing systems, assigning each process a small, fixed unit of CPU time called a Time Quantum (q).',
    workingPrinciple:
      'The Ready Queue is treated as a circular FIFO queue. The scheduler picks the head process and sets a hardware timer for 1 time quantum. If the process finishes early, it releases the CPU; otherwise, the timer interrupts it and moves it to the tail of the Ready Queue.',
    stepByStepExample: [
      'Processes (all AT=0): P1 (BT=5), P2 (BT=3), P3 (BT=2). Time Quantum q = 2.',
      '0..2: P1 runs 2 units (rem=3), preempted → back of queue [P2, P3, P1].',
      '2..4: P2 runs 2 units (rem=1), preempted → back of queue [P3, P1, P2].',
      '4..6: P3 runs 2 units (rem=0), completes! Queue: [P1, P2].',
      '6..8: P1 runs 2 (rem=1) → [P2, P1]. 8..9: P2 completes. 9..10: P1 completes.'
    ],
    ganttExample: [
      { label: 'P1', start: 0, end: 2, color: '#0D9488' },
      { label: 'P2', start: 2, end: 4, color: '#D97706' },
      { label: 'P3', start: 4, end: 6, color: '#2563EB' },
      { label: 'P1', start: 6, end: 8, color: '#0D9488' },
      { label: 'P2', start: 8, end: 9, color: '#D97706' },
      { label: 'P1', start: 9, end: 10, color: '#0D9488' }
    ],
    advantages: [
      'Excellent response time and fairness: every process gets regular CPU slices.',
      'Zero starvation because of cyclic FIFO rotation.'
    ],
    disadvantages: [
      'Performance depends heavily on the size of Time Quantum q.',
      'Very small q causes excessive context-switch overhead; very large q degenerates into FCFS.'
    ],
    examPoints: [
      'Rule of thumb: 80% of CPU bursts should be shorter than the time quantum.',
      'If q → ∞, Round Robin becomes identical to FCFS.'
    ]
  },
  {
    id: 10,
    title: '10. Context Switching',
    category: 'OS Mechanism',
    definition:
      'Context Switching is the procedure of saving the execution state (context) of the currently running process into its Process Control Block (PCB) and loading the saved state of the next scheduled process.',
    workingPrinciple:
      'When switching from Process P0 to Process P1, the kernel saves P0’s Program Counter, CPU registers, and memory management info into PCB0, updates P0’s state to Ready/Waiting, and restores PCB1 into hardware registers.',
    stepByStepExample: [
      'Step 1: P0 is executing on the CPU; an interrupt or system call triggers the OS kernel.',
      'Step 2: OS saves P0’s current registers and Program Counter into PCB0.',
      'Step 3: CPU remains unavailable for user work during context-switch latency.',
      'Step 4: OS loads P1’s saved Program Counter and registers from PCB1 and resumes P1.'
    ],
    ganttExample: [
      { label: 'P0', start: 0, end: 3, color: '#0D9488' },
      { label: 'CS (Overhead)', start: 3, end: 4, color: '#B45309' },
      { label: 'P1', start: 4, end: 7, color: '#2563EB' }
    ],
    advantages: [
      'Enables multitasking and preemptive scheduling on a single CPU core.'
    ],
    disadvantages: [
      'Pure overhead: the system does no useful user computation while switching contexts.',
      'Flushes CPU caches and TLB entries, causing indirect performance penalties.'
    ],
    examPoints: [
      'Context-switch time is pure overhead and typically ranges from a few microseconds to nanoseconds depending on hardware register sets.',
      'Context-switch time is NOT counted as process burst execution time.'
    ]
  },
  {
    id: 11,
    title: '11. Dispatcher and Dispatch Latency',
    category: 'OS Mechanism',
    definition:
      'The Dispatcher is the OS module that gives actual control of the CPU core to the process selected by the short-term scheduler. Dispatch Latency is the time taken by the dispatcher to stop one process and start another.',
    workingPrinciple:
      'While the Short-Term Scheduler decides WHICH process runs next, the Dispatcher performs the low-level steps to hand over the hardware: switching context, switching from kernel mode to user mode, and jumping to the proper location in the user program.',
    stepByStepExample: [
      'Step 1: Short-term scheduler chooses P2 from the Ready Queue.',
      'Step 2: Dispatcher performs a context switch (saves P1 PCB, loads P2 PCB).',
      'Step 3: Dispatcher switches CPU privilege level from Kernel Mode to User Mode.',
      'Step 4: Dispatcher jumps to the instruction address stored in P2’s Program Counter.'
    ],
    ganttExample: [
      { label: 'P1', start: 0, end: 4, color: '#0D9488' },
      { label: 'Dispatch Latency', start: 4, end: 5, color: '#B45309' },
      { label: 'P2', start: 5, end: 9, color: '#2563EB' }
    ],
    advantages: [
      'Cleanly separates scheduling policy (Scheduler) from hardware execution transfer (Dispatcher).'
    ],
    disadvantages: [
      'High dispatch latency slows down real-time interrupt handling and reduces effective CPU utilization.'
    ],
    examPoints: [
      'Three functions of Dispatcher: (1) Switching context, (2) Switching to user mode, (3) Jumping to the proper location in the user program.',
      'Dispatch latency = time to stop one process and start another running.'
    ]
  },
  {
    id: 12,
    title: '12. CPU Scheduling Criteria',
    category: 'Performance Metrics',
    definition:
      'CPU Scheduling Criteria are the five quantitative metrics used to evaluate and compare the efficiency, fairness, and responsiveness of CPU scheduling algorithms.',
    workingPrinciple:
      'Different workloads optimize different criteria. Batch systems aim to maximize CPU Utilization and Throughput while minimizing Turnaround Time, whereas interactive systems prioritize minimizing Waiting Time and Response Time.',
    stepByStepExample: [
      '1. CPU Utilization = (Total Busy Time / Total Time) × 100% — Goal: MAXIMIZE (typically 40%–90%).',
      '2. Throughput = Completed Processes / Total Time — Goal: MAXIMIZE.',
      '3. Turnaround Time (TAT) = Completion Time (CT) - Arrival Time (AT) — Goal: MINIMIZE.',
      '4. Waiting Time (WT) = Turnaround Time (TAT) - Burst Time (BT) — Goal: MINIMIZE.',
      '5. Response Time (RT) = First CPU Start Time - Arrival Time (AT) — Goal: MINIMIZE.'
    ],
    ganttExample: [
      { label: 'AT=0 → Wait (0..2)', start: 0, end: 2, color: '#78716C' },
      { label: 'First Run → CT=6', start: 2, end: 6, color: '#0D9488' }
    ],
    advantages: [
      'Provides objective mathematical formulas to benchmark algorithms on identical workloads.'
    ],
    disadvantages: [
      'Optimizing one metric often degrades another (e.g., minimizing Response Time via small RR quantum increases context switches and Turnaround Time).'
    ],
    examPoints: [
      'Memorize exact formulas: TAT = CT - AT; WT = TAT - BT; RT = FirstStart - AT.',
      'In interactive systems, variance in Response Time is often more important than average Turnaround Time.'
    ]
  }
];

// ============================================================================
// 5. REUSABLE VISUAL SUB-COMPONENTS
// ============================================================================

const TypeBadge: React.FC<{ type: 'Non-Preemptive' | 'Preemptive' | 'Both Modes' }> = ({ type }) => {
  const styles =
    type === 'Non-Preemptive'
      ? 'bg-teal-100/90 text-teal-900 border-teal-300'
      : type === 'Preemptive'
      ? 'bg-amber-100/90 text-amber-900 border-amber-300'
      : 'bg-indigo-100/90 text-indigo-900 border-indigo-300';

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${styles}`}
    >
      {type}
    </span>
  );
};

// Dynamic Gantt Chart Component
const DynamicGanttChart: React.FC<{
  blocks: GanttBlock[];
  currentTime: number;
  title?: string;
}> = ({ blocks, currentTime, title }) => {
  const [selectedBlock, setSelectedBlock] = useState<GanttBlock | null>(null);

  const totalSpan = Math.max(
    1,
    blocks.length > 0 ? blocks[blocks.length - 1].endTime : currentTime || 1
  );

  return (
    <div className="bg-white border border-[#E5DEC9] rounded-xl p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <BarChart2 className="w-4 h-4 text-teal-700" />
          <h3 className="text-sm font-semibold text-[#1C1917]">
            {title || 'Dynamic Gantt Chart Timeline'}
          </h3>
        </div>
        <div className="flex items-center gap-3 text-xs text-[#57534E]">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#EFECE6] border border-[#C7BFA9] inline-block" />
            CPU Idle
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-200 border border-amber-400 inline-block" />
            Context Switch
          </span>
          <span className="font-mono font-semibold text-teal-800 bg-[#F4EFE6] px-2 py-0.5 rounded border border-[#E5DEC9]">
            Clock: t = {currentTime}
          </span>
        </div>
      </div>

      {blocks.length === 0 ? (
        <div className="h-24 rounded-lg border border-dashed border-[#D6CEBF] bg-[#FAF7F2] flex items-center justify-center text-xs text-[#57534E]">
          Press <strong className="text-[#1C1917] mx-1">Start</strong> or{' '}
          <strong className="text-[#1C1917] mx-1">Step Forward</strong> to generate live Gantt blocks.
        </div>
      ) : (
        <div className="overflow-x-auto pb-2">
          <div className="min-w-[540px]">
            {/* Timeline Bar */}
            <div className="flex h-14 w-full rounded-lg overflow-hidden border border-[#D6CEBF] bg-[#FAF7F2]">
              {blocks.map((block) => {
                const widthPct = (block.duration / totalSpan) * 100;
                const isSelected = selectedBlock?.id === block.id;
                const isIdle = block.type === 'IDLE';
                const isCS = block.type === 'CONTEXT_SWITCH';

                return (
                  <button
                    key={block.id}
                    type="button"
                    onClick={() => setSelectedBlock(isSelected ? null : block)}
                    onMouseEnter={() => setSelectedBlock(block)}
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: isIdle
                        ? '#EFECE6'
                        : isCS
                        ? '#FEF3C7'
                        : `${block.color}1F`,
                      borderRight: '1px solid #D6CEBF'
                    }}
                    className={`relative h-full flex flex-col items-center justify-center px-1 transition-all cursor-pointer group focus:outline-none ${
                      isSelected ? 'ring-2 ring-inset ring-[#1C1917]' : 'hover:brightness-95'
                    }`}
                  >
                    {!isIdle && !isCS && (
                      <span
                        style={{ backgroundColor: block.color }}
                        className="absolute top-0 left-0 right-0 h-1.5"
                      />
                    )}
                    <span
                      style={{
                        color: isIdle ? '#78716C' : isCS ? '#92400E' : block.color
                      }}
                      className="font-mono text-xs font-bold truncate max-w-full"
                    >
                      {block.label}
                    </span>
                    <span className="font-mono text-[10px] text-[#57534E]">
                      {block.duration}u
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Time Markers Row */}
            <div className="relative flex w-full mt-1.5 text-[11px] font-mono text-[#57534E] select-none">
              {blocks.map((block, idx) => {
                const widthPct = (block.duration / totalSpan) * 100;
                return (
                  <div
                    key={`tick-${block.id}`}
                    style={{ width: `${widthPct}%` }}
                    className="relative flex justify-between"
                  >
                    <span className="-ml-1">{block.startTime}</span>
                    {idx === blocks.length - 1 && (
                      <span className="-mr-1 text-teal-800 font-bold">{block.endTime}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Selected Segment Inspector Bar */}
      {selectedBlock && (
        <div className="mt-2 px-3 py-2 rounded-lg bg-[#FAF7F2] border border-[#E5DEC9] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span
              style={{ backgroundColor: selectedBlock.color }}
              className="w-2.5 h-2.5 rounded-full inline-block"
            />
            <span className="font-mono font-bold text-[#1C1917]">
              Segment: {selectedBlock.label}
            </span>
            <span className="text-[#57534E]">
              ({selectedBlock.type === 'CONTEXT_SWITCH' ? 'Context Switch Overhead' : selectedBlock.type})
            </span>
          </div>
          <div className="flex items-center gap-4 font-mono text-[#292524]">
            <span>Start: t={selectedBlock.startTime}</span>
            <span>End: t={selectedBlock.endTime}</span>
            <span className="text-teal-800 font-semibold">Duration: {selectedBlock.duration} unit(s)</span>
          </div>
        </div>
      )}
    </div>
  );
};

// 5-State Process Lifecycle Diagram
const ProcessStateDiagram: React.FC<{
  processes: Record<string, ProcessRuntime>;
  activeTransition: StateTransitionInfo | null;
}> = ({ processes, activeTransition }) => {
  const states: { id: ProcessState; label: string; desc: string }[] = [
    { id: 'NEW', label: 'NEW', desc: 'Created' },
    { id: 'READY', label: 'READY', desc: 'In Queue' },
    { id: 'RUNNING', label: 'RUNNING', desc: 'On CPU' },
    { id: 'WAITING', label: 'WAITING', desc: 'I/O Wait' },
    { id: 'TERMINATED', label: 'TERMINATED', desc: 'Finished' }
  ];

  const groupedByState = useMemo(() => {
    const map: Record<ProcessState, ProcessRuntime[]> = {
      NEW: [],
      READY: [],
      RUNNING: [],
      WAITING: [],
      TERMINATED: []
    };
    Object.values(processes).forEach((p) => {
      map[p.state].push(p);
    });
    return map;
  }, [processes]);

  return (
    <div className="bg-white border border-[#E5DEC9] rounded-xl p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-teal-700" />
          <h3 className="text-sm font-semibold text-[#1C1917]">
            5-State Process Lifecycle Diagram
          </h3>
        </div>
        {activeTransition ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-100 border border-amber-300 text-xs font-mono font-medium text-amber-900">
            <Sparkles className="w-3.5 h-3.5 text-amber-700" />
            {activeTransition.processId}: {activeTransition.from} → {activeTransition.to} (
            {activeTransition.reason})
          </span>
        ) : (
          <span className="text-xs text-[#78716C]">
            CPU-burst model (WAITING shown for complete OS lifecycle reference)
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {states.map((st) => {
          const isTarget = activeTransition?.to === st.id;
          const isSource = activeTransition?.from === st.id;
          const list = groupedByState[st.id];

          return (
            <div
              key={st.id}
              className={`rounded-lg p-3 border transition-all ${
                isTarget
                  ? 'bg-teal-50/90 border-teal-500 shadow-sm'
                  : isSource
                  ? 'bg-amber-50/90 border-amber-400'
                  : 'bg-[#FAF7F2] border-[#E5DEC9]'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono text-xs font-bold text-[#1C1917]">{st.label}</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#EFECE6] text-[#292524] border border-[#D6CEBF]">
                  {list.length}
                </span>
              </div>
              <p className="text-[11px] text-[#57534E] mb-2">{st.desc}</p>
              <div className="flex flex-wrap gap-1 min-h-[24px]">
                {list.length === 0 ? (
                  <span className="text-[10px] text-[#A8A29E] italic">None</span>
                ) : (
                  list.map((p) => (
                    <span
                      key={p.id}
                      style={{
                        borderColor: p.color,
                        color: p.color,
                        backgroundColor: '#FFFFFF'
                      }}
                      className="px-1.5 py-0.5 rounded text-[11px] font-mono font-bold border shadow-2xs"
                    >
                      {p.id}
                    </span>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// Interactive Process Control Block (PCB) Inspector
const PCBInspectorPanel: React.FC<{
  processes: Record<string, ProcessRuntime>;
  selectedPid: string;
  onSelectPid: (pid: string) => void;
}> = ({ processes, selectedPid, onSelectPid }) => {
  const pids = Object.keys(processes);
  const activePid = processes[selectedPid] ? selectedPid : pids[0];
  const proc = processes[activePid];

  if (!proc) return null;

  return (
    <div className="bg-white border border-[#E5DEC9] rounded-xl p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-amber-700" />
          <h3 className="text-sm font-semibold text-[#1C1917]">
            Process Control Block (PCB) Inspector
          </h3>
        </div>
        <div className="flex flex-wrap gap-1">
          {pids.map((pid) => {
            const p = processes[pid];
            const selected = pid === activePid;
            return (
              <button
                key={pid}
                type="button"
                onClick={() => onSelectPid(pid)}
                style={
                  selected
                    ? { borderColor: p.color, backgroundColor: `${p.color}18`, color: p.color }
                    : undefined
                }
                className={`px-2 py-1 rounded text-xs font-mono font-bold border transition-colors ${
                  selected
                    ? ''
                    : 'bg-[#FAF7F2] border-[#E5DEC9] text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {pid}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono">
        <div className="bg-[#FAF7F2] border border-[#E5DEC9] rounded-lg p-2.5">
          <span className="text-[10px] text-[#78716C] block">PROCESS ID</span>
          <span style={{ color: proc.color }} className="text-sm font-bold">
            {proc.id}
          </span>
        </div>
        <div className="bg-[#FAF7F2] border border-[#E5DEC9] rounded-lg p-2.5">
          <span className="text-[10px] text-[#78716C] block">CURRENT STATE</span>
          <span className="text-sm font-bold text-teal-800">{proc.state}</span>
        </div>
        <div className="bg-[#FAF7F2] border border-[#E5DEC9] rounded-lg p-2.5">
          <span className="text-[10px] text-[#78716C] block">PRIORITY (EFF/BASE)</span>
          <span className="text-sm font-bold text-amber-800">
            {proc.effectivePriority} / {proc.basePriority}
          </span>
        </div>
        <div className="bg-[#FAF7F2] border border-[#E5DEC9] rounded-lg p-2.5">
          <span className="text-[10px] text-[#78716C] block">PROGRAM COUNTER*</span>
          <span className="text-[#1C1917] font-semibold">{proc.programCounter}</span>
        </div>
        <div className="bg-[#FAF7F2] border border-[#E5DEC9] rounded-lg p-2.5">
          <span className="text-[10px] text-[#78716C] block">CPU REGISTERS*</span>
          <span className="text-[#1C1917] text-[11px] font-semibold">
            AX:{proc.registers.AX} BX:{proc.registers.BX}
          </span>
        </div>
        <div className="bg-[#FAF7F2] border border-[#E5DEC9] rounded-lg p-2.5">
          <span className="text-[10px] text-[#78716C] block">ARRIVAL / BURST</span>
          <span className="text-[#1C1917] font-semibold">
            AT={proc.arrivalTime} | BT={proc.burstTime}
          </span>
        </div>
        <div className="bg-[#FAF7F2] border border-[#E5DEC9] rounded-lg p-2.5">
          <span className="text-[10px] text-[#78716C] block">REMAINING BURST</span>
          <span className="text-emerald-700 font-bold">{proc.remainingTime} units</span>
        </div>
        <div className="bg-[#FAF7F2] border border-[#E5DEC9] rounded-lg p-2.5">
          <span className="text-[10px] text-[#78716C] block">CPU EXECUTED</span>
          <span className="text-[#1C1917] font-semibold">{proc.cpuExecutedTime} units</span>
        </div>
        <div className="bg-[#FAF7F2] border border-[#E5DEC9] rounded-lg p-2.5">
          <span className="text-[10px] text-[#78716C] block">ACCUMULATED WAIT</span>
          <span className="text-[#1C1917] font-semibold">{proc.waitingTime} units</span>
        </div>
      </div>

      <p className="mt-2.5 text-[11px] text-[#57534E] flex items-start gap-1.5">
        <Info className="w-3.5 h-3.5 text-[#78716C] shrink-0 mt-0.5" />
        <span>
          *Educational Note: Program Counter and CPU Register hex values are illustrative PCB
          representations showing how context state is preserved across preemptions.
        </span>
      </p>
    </div>
  );
};

// ============================================================================
// 6. MAIN APPLICATION COMPONENT
// ============================================================================

type NavTab =
  | 'OVERVIEW'
  | 'LAB'
  | 'PREEMPTIVE_VS_NON'
  | 'COMPARISON'
  | 'LEARNING'
  | 'EXPERIMENTS'
  | 'ABOUT_US';

export default function App() {
  // Navigation state
  const [activeTab, setActiveTab] = useState<NavTab>('LAB');

  // Shared Process Dataset State
  const [processes, setProcesses] = useState<ProcessInput[]>(PRESET_DATASETS.standard.processes);
  const [validationError, setValidationError] = useState<string | null>(null);

  // New Process Form State
  const [newArrival, setNewArrival] = useState<number>(0);
  const [newBurst, setNewBurst] = useState<number>(4);
  const [newPriority, setNewPriority] = useState<number>(2);

  // Scheduling Configuration State
  const [config, setConfig] = useState<SimulationConfig>({
    algorithm: 'RR',
    mode: 'PREEMPTIVE',
    timeQuantum: 2,
    priorityConvention: 'SMALLER_HIGHER',
    agingEnabled: false,
    agingInterval: 3,
    contextSwitchTime: 0
  });

  // Playback Timeline State
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [selectedPcbPid, setSelectedPcbPid] = useState<string>('P1');

  // Preemptive vs Non-Preemptive Mini-Lab State
  const [raceWorkloadKey, setRaceWorkloadKey] = useState<string>('preemption');
  const [nonPreAlgo, setNonPreAlgo] = useState<'FCFS' | 'SJF' | 'PRIORITY'>('SJF');
  const [preAlgo, setPreAlgo] = useState<'SRTF' | 'PRIORITY' | 'RR'>('SRTF');
  const [raceStep, setRaceStep] = useState<number>(0);
  const [racePlaying, setRacePlaying] = useState<boolean>(false);

  // Learning Center State
  const [selectedLessonId, setSelectedLessonId] = useState<number>(1);
  const [lessonSubTab, setLessonSubTab] = useState<
    'CONCEPT' | 'EXAMPLE' | 'PROS_CONS' | 'EXAM'
  >('CONCEPT');

  // Compute deterministic simulation timeline whenever processes or config change
  const simulationResult = useMemo(() => {
    return runSimulation(processes, config);
  }, [processes, config]);

  const currentSnapshot =
    simulationResult.snapshots[
      Math.min(stepIndex, Math.max(0, simulationResult.snapshots.length - 1))
    ] || simulationResult.snapshots[0];

  const isSimulationComplete = stepIndex >= simulationResult.snapshots.length - 1;

  // Reset playback when configuration or processes change
  const handleSelectAlgorithm = (algo: AlgorithmId) => {
    setIsPlaying(false);
    setStepIndex(0);
    setConfig((prev) => ({
      ...prev,
      algorithm: algo,
      mode: ALGORITHM_META[algo].defaultMode
    }));
  };

  // Playback Interval Effect
  useEffect(() => {
    if (!isPlaying) return;
    if (stepIndex >= simulationResult.snapshots.length - 1) {
      setIsPlaying(false);
      return;
    }
    const intervalMs = Math.max(150, Math.round(900 / playbackSpeed));
    const timer = window.setInterval(() => {
      setStepIndex((prev) => {
        if (prev >= simulationResult.snapshots.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, playbackSpeed, simulationResult.snapshots.length, stepIndex]);

  // Process CRUD Handlers
  const handleAddProcess = (e: React.FormEvent) => {
    e.preventDefault();
    if (processes.length >= 10) {
      setValidationError('Maximum of 10 processes allowed for clear visualization.');
      return;
    }
    if (newArrival < 0 || !Number.isFinite(newArrival)) {
      setValidationError('Arrival Time must be 0 or greater.');
      return;
    }
    if (newBurst < 1 || newBurst > 30 || !Number.isFinite(newBurst)) {
      setValidationError('Burst Time must be between 1 and 30 units.');
      return;
    }
    if (newPriority < 1 || newPriority > 20 || !Number.isFinite(newPriority)) {
      setValidationError('Priority must be between 1 and 20.');
      return;
    }

    setValidationError(null);
    const usedNums = new Set(processes.map((p) => parseInt(p.id.replace('P', ''), 10)));
    let nextNum = 1;
    while (usedNums.has(nextNum)) nextNum++;

    const newProc: ProcessInput = {
      id: `P${nextNum}`,
      arrivalTime: Math.floor(newArrival),
      burstTime: Math.floor(newBurst),
      priority: Math.floor(newPriority),
      color: PROCESS_COLORS[(nextNum - 1) % PROCESS_COLORS.length]
    };

    setIsPlaying(false);
    setStepIndex(0);
    setProcesses((prev) => [...prev, newProc]);
  };

  const handleUpdateProcess = (
    id: string,
    field: 'arrivalTime' | 'burstTime' | 'priority',
    rawVal: string
  ) => {
    const num = parseInt(rawVal, 10);
    if (isNaN(num)) return;
    if (field === 'arrivalTime' && (num < 0 || num > 50)) return;
    if (field === 'burstTime' && (num < 1 || num > 30)) return;
    if (field === 'priority' && (num < 1 || num > 20)) return;

    setIsPlaying(false);
    setStepIndex(0);
    setProcesses((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: num } : p))
    );
  };

  const handleRemoveProcess = (id: string) => {
    if (processes.length <= 2) {
      setValidationError('At least 2 processes are required for scheduling simulation.');
      return;
    }
    setValidationError(null);
    setIsPlaying(false);
    setStepIndex(0);
    setProcesses((prev) => prev.filter((p) => p.id !== id));
  };

  const handleGenerateRandom = () => {
    const count = 5;
    const generated: ProcessInput[] = [];
    for (let i = 0; i < count; i++) {
      generated.push({
        id: `P${i + 1}`,
        arrivalTime: i === 0 ? 0 : Math.floor(Math.random() * 7),
        burstTime: Math.floor(Math.random() * 7) + 2,
        priority: Math.floor(Math.random() * 5) + 1,
        color: PROCESS_COLORS[i % PROCESS_COLORS.length]
      });
    }
    setValidationError(null);
    setIsPlaying(false);
    setStepIndex(0);
    setProcesses(generated);
  };

  const handleLoadPreset = (presetKey: string) => {
    const preset = PRESET_DATASETS[presetKey];
    if (!preset) return;
    setValidationError(null);
    setIsPlaying(false);
    setStepIndex(0);
    setProcesses(preset.processes.map((p) => ({ ...p })));
  };

  const handleExportCSV = () => {
    const headers = [
      'Process',
      'Arrival Time (AT)',
      'Burst Time (BT)',
      'Priority',
      'Completion Time (CT)',
      'Turnaround Time (TAT)',
      'Waiting Time (WT)',
      'Response Time (RT)'
    ];
    const rows = simulationResult.metricsTable.map((r) => [
      r.id,
      r.arrivalTime,
      r.burstTime,
      r.priority,
      r.completionTime,
      r.turnaroundTime,
      r.waitingTime,
      r.responseTime
    ]);
    rows.push([]);
    rows.push(['Algorithm', simulationResult.label]);
    rows.push(['Average Waiting Time', simulationResult.summary.avgWaitingTime]);
    rows.push(['Average Turnaround Time', simulationResult.summary.avgTurnaroundTime]);
    rows.push(['Average Response Time', simulationResult.summary.avgResponseTime]);
    rows.push(['CPU Utilization (%)', simulationResult.summary.cpuUtilization]);
    rows.push(['Throughput', simulationResult.summary.throughput]);
    rows.push(['Context Switches', simulationResult.summary.totalContextSwitches]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `cpulab_${config.algorithm.toLowerCase()}_results.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // ==========================================================================
  // COMPARISON LAB COMPUTATIONS (All 6 variants on identical dataset)
  // ==========================================================================
  const comparisonResults = useMemo(() => {
    const variants: { key: string; label: string; badge: string; cfg: SimulationConfig }[] = [
      {
        key: 'FCFS',
        label: 'FCFS',
        badge: 'Non-Preemptive',
        cfg: { ...config, algorithm: 'FCFS', mode: 'NON_PREEMPTIVE' }
      },
      {
        key: 'SJF',
        label: 'SJF',
        badge: 'Non-Preemptive',
        cfg: { ...config, algorithm: 'SJF', mode: 'NON_PREEMPTIVE' }
      },
      {
        key: 'SRTF',
        label: 'SRTF',
        badge: 'Preemptive',
        cfg: { ...config, algorithm: 'SRTF', mode: 'PREEMPTIVE' }
      },
      {
        key: 'PRIO_NP',
        label: 'Priority (NP)',
        badge: 'Non-Preemptive',
        cfg: { ...config, algorithm: 'PRIORITY', mode: 'NON_PREEMPTIVE' }
      },
      {
        key: 'PRIO_P',
        label: 'Priority (P)',
        badge: 'Preemptive',
        cfg: { ...config, algorithm: 'PRIORITY', mode: 'PREEMPTIVE' }
      },
      {
        key: 'RR',
        label: `Round Robin (q=${config.timeQuantum})`,
        badge: 'Preemptive',
        cfg: { ...config, algorithm: 'RR', mode: 'PREEMPTIVE' }
      }
    ];

    return variants.map((v) => ({
      ...v,
      result: runSimulation(processes, v.cfg)
    }));
  }, [processes, config]);

  // ==========================================================================
  // PREEMPTIVE VS NON-PREEMPTIVE RACE SIMULATOR COMPUTATIONS
  // ==========================================================================
  const raceSimulations = useMemo(() => {
    const dataset =
      PRESET_DATASETS[raceWorkloadKey]?.processes || PRESET_DATASETS.preemption.processes;
    const npRes = runSimulation(dataset, {
      algorithm: nonPreAlgo,
      mode: 'NON_PREEMPTIVE',
      timeQuantum: 2,
      priorityConvention: 'SMALLER_HIGHER',
      agingEnabled: false,
      agingInterval: 3,
      contextSwitchTime: 0
    });
    const pRes = runSimulation(dataset, {
      algorithm: preAlgo,
      mode: 'PREEMPTIVE',
      timeQuantum: 2,
      priorityConvention: 'SMALLER_HIGHER',
      agingEnabled: false,
      agingInterval: 3,
      contextSwitchTime: 0
    });
    const maxSteps = Math.max(npRes.snapshots.length, pRes.snapshots.length);
    return { dataset, npRes, pRes, maxSteps };
  }, [raceWorkloadKey, nonPreAlgo, preAlgo]);

  useEffect(() => {
    if (!racePlaying) return;
    if (raceStep >= raceSimulations.maxSteps - 1) {
      setRacePlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setRaceStep((s) => {
        if (s >= raceSimulations.maxSteps - 1) {
          setRacePlaying(false);
          return s;
        }
        return s + 1;
      });
    }, 750);
    return () => window.clearInterval(timer);
  }, [racePlaying, raceStep, raceSimulations.maxSteps]);

  // ==========================================================================
  // LAUNCH EXPERIMENT HELPER
  // ==========================================================================
  const launchExperiment = (
    presetKey: string,
    algo: AlgorithmId,
    overrides: Partial<SimulationConfig> = {}
  ) => {
    const preset = PRESET_DATASETS[presetKey];
    if (preset) {
      setProcesses(preset.processes.map((p) => ({ ...p })));
    }
    setConfig((prev) => ({
      ...prev,
      algorithm: algo,
      mode: overrides.mode ?? ALGORITHM_META[algo].defaultMode,
      ...overrides
    }));
    setStepIndex(0);
    setIsPlaying(false);
    setActiveTab('LAB');
  };

  // ==========================================================================
  // RENDER HELPERS
  // ==========================================================================

  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'OVERVIEW', label: 'Overview', icon: <Layers className="w-4 h-4" /> },
    { id: 'LAB', label: 'Scheduling Lab', icon: <Cpu className="w-4 h-4" /> },
    {
      id: 'PREEMPTIVE_VS_NON',
      label: 'Preemptive vs Non-Preemptive',
      icon: <GitCompare className="w-4 h-4" />
    },
    { id: 'COMPARISON', label: 'Comparison Lab', icon: <BarChart2 className="w-4 h-4" /> },
    { id: 'LEARNING', label: 'Learning Center', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'EXPERIMENTS', label: 'Experiments', icon: <FlaskConical className="w-4 h-4" /> },
    { id: 'ABOUT_US', label: 'About Us', icon: <Users className="w-4 h-4" /> }
  ];

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#1C1917] flex flex-col font-sans selection:bg-amber-200 selection:text-amber-950">
      {/* ====================================================================
          TOP NAVIGATION BAR
         ==================================================================== */}
      <header className="sticky top-0 z-30 bg-[#F5F0E6]/95 backdrop-blur border-b border-[#E5DEC9]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-700 text-white shadow-xs flex items-center justify-center">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold tracking-tight text-base text-[#1C1917]">CPU LAB</span>
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-white text-amber-900 border border-[#D6CEBF]">
                  OS S4IS01 • MOD 2
                </span>
              </div>
              <p className="text-xs text-[#57534E]">Understand How Your Operating System Thinks.</p>
            </div>
          </div>

          {/* Nav Pills */}
          <nav className="flex items-center gap-1 overflow-x-auto max-w-full pb-1 sm:pb-0">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                    active
                      ? 'bg-[#1C1917] text-[#FAF7F2] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917] hover:bg-[#EAE3D5]/70 border border-transparent'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* ====================================================================
          MAIN CONTENT AREA
         ==================================================================== */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {/* ------------------------------------------------------------------
            TAB 1: OVERVIEW DASHBOARD
           ------------------------------------------------------------------ */}
        {activeTab === 'OVERVIEW' && (
          <div className="space-y-6">
            {/* Hero Banner */}
            <div className="bg-white border border-[#E5DEC9] rounded-2xl p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-xs font-mono font-semibold">
                  <Terminal className="w-3.5 h-3.5 text-amber-700" />
                  <span>Operating Systems Interactive Laboratory</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#1C1917] tracking-tight">
                  CPU Scheduling & Process Management Simulator
                </h1>
                <p className="text-sm text-[#44403C] leading-relaxed">
                  Explore how an Operating System kernel manages process lifecycles, schedules CPU
                  bursts across 5 core algorithms (<strong className="text-teal-800">FCFS</strong>,{' '}
                  <strong className="text-teal-800">SJF</strong>,{' '}
                  <strong className="text-teal-800">SRTF</strong>,{' '}
                  <strong className="text-teal-800">Priority</strong>, and{' '}
                  <strong className="text-teal-800">Round Robin</strong>), handles preemptions, and
                  calculates turnaround and waiting times in real time.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('LAB')}
                  className="px-4 py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-semibold text-sm flex items-center gap-2 shadow-xs transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Launch Scheduling Lab
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('PREEMPTIVE_VS_NON')}
                  className="px-4 py-2.5 rounded-xl bg-[#FAF7F2] hover:bg-[#F2ECE1] text-[#1C1917] border border-[#D6CEBF] font-semibold text-sm flex items-center gap-2 transition-colors"
                >
                  <GitCompare className="w-4 h-4 text-teal-700" />
                  Preemptive vs Non-Preemptive
                </button>
              </div>
            </div>

            {/* Live Telemetry Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E5DEC9] rounded-xl p-4 shadow-sm">
                <span className="text-xs text-[#57534E] font-medium block mb-1">Active Algorithm</span>
                <span className="font-mono text-lg font-bold text-teal-800">
                  {simulationResult.label}
                </span>
                <div className="mt-1">
                  <TypeBadge type={ALGORITHM_META[config.algorithm].typeBadge} />
                </div>
              </div>
              <div className="bg-white border border-[#E5DEC9] rounded-xl p-4 shadow-sm">
                <span className="text-xs text-[#57534E] font-medium block mb-1">Processes Completed</span>
                <span className="font-mono text-2xl font-bold text-emerald-700">
                  {currentSnapshot.completedCount} / {currentSnapshot.totalProcesses}
                </span>
                <span className="text-xs text-[#78716C] block mt-1 font-mono">
                  Clock: t = {currentSnapshot.time} | CPU: {currentSnapshot.runningProcessId || 'IDLE'}
                </span>
              </div>
              <div className="bg-white border border-[#E5DEC9] rounded-xl p-4 shadow-sm">
                <span className="text-xs text-[#57534E] font-medium block mb-1">CPU Utilization</span>
                <span className="font-mono text-2xl font-bold text-amber-700">
                  {simulationResult.summary.cpuUtilization}%
                </span>
                <span className="text-xs text-[#78716C] block mt-1 font-mono">
                  Busy {simulationResult.summary.totalBusyTime}u /{' '}
                  {simulationResult.summary.totalSimulationTime}u
                </span>
              </div>
              <div className="bg-white border border-[#E5DEC9] rounded-xl p-4 shadow-sm">
                <span className="text-xs text-[#57534E] font-medium block mb-1">Avg Wait / Turnaround</span>
                <span className="font-mono text-xl font-bold text-indigo-800">
                  {simulationResult.summary.avgWaitingTime}u /{' '}
                  {simulationResult.summary.avgTurnaroundTime}u
                </span>
                <span className="text-xs text-[#78716C] block mt-1 font-mono">
                  Throughput: {simulationResult.summary.throughput} proc/u
                </span>
              </div>
            </div>

            {/* 5 Process States Reference + Live State Diagram */}
            <ProcessStateDiagram
              processes={currentSnapshot.processes}
              activeTransition={currentSnapshot.activeTransition}
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* 5 States Educational Breakdown */}
              <div className="bg-white border border-[#E5DEC9] rounded-xl p-5 shadow-sm space-y-3">
                <h2 className="text-base font-bold text-[#1C1917] flex items-center gap-2">
                  <Activity className="w-4 h-4 text-teal-700" />
                  Five Process States Explained
                </h2>
                <div className="space-y-2 text-xs">
                  {[
                    {
                      state: 'NEW',
                      color: 'text-[#57534E]',
                      text: 'The process is being created and initialized in memory before admission.'
                    },
                    {
                      state: 'READY',
                      color: 'text-amber-800',
                      text: 'The process is loaded in main memory and waiting in the Ready Queue to be assigned a CPU core.'
                    },
                    {
                      state: 'RUNNING',
                      color: 'text-emerald-700',
                      text: 'Instructions of the process are actively being executed by the CPU.'
                    },
                    {
                      state: 'WAITING',
                      color: 'text-indigo-700',
                      text: 'The process is blocked waiting for an external event such as disk I/O completion or a signal.'
                    },
                    {
                      state: 'TERMINATED',
                      color: 'text-teal-800',
                      text: 'The process has finished execution and the OS reclaims its PCB and memory.'
                    }
                  ].map((item) => (
                    <div
                      key={item.state}
                      className="p-2.5 rounded-lg bg-[#FAF7F2] border border-[#E5DEC9] flex items-start gap-3"
                    >
                      <span className={`font-mono font-bold w-24 shrink-0 ${item.color}`}>
                        {item.state}
                      </span>
                      <span className="text-[#292524] leading-relaxed">{item.text}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Live PCB Inspector */}
              <PCBInspectorPanel
                processes={currentSnapshot.processes}
                selectedPid={selectedPcbPid}
                onSelectPid={setSelectedPcbPid}
              />
            </div>

            {/* Supported Algorithms Matrix (Strictly the 5 algorithms) */}
            <div className="bg-white border border-[#E5DEC9] rounded-xl p-5 shadow-sm">
              <h2 className="text-base font-bold text-[#1C1917] mb-3">
                Implemented CPU Scheduling Algorithms (5 Core Policies)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
                {(Object.keys(ALGORITHM_META) as AlgorithmId[]).map((algoKey) => {
                  const meta = ALGORITHM_META[algoKey];
                  return (
                    <div
                      key={algoKey}
                      className="bg-[#FAF7F2] border border-[#E5DEC9] rounded-xl p-3.5 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="font-mono font-bold text-sm text-[#1C1917]">
                            {meta.shortName}
                          </span>
                          <TypeBadge type={meta.typeBadge} />
                        </div>
                        <p className="text-xs text-[#57534E] leading-relaxed">{meta.tagline}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectAlgorithm(algoKey);
                          setActiveTab('LAB');
                        }}
                        className="w-full py-1.5 px-2.5 rounded-lg bg-white hover:bg-amber-50 hover:text-amber-900 hover:border-amber-300 border border-[#D6CEBF] text-xs font-semibold text-[#1C1917] flex items-center justify-center gap-1 transition-colors"
                      >
                        <span>Simulate {meta.shortName}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------
            TAB 2: PROCESS SCHEDULING LAB (MAIN INTERACTIVE WORKSPACE)
           ------------------------------------------------------------------ */}
        {activeTab === 'LAB' && (
          <div className="space-y-5">
            {/* TOP CONTROL & ALGORITHM CONFIGURATION BAR */}
            <div className="bg-white border border-[#E5DEC9] rounded-2xl p-4 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE3D5] pb-3">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h1 className="text-lg font-bold text-[#1C1917]">
                      {ALGORITHM_META[config.algorithm].name}
                    </h1>
                    <TypeBadge type={ALGORITHM_META[config.algorithm].typeBadge} />
                  </div>
                  <p className="text-xs text-[#57534E] mt-0.5">
                    {ALGORITHM_META[config.algorithm].description}
                  </p>
                </div>

                {/* Algorithm Selector Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(ALGORITHM_META) as AlgorithmId[]).map((algoKey) => {
                    const active = config.algorithm === algoKey;
                    return (
                      <button
                        key={algoKey}
                        type="button"
                        onClick={() => handleSelectAlgorithm(algoKey)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-all ${
                          active
                            ? 'bg-amber-700 text-white border-amber-800 shadow-xs'
                            : 'bg-[#FAF7F2] text-[#44403C] border-[#D6CEBF] hover:bg-[#EFECE6]'
                        }`}
                      >
                        {ALGORITHM_META[algoKey].shortName}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Algorithm-Specific Parameters & Playback Controls */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                {/* Parameters */}
                <div className="flex flex-wrap items-center gap-3 text-xs">
                  {/* Scheduling Mode Indicator / Selector */}
                  {config.algorithm === 'PRIORITY' ? (
                    <div className="flex items-center gap-1.5 bg-[#FAF7F2] border border-[#D6CEBF] rounded-lg p-1">
                      <span className="text-[#57534E] px-2 font-medium">Mode:</span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setStepIndex(0);
                          setConfig((c) => ({ ...c, mode: 'NON_PREEMPTIVE' }));
                        }}
                        className={`px-2.5 py-1 rounded font-semibold transition-colors ${
                          config.mode === 'NON_PREEMPTIVE'
                            ? 'bg-teal-700 text-white'
                            : 'text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        Non-Preemptive
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setStepIndex(0);
                          setConfig((c) => ({ ...c, mode: 'PREEMPTIVE' }));
                        }}
                        className={`px-2.5 py-1 rounded font-semibold transition-colors ${
                          config.mode === 'PREEMPTIVE'
                            ? 'bg-amber-700 text-white'
                            : 'text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        Preemptive
                      </button>
                    </div>
                  ) : (
                    <div className="px-3 py-1.5 rounded-lg bg-[#FAF7F2] border border-[#D6CEBF] text-[#44403C] font-mono">
                      Mode:{' '}
                      <strong className="text-teal-800">
                        {config.mode === 'PREEMPTIVE' ? 'Preemptive Only' : 'Non-Preemptive Only'}
                      </strong>
                    </div>
                  )}

                  {/* Round Robin Time Quantum */}
                  {config.algorithm === 'RR' && (
                    <div className="flex items-center gap-2 bg-[#FAF7F2] border border-[#D6CEBF] rounded-lg px-3 py-1.5">
                      <span className="text-[#57534E] font-medium">Time Quantum (q):</span>
                      {[1, 2, 3, 4, 5].map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => {
                            setIsPlaying(false);
                            setStepIndex(0);
                            setConfig((c) => ({ ...c, timeQuantum: q }));
                          }}
                          className={`w-6 h-6 rounded font-mono font-bold text-xs ${
                            config.timeQuantum === q
                              ? 'bg-amber-700 text-white'
                              : 'bg-white text-[#292524] border border-[#D6CEBF] hover:bg-[#EFECE6]'
                          }`}
                        >
                          {q}
                        </button>
                      ))}
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={config.timeQuantum}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(20, parseInt(e.target.value, 10) || 1));
                          setIsPlaying(false);
                          setStepIndex(0);
                          setConfig((c) => ({ ...c, timeQuantum: val }));
                        }}
                        aria-label="Custom Time Quantum"
                        className="w-12 bg-white border border-[#D6CEBF] rounded px-1.5 py-0.5 font-mono text-center text-[#1C1917]"
                      />
                    </div>
                  )}

                  {/* Priority Convention & Aging */}
                  {config.algorithm === 'PRIORITY' && (
                    <>
                      <div className="flex items-center gap-1.5 bg-[#FAF7F2] border border-[#D6CEBF] rounded-lg px-2.5 py-1.5">
                        <span className="text-[#57534E] font-medium">Rank:</span>
                        <select
                          value={config.priorityConvention}
                          onChange={(e) => {
                            setIsPlaying(false);
                            setStepIndex(0);
                            setConfig((c) => ({
                              ...c,
                              priorityConvention: e.target.value as PriorityConvention
                            }));
                          }}
                          className="bg-white border border-[#D6CEBF] rounded px-2 py-0.5 text-[#1C1917] font-mono"
                        >
                          <option value="SMALLER_HIGHER">1 = Highest (Smaller #)</option>
                          <option value="LARGER_HIGHER">Larger # = Highest</option>
                        </select>
                      </div>

                      <label className="flex items-center gap-2 bg-[#FAF7F2] border border-[#D6CEBF] rounded-lg px-3 py-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={config.agingEnabled}
                          onChange={(e) => {
                            setIsPlaying(false);
                            setStepIndex(0);
                            setConfig((c) => ({ ...c, agingEnabled: e.target.checked }));
                          }}
                          className="accent-amber-700"
                        />
                        <span className="text-[#292524] font-medium">
                          Aging (+1 every {config.agingInterval}u)
                        </span>
                      </label>
                    </>
                  )}

                  {/* Context Switch Overhead */}
                  <div className="flex items-center gap-1.5 bg-[#FAF7F2] border border-[#D6CEBF] rounded-lg px-2.5 py-1.5">
                    <span className="text-[#57534E] font-medium">CS Overhead:</span>
                    {[0, 1, 2].map((cs) => (
                      <button
                        key={cs}
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setStepIndex(0);
                          setConfig((c) => ({ ...c, contextSwitchTime: cs }));
                        }}
                        className={`px-2 py-0.5 rounded font-mono ${
                          config.contextSwitchTime === cs
                            ? 'bg-[#1C1917] text-white font-bold'
                            : 'text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        {cs}u
                      </button>
                    ))}
                  </div>
                </div>

                {/* Playback Transport Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (isSimulationComplete) {
                        setStepIndex(0);
                        setIsPlaying(true);
                      } else {
                        setIsPlaying(!isPlaying);
                      }
                    }}
                    className={`px-3.5 py-1.5 rounded-lg font-semibold text-xs flex items-center gap-1.5 shadow-2xs transition-colors ${
                      isPlaying
                        ? 'bg-amber-600 hover:bg-amber-700 text-white'
                        : 'bg-teal-700 hover:bg-teal-800 text-white'
                    }`}
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5 fill-current" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>
                          {stepIndex === 0 ? 'Start' : isSimulationComplete ? 'Replay' : 'Resume'}
                        </span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={stepIndex <= 0}
                    onClick={() => {
                      setIsPlaying(false);
                      setStepIndex((s) => Math.max(0, s - 1));
                    }}
                    title="Step Backward"
                    className="p-1.5 rounded-lg bg-[#FAF7F2] hover:bg-[#EFECE6] disabled:opacity-40 text-[#1C1917] border border-[#D6CEBF]"
                  >
                    <StepBack className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    disabled={isSimulationComplete}
                    onClick={() => {
                      setIsPlaying(false);
                      setStepIndex((s) =>
                        Math.min(simulationResult.snapshots.length - 1, s + 1)
                      );
                    }}
                    title="Step Forward"
                    className="p-1.5 rounded-lg bg-[#FAF7F2] hover:bg-[#EFECE6] disabled:opacity-40 text-[#1C1917] border border-[#D6CEBF]"
                  >
                    <StepForward className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setStepIndex(0);
                    }}
                    title="Reset Simulation"
                    className="px-2.5 py-1.5 rounded-lg bg-[#FAF7F2] hover:bg-[#EFECE6] text-[#1C1917] border border-[#D6CEBF] text-xs font-medium flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>

                  {/* Playback Speed */}
                  <div className="flex items-center bg-[#FAF7F2] border border-[#D6CEBF] rounded-lg p-0.5 text-[11px] font-mono">
                    {[0.5, 1, 2, 4].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setPlaybackSpeed(spd)}
                        className={`px-2 py-1 rounded ${
                          playbackSpeed === spd
                            ? 'bg-[#1C1917] text-white font-bold'
                            : 'text-[#57534E] hover:text-[#1C1917]'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Interactive Timeline Scrubber */}
              <div className="flex items-center gap-3 pt-1">
                <span className="text-[11px] font-mono text-[#57534E] shrink-0">
                  Event {stepIndex + 1}/{simulationResult.snapshots.length}
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, simulationResult.snapshots.length - 1)}
                  value={stepIndex}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setStepIndex(parseInt(e.target.value, 10));
                  }}
                  className="w-full accent-amber-700 cursor-pointer h-1.5 bg-[#E5DEC9] rounded-lg"
                />
                <span className="text-[11px] font-mono font-bold text-teal-800 shrink-0">
                  t = {currentSnapshot.time}
                </span>
              </div>
            </div>

            {/* MAIN LAB GRID: LEFT (PROCESS TABLE) | RIGHT (CPU, READY QUEUE, GANTT, LOGS) */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
              {/* LEFT COLUMN (4 cols): Process Input & Queue Table */}
              <div className="xl:col-span-4 space-y-5">
                <div className="bg-white border border-[#E5DEC9] rounded-xl p-4 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#1C1917] flex items-center gap-2">
                      <Sliders className="w-4 h-4 text-amber-700" />
                      Process Workload ({processes.length}/10)
                    </h2>
                    <button
                      type="button"
                      onClick={handleGenerateRandom}
                      className="px-2.5 py-1 rounded-lg bg-[#FAF7F2] hover:bg-[#EFECE6] text-xs font-medium text-[#1C1917] border border-[#D6CEBF] flex items-center gap-1"
                    >
                      <Shuffle className="w-3.5 h-3.5 text-teal-700" />
                      <span>Random</span>
                    </button>
                  </div>

                  {/* Preset Dataset Selector */}
                  <div>
                    <label className="text-[11px] font-medium text-[#57534E] block mb-1">
                      Load Preset Dataset:
                    </label>
                    <select
                      onChange={(e) => handleLoadPreset(e.target.value)}
                      defaultValue="standard"
                      className="w-full bg-[#FAF7F2] border border-[#D6CEBF] rounded-lg px-2.5 py-1.5 text-xs text-[#1C1917] focus:outline-none focus:border-amber-700"
                    >
                      {Object.entries(PRESET_DATASETS).map(([key, p]) => (
                        <option key={key} value={key}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Process Editable Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs font-mono">
                      <thead>
                        <tr className="border-b border-[#E5DEC9] text-[#57534E] text-[11px]">
                          <th className="py-2 px-1.5">PID</th>
                          <th className="py-2 px-1.5">AT</th>
                          <th className="py-2 px-1.5">BT</th>
                          <th className="py-2 px-1.5">Prio</th>
                          <th className="py-2 px-1.5">State</th>
                          <th className="py-2 px-1 text-right">Del</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE6]">
                        {processes.map((p) => {
                          const rt = currentSnapshot.processes[p.id];
                          return (
                            <tr
                              key={p.id}
                              onClick={() => setSelectedPcbPid(p.id)}
                              className={`cursor-pointer transition-colors ${
                                selectedPcbPid === p.id
                                  ? 'bg-amber-50/80'
                                  : 'hover:bg-[#FAF7F2]'
                              }`}
                            >
                              <td className="py-1.5 px-1.5 font-bold flex items-center gap-1.5">
                                <span
                                  style={{ backgroundColor: p.color }}
                                  className="w-2 h-2 rounded-full inline-block"
                                />
                                <span style={{ color: p.color }}>{p.id}</span>
                              </td>
                              <td className="py-1.5 px-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={50}
                                  value={p.arrivalTime}
                                  onChange={(e) =>
                                    handleUpdateProcess(p.id, 'arrivalTime', e.target.value)
                                  }
                                  className="w-12 bg-white border border-[#D6CEBF] rounded px-1.5 py-0.5 text-[#1C1917]"
                                />
                              </td>
                              <td className="py-1.5 px-1">
                                <input
                                  type="number"
                                  min={1}
                                  max={30}
                                  value={p.burstTime}
                                  onChange={(e) =>
                                    handleUpdateProcess(p.id, 'burstTime', e.target.value)
                                  }
                                  className="w-12 bg-white border border-[#D6CEBF] rounded px-1.5 py-0.5 text-[#1C1917]"
                                />
                              </td>
                              <td className="py-1.5 px-1">
                                <input
                                  type="number"
                                  min={1}
                                  max={20}
                                  value={p.priority}
                                  onChange={(e) =>
                                    handleUpdateProcess(p.id, 'priority', e.target.value)
                                  }
                                  className="w-12 bg-white border border-[#D6CEBF] rounded px-1.5 py-0.5 text-[#1C1917]"
                                />
                              </td>
                              <td className="py-1.5 px-1.5">
                                <span
                                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                                    rt?.state === 'RUNNING'
                                      ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                      : rt?.state === 'READY'
                                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                                      : rt?.state === 'TERMINATED'
                                      ? 'bg-teal-100 text-teal-900 border-teal-300'
                                      : 'bg-[#F4EFE6] text-[#57534E] border-[#E5DEC9]'
                                  }`}
                                >
                                  {rt?.state || 'NEW'}
                                </span>
                              </td>
                              <td className="py-1.5 px-1 text-right">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleRemoveProcess(p.id);
                                  }}
                                  className="p-1 text-[#A8A29E] hover:text-rose-600"
                                  title="Remove Process"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Add New Process Form */}
                  <form
                    onSubmit={handleAddProcess}
                    className="pt-2 border-t border-[#EAE3D5] grid grid-cols-4 gap-2 items-end text-xs"
                  >
                    <div>
                      <label className="text-[10px] font-medium text-[#57534E] block mb-0.5">
                        Arrival (AT)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={newArrival}
                        onChange={(e) => setNewArrival(parseInt(e.target.value, 10) || 0)}
                        className="w-full bg-[#FAF7F2] border border-[#D6CEBF] rounded px-2 py-1 font-mono text-[#1C1917]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-medium text-[#57534E] block mb-0.5">
                        Burst (BT)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={newBurst}
                        onChange={(e) => setNewBurst(parseInt(e.target.value, 10) || 1)}
                        className="w-full bg-[#FAF7F2] border border-[#D6CEBF] rounded px-2 py-1 font-mono text-[#1C1917]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-medium text-[#57534E] block mb-0.5">
                        Priority
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={newPriority}
                        onChange={(e) => setNewPriority(parseInt(e.target.value, 10) || 1)}
                        className="w-full bg-[#FAF7F2] border border-[#D6CEBF] rounded px-2 py-1 font-mono text-[#1C1917]"
                      />
                    </div>
                    <button
                      type="submit"
                      className="py-1.5 px-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </form>

                  {validationError && (
                    <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                      <span>{validationError}</span>
                    </div>
                  )}
                </div>

                {/* PCB Inspector on Left Column */}
                <PCBInspectorPanel
                  processes={currentSnapshot.processes}
                  selectedPid={selectedPcbPid}
                  onSelectPid={setSelectedPcbPid}
                />
              </div>

              {/* RIGHT COLUMN (8 cols): Visual Simulation Workspace */}
              <div className="xl:col-span-8 space-y-5">
                {/* ROW 1: READY QUEUE + CENTRAL CPU EXECUTION UNIT */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  {/* A. Ready Queue Visualization (7 cols) */}
                  <div className="md:col-span-7 bg-white border border-[#E5DEC9] rounded-xl p-4 shadow-sm flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <Layers className="w-4 h-4 text-amber-700" />
                          <h3 className="text-sm font-bold text-[#1C1917]">
                            {config.algorithm === 'RR'
                              ? 'Circular FIFO Ready Queue'
                              : 'Ready Queue (Ordered)'}
                          </h3>
                        </div>
                        <span className="text-[11px] font-mono text-[#57534E]">
                          {currentSnapshot.readyQueue.length} waiting
                        </span>
                      </div>

                      {currentSnapshot.readyQueue.length === 0 ? (
                        <div className="h-24 rounded-lg border border-dashed border-[#D6CEBF] bg-[#FAF7F2] flex items-center justify-center text-xs text-[#78716C]">
                          Ready Queue is currently empty
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          {currentSnapshot.readyQueue.map((pid, idx) => {
                            const proc = currentSnapshot.processes[pid];
                            return (
                              <React.Fragment key={pid}>
                                <div
                                  onClick={() => setSelectedPcbPid(pid)}
                                  style={{
                                    borderColor: idx === 0 ? proc.color : '#D6CEBF',
                                    backgroundColor: idx === 0 ? `${proc.color}12` : '#FAF7F2'
                                  }}
                                  className="p-2.5 rounded-xl border cursor-pointer transition-all min-w-[82px]"
                                >
                                  <div className="flex items-center justify-between gap-1 mb-1">
                                    <span
                                      style={{ color: proc.color }}
                                      className="font-mono font-bold text-xs"
                                    >
                                      {proc.id}
                                    </span>
                                    {idx === 0 && (
                                      <span className="text-[9px] font-mono font-bold px-1 rounded bg-teal-100 text-teal-900 border border-teal-300">
                                        NEXT
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] font-mono text-[#1C1917]">
                                    Rem: <strong>{proc.remainingTime}</strong>/{proc.burstTime}
                                  </div>
                                  <div className="text-[10px] font-mono text-[#57534E]">
                                    AT:{proc.arrivalTime} • P:{proc.effectivePriority}
                                  </div>
                                </div>
                                {idx < currentSnapshot.readyQueue.length - 1 && (
                                  <ArrowRight className="w-3.5 h-3.5 text-[#A8A29E] shrink-0" />
                                )}
                              </React.Fragment>
                            );
                          })}
                          {config.algorithm === 'RR' && currentSnapshot.readyQueue.length > 1 && (
                            <span
                              title="Circular FIFO Wrap-around"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-teal-50 border border-teal-300 text-[10px] font-mono font-semibold text-teal-900"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Circular Tail → Head
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <p className="mt-3 text-[11px] text-[#57534E] border-t border-[#EAE3D5] pt-2">
                      {config.algorithm === 'FCFS' &&
                        'Ordering Rule: Strict FIFO by Arrival Time.'}
                      {config.algorithm === 'SJF' &&
                        'Ordering Rule: Shortest Total Burst Time first (FCFS tie-breaker).'}
                      {config.algorithm === 'SRTF' &&
                        'Ordering Rule: Shortest Remaining Burst Time first (preempts on shorter arrival).'}
                      {config.algorithm === 'PRIORITY' &&
                        `Ordering Rule: Highest Priority first (${
                          config.priorityConvention === 'SMALLER_HIGHER'
                            ? 'Smaller # = Higher'
                            : 'Larger # = Higher'
                        }).`}
                      {config.algorithm === 'RR' &&
                        `Ordering Rule: Circular FIFO queue with Time Quantum q = ${config.timeQuantum}.`}
                    </p>
                  </div>

                  {/* B. Central CPU Execution Unit (5 cols) */}
                  <div className="md:col-span-5 bg-white border border-[#E5DEC9] rounded-xl p-4 shadow-sm flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Cpu className="w-4 h-4 text-teal-700" />
                        <h3 className="text-sm font-bold text-[#1C1917]">CPU Execution Core</h3>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                          currentSnapshot.cpuStatus === 'EXECUTING'
                            ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                            : currentSnapshot.cpuStatus === 'SWITCHING'
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-[#F4EFE6] text-[#57534E] border-[#D6CEBF]'
                        }`}
                      >
                        {currentSnapshot.cpuStatus}
                      </span>
                    </div>

                    {currentSnapshot.runningProcessId ? (
                      (() => {
                        const rProc =
                          currentSnapshot.processes[currentSnapshot.runningProcessId!];
                        const progressPct = Math.round(
                          (rProc.cpuExecutedTime / rProc.burstTime) * 100
                        );
                        return (
                          <div className="my-1 p-3 rounded-xl bg-[#FAF7F2] border border-[#E5DEC9] space-y-2.5">
                            <div className="flex items-center justify-between">
                              <div>
                                <span className="text-[10px] font-mono text-[#78716C] block">
                                  ACTIVE PROCESS
                                </span>
                                <span
                                  style={{ color: rProc.color }}
                                  className="text-2xl font-mono font-bold"
                                >
                                  {rProc.id}
                                </span>
                              </div>
                              <div className="text-right font-mono">
                                <span className="text-[10px] text-[#78716C] block">
                                  REMAINING BURST
                                </span>
                                <span className="text-lg font-bold text-[#1C1917]">
                                  {rProc.remainingTime}{' '}
                                  <span className="text-xs text-[#57534E]">
                                    / {rProc.burstTime}u
                                  </span>
                                </span>
                              </div>
                            </div>

                            {/* Burst Progress Bar */}
                            <div>
                              <div className="flex justify-between text-[10px] font-mono text-[#57534E] mb-1">
                                <span>Burst Progress</span>
                                <span>{progressPct}%</span>
                              </div>
                              <div className="w-full h-2 bg-[#E5DEC9] rounded-full overflow-hidden">
                                <div
                                  style={{
                                    width: `${progressPct}%`,
                                    backgroundColor: rProc.color
                                  }}
                                  className="h-full transition-all duration-300"
                                />
                              </div>
                            </div>

                            {/* Round Robin Time Quantum Countdown */}
                            {config.algorithm === 'RR' &&
                              currentSnapshot.quantumRemaining !== null &&
                              currentSnapshot.quantumTotal !== null && (
                                <div className="pt-1 border-t border-[#E5DEC9]">
                                  <div className="flex justify-between text-[11px] font-mono mb-1">
                                    <span className="text-teal-800 font-semibold">
                                      Quantum Countdown
                                    </span>
                                    <span className="text-teal-800 font-bold">
                                      {currentSnapshot.quantumRemaining} /{' '}
                                      {currentSnapshot.quantumTotal}u left
                                    </span>
                                  </div>
                                  <div className="flex gap-1">
                                    {Array.from({ length: currentSnapshot.quantumTotal }).map(
                                      (_, i) => (
                                        <div
                                          key={i}
                                          className={`h-2 flex-1 rounded-sm ${
                                            i < currentSnapshot.quantumRemaining!
                                              ? 'bg-teal-600'
                                              : 'bg-[#E5DEC9]'
                                          }`}
                                        />
                                      )
                                    )}
                                  </div>
                                </div>
                              )}
                          </div>
                        );
                      })()
                    ) : (
                      <div className="my-1 h-28 rounded-xl bg-[#FAF7F2] border border-dashed border-[#D6CEBF] flex flex-col items-center justify-center text-center px-3">
                        <span className="font-mono text-sm font-bold text-[#57534E]">
                          {currentSnapshot.cpuStatus === 'SWITCHING'
                            ? 'CONTEXT SWITCHING...'
                            : 'CPU IDLE'}
                        </span>
                        <span className="text-[11px] text-[#78716C] mt-1">
                          {currentSnapshot.cpuStatus === 'SWITCHING'
                            ? 'Saving/restoring PCB registers'
                            : 'Waiting for process arrival or dispatch'}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[11px] font-mono text-[#57534E] pt-1">
                      <span>Sim Clock: t = {currentSnapshot.time}</span>
                      <span>Switches: {currentSnapshot.contextSwitches}</span>
                    </div>
                  </div>
                </div>

                {/* C. DYNAMIC GANTT CHART */}
                <DynamicGanttChart
                  blocks={currentSnapshot.ganttBlocks}
                  currentTime={currentSnapshot.time}
                />

                {/* D. BEGINNER-FRIENDLY EXECUTION EXPLANATION PANEL */}
                <div className="bg-white border border-[#E5DEC9] rounded-xl p-4 shadow-sm">
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-2">
                      <Terminal className="w-4 h-4 text-teal-700" />
                      <h3 className="text-sm font-bold text-[#1C1917]">
                        Scheduler Decision & Execution Explanation Log
                      </h3>
                    </div>
                    <span className="text-[11px] font-mono text-[#78716C]">
                      Why the OS made each decision
                    </span>
                  </div>

                  {/* Highlighted Current Step Callout */}
                  <div className="p-3 rounded-lg bg-amber-50/90 border border-amber-300 mb-3">
                    <div className="flex items-center gap-2 text-xs font-mono text-amber-900 mb-1">
                      <span className="px-1.5 py-0.5 rounded bg-amber-200/80 font-bold">
                        t = {currentSnapshot.latestEvent.time}
                      </span>
                      <span className="font-semibold">{currentSnapshot.latestEvent.category}</span>
                    </div>
                    <p className="text-sm text-[#1C1917] font-semibold">
                      {currentSnapshot.latestEvent.message}
                    </p>
                    {currentSnapshot.latestEvent.detail && (
                      <p className="text-xs text-[#44403C] mt-1">
                        {currentSnapshot.latestEvent.detail}
                      </p>
                    )}
                  </div>

                  {/* Scrollable Step History */}
                  <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1 text-xs">
                    {[...currentSnapshot.logs].reverse().map((entry, idx) => (
                      <div
                        key={`${entry.time}-${idx}`}
                        className="px-2.5 py-1.5 rounded bg-[#FAF7F2] border border-[#EAE3D5] flex items-start gap-2.5"
                      >
                        <span className="font-mono text-[11px] font-semibold text-teal-800 shrink-0 mt-0.5">
                          [t={entry.time}]
                        </span>
                        <span className="text-[#292524]">{entry.message}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* E. 5-STATE LIFECYCLE DIAGRAM */}
                <ProcessStateDiagram
                  processes={currentSnapshot.processes}
                  activeTransition={currentSnapshot.activeTransition}
                />

                {/* F. COMPLETE SCHEDULING METRICS TABLE + CSV EXPORT */}
                <div className="bg-white border border-[#E5DEC9] rounded-xl p-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#1C1917]">
                        Scheduling Performance Metrics Table
                      </h3>
                      <p className="text-[11px] text-[#57534E]">
                        TAT = CT − AT &nbsp;|&nbsp; WT = TAT − BT &nbsp;|&nbsp; RT = First Start −
                        AT
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportCSV}
                      className="px-3 py-1.5 rounded-lg bg-[#FAF7F2] hover:bg-[#EFECE6] text-xs font-semibold text-[#1C1917] border border-[#D6CEBF] flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5 text-teal-700" />
                      <span>Export CSV</span>
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs font-mono">
                      <thead>
                        <tr className="border-b border-[#E5DEC9] text-[#57534E]">
                          <th className="py-2 px-2">Process</th>
                          <th className="py-2 px-2">AT</th>
                          <th className="py-2 px-2">BT</th>
                          <th className="py-2 px-2">Priority</th>
                          <th className="py-2 px-2">CT</th>
                          <th className="py-2 px-2">TAT</th>
                          <th className="py-2 px-2">WT</th>
                          <th className="py-2 px-2">RT</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE6]">
                        {simulationResult.metricsTable.map((row) => (
                          <tr key={row.id} className="hover:bg-[#FAF7F2]">
                            <td className="py-2 px-2 font-bold" style={{ color: row.color }}>
                              {row.id}
                            </td>
                            <td className="py-2 px-2">{row.arrivalTime}</td>
                            <td className="py-2 px-2">{row.burstTime}</td>
                            <td className="py-2 px-2">{row.priority}</td>
                            <td className="py-2 px-2 font-semibold text-teal-800">
                              {row.completionTime}
                            </td>
                            <td className="py-2 px-2 font-semibold text-indigo-800">
                              {row.turnaroundTime}
                            </td>
                            <td className="py-2 px-2 font-semibold text-amber-800">
                              {row.waitingTime}
                            </td>
                            <td className="py-2 px-2 font-semibold text-emerald-800">
                              {row.responseTime}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Summary Aggregate Metrics */}
                  <div className="mt-3 pt-3 border-t border-[#EAE3D5] grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs font-mono">
                    <div className="bg-[#FAF7F2] p-2 rounded-lg border border-[#E5DEC9]">
                      <span className="text-[10px] text-[#78716C] block">AVG WT</span>
                      <span className="text-amber-800 font-bold">
                        {simulationResult.summary.avgWaitingTime}u
                      </span>
                    </div>
                    <div className="bg-[#FAF7F2] p-2 rounded-lg border border-[#E5DEC9]">
                      <span className="text-[10px] text-[#78716C] block">AVG TAT</span>
                      <span className="text-indigo-800 font-bold">
                        {simulationResult.summary.avgTurnaroundTime}u
                      </span>
                    </div>
                    <div className="bg-[#FAF7F2] p-2 rounded-lg border border-[#E5DEC9]">
                      <span className="text-[10px] text-[#78716C] block">AVG RT</span>
                      <span className="text-emerald-800 font-bold">
                        {simulationResult.summary.avgResponseTime}u
                      </span>
                    </div>
                    <div className="bg-[#FAF7F2] p-2 rounded-lg border border-[#E5DEC9]">
                      <span className="text-[10px] text-[#78716C] block">CPU UTIL</span>
                      <span className="text-teal-800 font-bold">
                        {simulationResult.summary.cpuUtilization}%
                      </span>
                    </div>
                    <div className="bg-[#FAF7F2] p-2 rounded-lg border border-[#E5DEC9]">
                      <span className="text-[10px] text-[#78716C] block">THROUGHPUT</span>
                      <span className="text-[#1C1917] font-bold">
                        {simulationResult.summary.throughput}/u
                      </span>
                    </div>
                    <div className="bg-[#FAF7F2] p-2 rounded-lg border border-[#E5DEC9]">
                      <span className="text-[10px] text-[#78716C] block">CTX SWITCHES</span>
                      <span className="text-[#1C1917] font-bold">
                        {simulationResult.summary.totalContextSwitches}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------
            TAB 3: DEDICATED "PREEMPTIVE VS NON-PREEMPTIVE SCHEDULING" SECTION
           ------------------------------------------------------------------ */}
        {activeTab === 'PREEMPTIVE_VS_NON' && (
          <div className="space-y-6">
            {/* Header */}
            <div className="bg-white border border-[#E5DEC9] rounded-2xl p-6 shadow-sm">
              <h1 className="text-2xl font-bold text-[#1C1917] mb-2">
                Preemptive vs Non-Preemptive Scheduling
              </h1>
              <p className="text-sm text-[#44403C] max-w-3xl">
                Understanding whether the Operating System can interrupt a running process is one of
                the most important concepts in CPU scheduling. Compare how Non-Preemptive policies
                hold the CPU until burst completion against how Preemptive policies interrupt, save
                remaining burst time, update the Ready Queue, and resume later.
              </p>
            </div>

            {/* Side-by-Side Conceptual Comparison Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Non-Preemptive Card */}
              <div className="bg-white border border-teal-300 rounded-xl p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-teal-900">
                    Non-Preemptive Scheduling
                  </h2>
                  <TypeBadge type="Non-Preemptive" />
                </div>
                <p className="text-xs text-[#292524] leading-relaxed">
                  Once a process receives the CPU, it continues execution uninterrupted until:
                </p>
                <ul className="space-y-1.5 text-xs text-[#1C1917] list-disc pl-5">
                  <li>It completes its entire CPU burst (transitions to TERMINATED).</li>
                  <li>It voluntarily releases the CPU (e.g., requests an I/O operation).</li>
                </ul>
                <div className="p-3 rounded-lg bg-[#FAF7F2] border border-[#E5DEC9] text-xs text-[#292524]">
                  <strong className="text-teal-900 block mb-1">Key Rule:</strong>A newly arriving
                  process—no matter how short or high-priority—cannot forcibly take the CPU away from
                  the currently running process.
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs text-[#57534E]">Demonstrated by:</span>
                  <span className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 font-mono text-xs font-semibold text-teal-900">
                    FCFS
                  </span>
                  <span className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 font-mono text-xs font-semibold text-teal-900">
                    SJF
                  </span>
                  <span className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 font-mono text-xs font-semibold text-teal-900">
                    Non-Preemptive Priority
                  </span>
                </div>
              </div>

              {/* Preemptive Card */}
              <div className="bg-white border border-amber-300 rounded-xl p-5 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-amber-900">Preemptive Scheduling</h2>
                  <TypeBadge type="Preemptive" />
                </div>
                <p className="text-xs text-[#292524] leading-relaxed">
                  The Operating System can forcibly interrupt a running process and reallocate the
                  CPU to another process, dynamically managing:
                </p>
                <ul className="space-y-1.5 text-xs text-[#1C1917] list-disc pl-5">
                  <li>
                    <strong>Process Interruption:</strong> Triggered by shorter/higher-priority
                    arrivals or time-quantum timer expiration.
                  </li>
                  <li>
                    <strong>Remaining Burst Preservation:</strong> Unfinished burst time is saved
                    in the process PCB while it returns to the Ready Queue.
                  </li>
                  <li>
                    <strong>Context Switching & Resumption:</strong> Interrupted processes resume
                    later from their exact saved state.
                  </li>
                </ul>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs text-[#57534E]">Demonstrated by:</span>
                  <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 font-mono text-xs font-semibold text-amber-900">
                    SRTF
                  </span>
                  <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 font-mono text-xs font-semibold text-amber-900">
                    Preemptive Priority
                  </span>
                  <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 font-mono text-xs font-semibold text-amber-900">
                    Round Robin
                  </span>
                </div>
              </div>
            </div>

            {/* Interactive Side-by-Side Race Simulator */}
            <div className="bg-white border border-[#E5DEC9] rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE3D5] pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#1C1917]">
                    Interactive Side-by-Side Execution Race
                  </h3>
                  <p className="text-xs text-[#57534E]">
                    Step through the exact same workload simultaneously to watch how preemption
                    interrupts execution while non-preemption runs bursts to completion.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={raceWorkloadKey}
                    onChange={(e) => {
                      setRacePlaying(false);
                      setRaceStep(0);
                      setRaceWorkloadKey(e.target.value);
                    }}
                    className="bg-[#FAF7F2] border border-[#D6CEBF] rounded-lg px-2.5 py-1.5 text-xs text-[#1C1917]"
                  >
                    <option value="preemption">Workload: Preemption Showcase</option>
                    <option value="convoy">Workload: Convoy Effect</option>
                    <option value="standard">Workload: Standard Balanced</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      if (raceStep >= raceSimulations.maxSteps - 1) {
                        setRaceStep(0);
                        setRacePlaying(true);
                      } else {
                        setRacePlaying(!racePlaying);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-semibold text-xs flex items-center gap-1"
                  >
                    {racePlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{racePlaying ? 'Pause Race' : 'Run Side-by-Side'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={raceStep <= 0}
                    onClick={() => {
                      setRacePlaying(false);
                      setRaceStep((s) => Math.max(0, s - 1));
                    }}
                    className="p-1.5 rounded-lg bg-[#FAF7F2] border border-[#D6CEBF] text-[#1C1917] disabled:opacity-40"
                  >
                    <StepBack className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    disabled={raceStep >= raceSimulations.maxSteps - 1}
                    onClick={() => {
                      setRacePlaying(false);
                      setRaceStep((s) => Math.min(raceSimulations.maxSteps - 1, s + 1));
                    }}
                    className="p-1.5 rounded-lg bg-[#FAF7F2] border border-[#D6CEBF] text-[#1C1917] disabled:opacity-40"
                  >
                    <StepForward className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRacePlaying(false);
                      setRaceStep(0);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#FAF7F2] border border-[#D6CEBF] text-[#1C1917] text-xs font-medium"
                  >
                    Reset
                  </button>
                </div>
              </div>

              {/* Dual Columns */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* LEFT: NON-PREEMPTIVE */}
                {(() => {
                  const snap =
                    raceSimulations.npRes.snapshots[
                      Math.min(raceStep, raceSimulations.npRes.snapshots.length - 1)
                    ];
                  return (
                    <div className="bg-[#FAF7F2] border border-teal-300 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono text-teal-900 font-bold">
                            NON-PREEMPTIVE:
                          </span>
                          <select
                            value={nonPreAlgo}
                            onChange={(e) => {
                              setRaceStep(0);
                              setNonPreAlgo(e.target.value as 'FCFS' | 'SJF' | 'PRIORITY');
                            }}
                            className="bg-white border border-[#D6CEBF] rounded px-2 py-0.5 text-xs font-mono text-[#1C1917]"
                          >
                            <option value="FCFS">FCFS</option>
                            <option value="SJF">SJF</option>
                            <option value="PRIORITY">Non-Preemptive Priority</option>
                          </select>
                        </div>
                        <span className="text-xs font-mono text-[#57534E]">
                          CPU: {snap.runningProcessId || 'IDLE'}
                        </span>
                      </div>

                      <DynamicGanttChart
                        blocks={snap.ganttBlocks}
                        currentTime={snap.time}
                        title={`${nonPreAlgo} Gantt Timeline`}
                      />

                      <div className="p-2.5 rounded-lg bg-white border border-[#E5DEC9] text-xs text-[#1C1917]">
                        <span className="font-mono font-bold text-teal-800 mr-2">[t={snap.time}]</span>
                        {snap.latestEvent.message}
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                        <div className="bg-white p-2 rounded border border-[#E5DEC9]">
                          <span className="text-[10px] text-[#78716C] block">AVG WAIT</span>
                          <span className="text-teal-800 font-bold">
                            {raceSimulations.npRes.summary.avgWaitingTime}u
                          </span>
                        </div>
                        <div className="bg-white p-2 rounded border border-[#E5DEC9]">
                          <span className="text-[10px] text-[#78716C] block">AVG RESP</span>
                          <span className="text-teal-800 font-bold">
                            {raceSimulations.npRes.summary.avgResponseTime}u
                          </span>
                        </div>
                        <div className="bg-white p-2 rounded border border-[#E5DEC9]">
                          <span className="text-[10px] text-[#78716C] block">SWITCHES</span>
                          <span className="text-[#1C1917] font-bold">
                            {raceSimulations.npRes.summary.totalContextSwitches}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* RIGHT: PREEMPTIVE */}
                {(() => {
                  const snap =
                    raceSimulations.pRes.snapshots[
                      Math.min(raceStep, raceSimulations.pRes.snapshots.length - 1)
                    ];
                  return (
                    <div className="bg-[#FAF7F2] border border-amber-300 rounded-xl p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono text-amber-900 font-bold">
                            PREEMPTIVE:
                          </span>
                          <select
                            value={preAlgo}
                            onChange={(e) => {
                              setRaceStep(0);
                              setPreAlgo(e.target.value as 'SRTF' | 'PRIORITY' | 'RR');
                            }}
                            className="bg-white border border-[#D6CEBF] rounded px-2 py-0.5 text-xs font-mono text-[#1C1917]"
                          >
                            <option value="SRTF">SRTF</option>
                            <option value="PRIORITY">Preemptive Priority</option>
                            <option value="RR">Round Robin (q=2)</option>
                          </select>
                        </div>
                        <span className="text-xs font-mono text-[#57534E]">
                          CPU: {snap.runningProcessId || 'IDLE'}
                        </span>
                      </div>

                      <DynamicGanttChart
                        blocks={snap.ganttBlocks}
                        currentTime={snap.time}
                        title={`${preAlgo} Gantt Timeline`}
                      />

                      <div className="p-2.5 rounded-lg bg-white border border-[#E5DEC9] text-xs text-[#1C1917]">
                        <span className="font-mono font-bold text-amber-800 mr-2">[t={snap.time}]</span>
                        {snap.latestEvent.message}
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs font-mono">
                        <div className="bg-white p-2 rounded border border-[#E5DEC9]">
                          <span className="text-[10px] text-[#78716C] block">AVG WAIT</span>
                          <span className="text-amber-800 font-bold">
                            {raceSimulations.pRes.summary.avgWaitingTime}u
                          </span>
                        </div>
                        <div className="bg-white p-2 rounded border border-[#E5DEC9]">
                          <span className="text-[10px] text-[#78716C] block">AVG RESP</span>
                          <span className="text-amber-800 font-bold">
                            {raceSimulations.pRes.summary.avgResponseTime}u
                          </span>
                        </div>
                        <div className="bg-white p-2 rounded border border-[#E5DEC9]">
                          <span className="text-[10px] text-[#78716C] block">SWITCHES</span>
                          <span className="text-[#1C1917] font-bold">
                            {raceSimulations.pRes.summary.totalContextSwitches}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------
            TAB 4: ALGORITHM COMPARISON LAB
           ------------------------------------------------------------------ */}
        {activeTab === 'COMPARISON' && (
          <div className="space-y-6">
            <div className="bg-white border border-[#E5DEC9] rounded-2xl p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-[#1C1917]">Algorithm Comparison Lab</h1>
                <p className="text-sm text-[#44403C] mt-1">
                  Benchmarking <strong className="text-teal-800">FCFS</strong>,{' '}
                  <strong className="text-teal-800">SJF</strong>,{' '}
                  <strong className="text-teal-800">SRTF</strong>,{' '}
                  <strong className="text-teal-800">Non-Preemptive Priority</strong>,{' '}
                  <strong className="text-teal-800">Preemptive Priority</strong>, and{' '}
                  <strong className="text-teal-800">Round Robin</strong> on your identical{' '}
                  {processes.length}-process workload.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {Object.entries(PRESET_DATASETS).map(([key, p]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleLoadPreset(key)}
                    className="px-3 py-1.5 rounded-lg bg-[#FAF7F2] hover:bg-[#EFECE6] border border-[#D6CEBF] text-xs font-medium text-[#1C1917]"
                  >
                    {p.name.split(' (')[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Bar Chart Comparison */}
            <div className="bg-white border border-[#E5DEC9] rounded-xl p-5 shadow-sm">
              <h2 className="text-sm font-bold text-[#1C1917] mb-4">
                Average Waiting Time, Turnaround Time & Response Time (Lower is Better)
              </h2>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={comparisonResults.map((c) => ({
                      name: c.label,
                      'Avg Waiting Time': c.result.summary.avgWaitingTime,
                      'Avg Turnaround Time': c.result.summary.avgTurnaroundTime,
                      'Avg Response Time': c.result.summary.avgResponseTime
                    }))}
                    margin={{ top: 10, right: 20, left: 0, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6DFD3" />
                    <XAxis dataKey="name" stroke="#57534E" fontSize={12} />
                    <YAxis stroke="#57534E" fontSize={12} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#D6CEBF',
                        borderRadius: '8px',
                        color: '#1C1917',
                        fontSize: '12px'
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', color: '#1C1917' }} />
                    <Bar dataKey="Avg Waiting Time" fill="#D97706" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Avg Turnaround Time" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Avg Response Time" fill="#0D9488" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Full Quantitative Comparison Table */}
            <div className="bg-white border border-[#E5DEC9] rounded-xl p-5 shadow-sm">
              <h2 className="text-sm font-bold text-[#1C1917] mb-3">
                Complete Multi-Algorithm Performance Matrix
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono">
                  <thead>
                    <tr className="border-b border-[#E5DEC9] text-[#57534E]">
                      <th className="py-2.5 px-3">Algorithm</th>
                      <th className="py-2.5 px-3">Scheduling Type</th>
                      <th className="py-2.5 px-3">Avg WT</th>
                      <th className="py-2.5 px-3">Avg TAT</th>
                      <th className="py-2.5 px-3">Avg RT</th>
                      <th className="py-2.5 px-3">CPU Util</th>
                      <th className="py-2.5 px-3">Throughput</th>
                      <th className="py-2.5 px-3">Ctx Switches</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE6]">
                    {comparisonResults.map((item) => {
                      const s = item.result.summary;
                      return (
                        <tr key={item.key} className="hover:bg-[#FAF7F2]">
                          <td className="py-2.5 px-3 font-bold text-[#1C1917]">{item.label}</td>
                          <td className="py-2.5 px-3">
                            <TypeBadge
                              type={
                                item.badge === 'Preemptive' ? 'Preemptive' : 'Non-Preemptive'
                              }
                            />
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-amber-800">
                            {s.avgWaitingTime}u
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-indigo-800">
                            {s.avgTurnaroundTime}u
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-emerald-800">
                            {s.avgResponseTime}u
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-teal-800">
                            {s.cpuUtilization}%
                          </td>
                          <td className="py-2.5 px-3">{s.throughput}/u</td>
                          <td className="py-2.5 px-3">{s.totalContextSwitches}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 p-3 rounded-lg bg-[#FAF7F2] border border-[#E5DEC9] text-xs text-[#292524] flex items-start gap-2">
                <Info className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Key Takeaway:</strong> No single scheduling algorithm is universally best
                  for all metrics. SRTF minimizes average waiting time, Round Robin optimizes
                  interactive response time, and FCFS/SJF minimize context-switching overhead.
                </span>
              </div>
            </div>

            {/* Side-by-Side Gantt Chart Comparison */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {comparisonResults.map((item) => {
                const finalSnap =
                  item.result.snapshots[item.result.snapshots.length - 1];
                return (
                  <DynamicGanttChart
                    key={item.key}
                    blocks={finalSnap.ganttBlocks}
                    currentTime={finalSnap.time}
                    title={`${item.label} (${item.badge})`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------
            TAB 5: LEARNING CENTER (ALL 12 STRUCTURED LESSONS)
           ------------------------------------------------------------------ */}
        {activeTab === 'LEARNING' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Lesson Navigation Sidebar (4 cols) */}
            <div className="lg:col-span-4 bg-white border border-[#E5DEC9] rounded-xl p-4 shadow-sm h-fit">
              <div className="flex items-center gap-2 mb-3 pb-2 border-b border-[#EAE3D5]">
                <BookOpen className="w-4 h-4 text-amber-700" />
                <h2 className="text-sm font-bold text-[#1C1917]">
                  Operating Systems Syllabus (12 Lessons)
                </h2>
              </div>
              <div className="space-y-1">
                {LEARNING_LESSONS.map((lesson) => {
                  const active = lesson.id === selectedLessonId;
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => setSelectedLessonId(lesson.id)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between ${
                        active
                          ? 'bg-[#1C1917] text-[#FAF7F2] font-semibold shadow-2xs'
                          : 'text-[#44403C] hover:bg-[#FAF7F2] border border-transparent'
                      }`}
                    >
                      <span className="truncate">{lesson.title}</span>
                      <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-60" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Lesson Content Viewer (8 cols) */}
            {(() => {
              const lesson =
                LEARNING_LESSONS.find((l) => l.id === selectedLessonId) || LEARNING_LESSONS[0];
              const ganttBlocks: GanttBlock[] = lesson.ganttExample.map((g, i) => ({
                id: `lg-${i}`,
                type: 'PROCESS',
                processId: g.label,
                label: g.label,
                startTime: g.start,
                endTime: g.end,
                duration: g.end - g.start,
                color: g.color
              }));

              return (
                <div className="lg:col-span-8 bg-white border border-[#E5DEC9] rounded-xl p-6 shadow-sm space-y-5">
                  <div className="border-b border-[#EAE3D5] pb-4">
                    <span className="text-[11px] font-mono font-semibold px-2.5 py-0.5 rounded bg-indigo-50 text-indigo-900 border border-indigo-200">
                      {lesson.category}
                    </span>
                    <h1 className="text-xl sm:text-2xl font-bold text-[#1C1917] mt-2">
                      {lesson.title}
                    </h1>
                  </div>

                  {/* Definition & Working Principle (Always Visible) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-[#FAF7F2] border border-[#E5DEC9] rounded-xl p-4">
                      <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-teal-800 mb-1.5">
                        Definition
                      </h3>
                      <p className="text-sm text-[#292524] leading-relaxed">{lesson.definition}</p>
                    </div>
                    <div className="bg-[#FAF7F2] border border-[#E5DEC9] rounded-xl p-4">
                      <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-800 mb-1.5">
                        Working Principle
                      </h3>
                      <p className="text-sm text-[#292524] leading-relaxed">
                        {lesson.workingPrinciple}
                      </p>
                    </div>
                  </div>

                  {/* Step-by-Step Worked Example */}
                  <div className="bg-[#FAF7F2] border border-[#E5DEC9] rounded-xl p-4 space-y-2">
                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-amber-900">
                      Step-by-Step Example
                    </h3>
                    <ul className="space-y-1.5 text-xs sm:text-sm text-[#1C1917]">
                      {lesson.stepByStepExample.map((step, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="font-mono text-teal-800 font-bold">•</span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Illustrative Gantt Chart */}
                  <DynamicGanttChart
                    blocks={ganttBlocks}
                    currentTime={ganttBlocks[ganttBlocks.length - 1]?.endTime || 10}
                    title="Illustrative Gantt Chart for This Concept"
                  />

                  {/* Advantages & Disadvantages */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4">
                      <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-emerald-900 mb-2">
                        Advantages
                      </h3>
                      <ul className="space-y-1.5 text-xs text-[#1C1917] list-disc pl-4">
                        {lesson.advantages.map((adv, idx) => (
                          <li key={idx}>{adv}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="bg-rose-50/70 border border-rose-200 rounded-xl p-4">
                      <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-rose-900 mb-2">
                        Disadvantages
                      </h3>
                      <ul className="space-y-1.5 text-xs text-[#1C1917] list-disc pl-4">
                        {lesson.disadvantages.map((dis, idx) => (
                          <li key={idx}>{dis}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Important Examination Points */}
                  <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-4">
                    <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-indigo-900 mb-2 flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-indigo-700" />
                      Important Examination Points (S4IS01)
                    </h3>
                    <ul className="space-y-1.5 text-xs text-[#1C1917] list-disc pl-4">
                      {lesson.examPoints.map((pt, idx) => (
                        <li key={idx}>{pt}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Prev / Next Lesson Footer */}
                  <div className="flex items-center justify-between pt-2 border-t border-[#EAE3D5]">
                    <button
                      type="button"
                      disabled={lesson.id === 1}
                      onClick={() => setSelectedLessonId((id) => Math.max(1, id - 1))}
                      className="px-3 py-1.5 rounded-lg bg-[#FAF7F2] hover:bg-[#EFECE6] border border-[#D6CEBF] text-[#1C1917] disabled:opacity-40 text-xs font-medium flex items-center gap-1"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Previous Lesson</span>
                    </button>
                    <button
                      type="button"
                      disabled={lesson.id === LEARNING_LESSONS.length}
                      onClick={() =>
                        setSelectedLessonId((id) => Math.min(LEARNING_LESSONS.length, id + 1))
                      }
                      className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white disabled:opacity-40 text-xs font-semibold flex items-center gap-1"
                    >
                      <span>Next Lesson</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ------------------------------------------------------------------
            TAB 6: INTERACTIVE EXPERIMENTS ("TRY IT YOURSELF")
           ------------------------------------------------------------------ */}
        {activeTab === 'EXPERIMENTS' && (
          <div className="space-y-6">
            <div className="bg-white border border-[#E5DEC9] rounded-2xl p-6 shadow-sm">
              <h1 className="text-2xl font-bold text-[#1C1917]">
                Guided OS Scheduling Experiments ("Try It Yourself")
              </h1>
              <p className="text-sm text-[#44403C] mt-1">
                Launch curated workloads directly into the Process Scheduling Lab to observe classic
                Operating Systems phenomena firsthand.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Experiment 1 */}
              <div className="bg-white border border-[#E5DEC9] rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                    Experiment 1 • Convoy Effect
                  </span>
                  <h2 className="text-lg font-bold text-[#1C1917]">
                    FCFS Convoy Effect vs SJF Optimization
                  </h2>
                  <p className="text-xs text-[#44403C] leading-relaxed">
                    Process P1 has a heavy burst (10 units) arriving at t=0, followed immediately by
                    three short jobs (2u, 1u, 2u). Run FCFS first to see short processes stuck
                    behind P1, then switch to SJF to watch average waiting time plummet.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => launchExperiment('convoy', 'FCFS')}
                    className="px-3.5 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold"
                  >
                    Load in FCFS
                  </button>
                  <button
                    type="button"
                    onClick={() => launchExperiment('convoy', 'SJF')}
                    className="px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                  >
                    Load in SJF
                  </button>
                </div>
              </div>

              {/* Experiment 2 */}
              <div className="bg-white border border-[#E5DEC9] rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-teal-100 text-teal-900 border border-teal-300">
                    Experiment 2 • Time Quantum Sensitivity
                  </span>
                  <h2 className="text-lg font-bold text-[#1C1917]">
                    Round Robin: Small vs Large Time Quantum
                  </h2>
                  <p className="text-xs text-[#44403C] leading-relaxed">
                    Test the same 5-process interactive workload with Time Quantum q=1 (high
                    responsiveness, frequent context switches) versus q=6 (approaches FCFS
                    behavior).
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      launchExperiment('roundRobin', 'RR', {
                        timeQuantum: 1,
                        contextSwitchTime: 1
                      })
                    }
                    className="px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                  >
                    Run RR (q = 1, CS = 1)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      launchExperiment('roundRobin', 'RR', {
                        timeQuantum: 6,
                        contextSwitchTime: 1
                      })
                    }
                    className="px-3.5 py-2 rounded-lg bg-[#FAF7F2] hover:bg-[#EFECE6] border border-[#D6CEBF] text-[#1C1917] text-xs font-semibold"
                  >
                    Run RR (q = 6, CS = 1)
                  </button>
                </div>
              </div>

              {/* Experiment 3 */}
              <div className="bg-white border border-[#E5DEC9] rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-300">
                    Experiment 3 • Mid-Burst Preemption
                  </span>
                  <h2 className="text-lg font-bold text-[#1C1917]">
                    SRTF Preemption on Shorter Arrivals
                  </h2>
                  <p className="text-xs text-[#44403C] leading-relaxed">
                    Observe P1 (BT=8) begin executing at t=0, only to be interrupted at t=1 by P2
                    (BT=4) and again at t=2 by P3 (BT=2). Watch how P1’s remaining burst is preserved
                    and resumed later.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => launchExperiment('preemption', 'SRTF')}
                    className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                  >
                    Launch SRTF Preemption
                  </button>
                </div>
              </div>

              {/* Experiment 4 */}
              <div className="bg-white border border-[#E5DEC9] rounded-xl p-5 shadow-sm flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 border border-indigo-300">
                    Experiment 4 • Starvation & Aging
                  </span>
                  <h2 className="text-lg font-bold text-[#1C1917]">
                    Priority Starvation & Aging Prevention
                  </h2>
                  <p className="text-xs text-[#44403C] leading-relaxed">
                    Low-priority P1 (Priority 5) arrives at t=0 while Priority 1 & 2 jobs arrive.
                    Compare Preemptive Priority without Aging against Priority with Aging enabled
                    to watch P1’s priority gradually rise until it executes.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      launchExperiment('starvation', 'PRIORITY', {
                        mode: 'PREEMPTIVE',
                        agingEnabled: false
                      })
                    }
                    className="px-3.5 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold"
                  >
                    Without Aging (Starvation)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      launchExperiment('starvation', 'PRIORITY', {
                        mode: 'PREEMPTIVE',
                        agingEnabled: true,
                        agingInterval: 3
                      })
                    }
                    className="px-3.5 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold"
                  >
                    With Aging Enabled
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------------
            TAB 7: ABOUT US
           ------------------------------------------------------------------ */}
        {activeTab === 'ABOUT_US' && (
          <div className="space-y-6 max-w-4xl mx-auto">
            {/* Header Card */}
            <div className="bg-white border border-[#E5DEC9] rounded-xl p-6 sm:p-8 shadow-xs">
              <div className="flex items-center justify-between gap-4 flex-wrap border-b border-[#E5DEC9] pb-4 mb-5">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">
                      Academic Mini Project
                    </span>
                    <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200">
                      3rd Semester
                    </span>
                  </div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#1C1917]">About Us</h1>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('LAB')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1C1917] hover:bg-[#38332F] text-[#FAF7F2] transition-colors"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>Open Simulator</span>
                </button>
              </div>

              <div className="space-y-3 text-sm text-[#44403C] leading-relaxed">
                <p>
                  CPU LAB is an interactive CPU Scheduling Simulator developed as part of our Operating Systems subject mini-project.
                </p>
                <p>
                  The project aims to make CPU scheduling concepts easier to understand through interactive visualizations and step-by-step demonstrations.
                </p>
                <p>
                  Students can explore different CPU scheduling algorithms, observe process execution, understand preemption, visualize Gantt charts, and compare scheduling performance.
                </p>
              </div>
            </div>

            {/* Project Information */}
            <div className="bg-white border border-[#E5DEC9] rounded-xl p-6 shadow-xs">
              <h2 className="text-base font-bold text-[#1C1917] mb-4 flex items-center gap-2">
                <Info className="w-4 h-4 text-amber-700" />
                <span>Project Information</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-lg bg-[#FAF7F2] border border-[#E5DEC9]">
                  <p className="text-[11px] font-medium text-[#78716C] uppercase tracking-wider">Project Name</p>
                  <p className="text-sm font-semibold text-[#1C1917] mt-0.5">CPU LAB</p>
                </div>
                <div className="p-3.5 rounded-lg bg-[#FAF7F2] border border-[#E5DEC9]">
                  <p className="text-[11px] font-medium text-[#78716C] uppercase tracking-wider">Subject</p>
                  <p className="text-sm font-semibold text-[#1C1917] mt-0.5">Operating Systems</p>
                </div>
                <div className="p-3.5 rounded-lg bg-[#FAF7F2] border border-[#E5DEC9]">
                  <p className="text-[11px] font-medium text-[#78716C] uppercase tracking-wider">Semester</p>
                  <p className="text-sm font-semibold text-[#1C1917] mt-0.5">3rd Semester</p>
                </div>
                <div className="p-3.5 rounded-lg bg-[#FAF7F2] border border-[#E5DEC9]">
                  <p className="text-[11px] font-medium text-[#78716C] uppercase tracking-wider">Project Type</p>
                  <p className="text-sm font-semibold text-[#1C1917] mt-0.5">Academic Mini Project</p>
                </div>
                <div className="p-3.5 rounded-lg bg-[#FAF7F2] border border-[#E5DEC9] sm:col-span-2">
                  <p className="text-[11px] font-medium text-[#78716C] uppercase tracking-wider">Institution</p>
                  <p className="text-sm font-semibold text-[#1C1917] mt-0.5">
                    Siddaganga Institute of Technology (SIT), Tumakuru
                  </p>
                </div>
              </div>
            </div>

            {/* Meet Our Team */}
            <div className="bg-white border border-[#E5DEC9] rounded-xl p-6 shadow-xs">
              <h2 className="text-base font-bold text-[#1C1917] mb-4 flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-700" />
                <span>Meet Our Team</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { name: 'Saugat Rauniyar', usn: '1SI25CS217', initials: 'SR' },
                  { name: 'Shambhavi Shreya', usn: '1SI25CS218', initials: 'SS' },
                  { name: 'Shariya Devi', usn: '1SI25CS219', initials: 'SD' },
                  { name: 'Shashank E', usn: '1SI25CS220', initials: 'SE' }
                ].map((member) => (
                  <div
                    key={member.usn}
                    className="p-4 rounded-xl bg-[#FAF7F2] border border-[#E5DEC9] flex flex-col items-center text-center transition-all hover:border-[#D6CEBF]"
                  >
                    <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-semibold text-sm flex items-center justify-center mb-3">
                      {member.initials}
                    </div>
                    <h3 className="text-sm font-bold text-[#1C1917] tracking-tight">{member.name}</h3>
                    <p className="text-xs font-mono font-medium text-[#78716C] mt-1">
                      USN: {member.usn}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ====================================================================
          FOOTER
         ==================================================================== */}
      <footer className="border-t border-[#E5DEC9] bg-[#F5F0E6] py-4 px-4 sm:px-6 text-xs text-[#57534E]">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>
            CPU LAB — Interactive Operating Systems Scheduling Simulator (FCFS • SJF • SRTF •
            Priority • Round Robin)
          </span>
          <span className="font-mono font-semibold text-[#1C1917]">S4IS01 • Semester 4 • Module 2</span>
        </div>
      </footer>
    </div>
  );
}