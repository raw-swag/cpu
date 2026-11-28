# ⚡ CPU LAB — Interactive CPU Scheduling & Process Management Simulator

[![Deploy to GitHub Pages](https://github.com/raw-swag/cpu/actions/workflows/deploy.yml/badge.svg)](https://github.com/raw-swag/cpu/actions/workflows/deploy.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-https%3A%2F%2Fraw--swag.github.io%2Fcpu%2F-blue?style=flat&logo=googlechrome&logoColor=white)](https://raw-swag.github.io/cpu/)
[![React 19](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8.4-646C9F?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/TailwindCSS-4.3-38B2AC?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

An interactive, pedagogical operating system laboratory designed to simulate, visualize, and benchmark classic **CPU Scheduling Algorithms** and **Process Lifecycle Transitions** in real time.

🔗 **Live Website**: [https://raw-swag.github.io/cpu/](https://raw-swag.github.io/cpu/)

---

## 📌 Architecture & Process Lifecycle

The simulator tracks process states across the standard five-state lifecycle model:

```mermaid
stateDiagram-v2
    direction LR
    [*] --> New: Process Arrival
    New --> Ready: Admitted to Ready Queue
    Ready --> Running: Scheduler Dispatch
    Running --> Terminated: Burst Execution Complete
    Running --> Ready: Preemption / Time Slice Expired
    Running --> Waiting: I/O or Event Wait
    Waiting --> Ready: I/O or Event Completed
    Terminated --> [*]
```

---

## 🔄 Simulation Engine Execution Flow

Every discrete clock tick `t`, the simulation scheduler evaluates process queues and computes state transitions:

```mermaid
flowchart TD
    A["Start Simulation Tick (t = t + 1)"] --> B{"New Processes Arrived at time t?"}
    B -- Yes --> C["Insert into Ready Queue"]
    B -- No --> D{"Is CPU currently busy?"}
    C --> D
    D -- Yes --> E{"Algorithm is Preemptive?"}
    E -- Yes --> F{"Higher Priority / Shorter Job Available?"}
    F -- Yes --> G["Preempt Current Process -> Move back to Ready Queue"]
    F -- No --> H["Continue Current Process Execution"]
    E -- No --> H
    G --> I["Dispatch Highest Priority Process to CPU"]
    D -- No --> J{"Is Ready Queue Empty?"}
    J -- Yes --> K["CPU Enters IDLE State"]
    J -- No --> I
    H --> L["Decrement Remaining Burst Time"]
    I --> L
    L --> M{"Is Burst Complete (Remaining == 0)?"}
    M -- Yes --> N["Calculate Completion, Turnaround & Waiting Times"]
    M -- No --> O{"Time Quantum Expired (Round Robin)?"}
    O -- Yes --> P["Rotate Process to Tail of Ready Queue"]
    O -- No --> Q["Record Gantt Chart Slice"]
    N --> Q
    P --> Q
    K --> Q
    Q --> R{"All Processes Terminated?"}
    R -- No --> A
    R -- Yes --> S["Compute Global Averages & Render Benchmarks"]
```

---

## 📊 Comparison Matrix & Metrics Pipeline

Compare multiple scheduling strategies simultaneously under identical workloads to evaluate performance tradeoffs:

```mermaid
flowchart LR
    A["Workload Generator\n(Processes, Arrival, Bursts, Priorities)"] --> B["FCFS"]
    A --> C["SJF (Non-Preemptive)"]
    A --> D["SRTF (Preemptive SJF)"]
    A --> E["Priority (Preemptive / Non-Preemptive)"]
    A --> F["Round Robin (RR)"]

    B --> M["Comparative Metrics Engine"]
    C --> M
    D --> M
    E --> M
    F --> M

    M --> G["📊 Average Turnaround Time (TAT)"]
    M --> H["⏱️ Average Waiting Time (WT)"]
    M --> I["⚡ Average Response Time (RT)"]
    M --> J["📈 CPU Utilization & Throughput"]
```

---

## 🚀 Key Features

- **Interactive Gantt Chart**: High-resolution timeline with visual idle states, process colors, and zoomable scrubber.
- **Step-by-Step Playback Controls**: Step forward, step backward, pause, restart, and dynamic clock rate adjustments (0.5x to 4x).
- **Comprehensive Algorithm Support**:
  - **First-Come, First-Served (FCFS)**
  - **Shortest Job First (SJF - Non-Preemptive)**
  - **Shortest Remaining Time First (SRTF - Preemptive)**
  - **Priority Scheduling** (Preemptive and Non-Preemptive with starvation detection)
  - **Round Robin (RR)** with configurable time quantum
- **Comparison Lab**: Side-by-side bar charts and tabular benchmarks powered by Recharts.
- **Interactive Learning Center**: Built-in OS concepts, scheduling criteria formulas, and self-testing quizzes.
- **Preemption Sandbox**: Visual demonstrations showing context switches and priority interrupts in action.
- **Custom Scenario Builder**: Add, edit, randomize, or import process configurations.

---

## 📐 Formulas & Performance Metrics

| Metric | Formula | Description |
| :--- | :--- | :--- |
| **Turnaround Time (TAT)** | $\text{TAT} = \text{Completion Time} - \text{Arrival Time}$ | Total time elapsed from submission to completion. |
| **Waiting Time (WT)** | $\text{WT} = \text{Turnaround Time} - \text{Burst Time}$ | Total duration spent waiting inside the ready queue. |
| **Response Time (RT)** | $\text{RT} = \text{First CPU Start Time} - \text{Arrival Time}$ | Duration from arrival until the first time the CPU is allocated. |
| **CPU Utilization** | $\frac{\sum \text{Busy Time}}{\text{Total Simulation Time}} \times 100\%$ | Percentage of simulation time the processor is actively running processes. |

---

## 🛠️ Tech Stack

- **Framework**: [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- **Bundler**: [Vite 8](https://vitejs.dev/) with [Rolldown](https://rolldown.rs/)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/)
- **Visuals & Charts**: [Recharts](https://recharts.org/) & [Lucide React Icons](https://lucide.dev/)
- **Continuous Deployment**: GitHub Actions Pages Pipeline (`.github/workflows/deploy.yml`)

---

## 💻 Local Development Setup

### Prerequisites
- **Node.js** >= 20.x
- **npm** >= 10.x

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/raw-swag/cpu.git
cd cpu

# 2. Install dependencies
npm ci

# 3. Start the local Vite development server
npm run dev
```

### Production Build & Preview

```bash
# Typecheck and build optimized bundle for /cpu/ base
npm run build

# Preview the production build locally
npm run preview
```

---

## 👥 Academic Project Team

Developed as an Academic Mini Project for the **Operating Systems** course (3rd Semester) at **Siddaganga Institute of Technology (SIT), Tumakuru**.

| Team Member | USN | Role / Focus |
| :--- | :--- | :--- |
| **Saugat Rauniyar** | `1SI25CS217` | Simulator Engine & Full-Stack Development |
| **Shambhavi Shreya** | `1SI25CS218` | OS Theory Modules & Evaluation |
| **Shariya Devi** | `1SI25CS219` | UI/UX & Process Visualization |
| **Shashank E** | `1SI25CS220` | Algorithm Verification & Benchmarking |

---

## 📄 License

This project is licensed under the [ISC License](LICENSE). Educational and academic use is welcome.
