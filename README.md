# CPU Scheduling Simulator & Process Management Lab

Interactive CPU Scheduling & Process Management Simulator built with React, TypeScript, Tailwind CSS, Lucide icons, and Recharts.

## Algorithms Supported
- First-Come, First-Served (FCFS)
- Shortest Job First (SJF) - Non-Preemptive
- Shortest Remaining Time First (SRTF) - Preemptive SJF
- Priority Scheduling (Preemptive & Non-Preemptive)
- Round Robin (RR) with dynamic time quantum

## Features
- Real-time Gantt Chart visualization
- Step-by-step playback & timeline scrub
- Comparative algorithm performance metrics (Turnaround Time, Waiting Time, Response Time, CPU Utilization)
- Comprehensive educational modules, process state lifecycle visualization, and quiz/lab challenges

## Running Locally

1. Clone repository:
   ```bash
   git clone https://github.com/raw-swag/cpu.git
   cd cpu
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start development server:
   ```bash
   npm run dev
   ```

4. Build for production:
   ```bash
   npm run build
   ```

## Deployment
Automated GitHub Pages deployment via GitHub Actions is pre-configured in `.github/workflows/deploy.yml`.
Also supports manual deployment using:
```bash
npm run deploy
```
