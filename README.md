# FieldOps — Field Inspection & Task Management SaaS

FieldOps is a mini-SaaS platform designed to digitize, streamline, and automate field inspections and task management. Inspired by real-world workflow automation tools that optimize field operations (such as reducing real estate inspection processing times from 4 days to 2 hours), this project showcases a fully functional, role-based dashboard system.

## 🚀 Live Demo
Test the live application here: **[fieldops-khaki.vercel.app](https://fieldops-khaki.vercel.app/)**

---

## 🛠️ Tech Stack
* **Frontend**: HTML5, Vanilla CSS3 (Glassmorphism, custom variables, responsive grid/flexbox, custom keyframe transitions), Vanilla JavaScript (AJAX/Fetch API for dynamic, non-reloading updates).
* **Backend**: Node.js, Express.js.
* **Database**: SQLite (file-based database running in `/tmp` for the serverless deployment).
* **Metrics Visualization**: Chart.js (Doughnut charts showing real-time task allocations).
* **Authentication**: Cookie session-based auth with secure password hashing (`bcryptjs`).

---

## 🔑 Demo Credentials

To test both operational perspectives:

| Role | Email | Password | Primary Features |
| :--- | :--- | :--- | :--- |
| **System Admin** | `admin@fieldops.com` | `admin123` | Create tasks, assign agents, view real-time operation metrics, view Chart.js breakdowns, search/filter logs. |
| **Field Agent** | `agent1@fieldops.com` | `agent123` | View assigned inspections, update status (Pending ➡️ In Progress ➡️ Completed), log custom site notes. |
| **Field Agent** | `agent2@fieldops.com` | `agent2123` | View assigned inspections, update status, log custom site notes. |

---

## 💎 Core Features

1. **Role-Based Portals**: Clean separate views for Admins (Managers) and Agents (Field Inspectors).
2. **Operations Dashboard**: Admins track performance metrics:
   * **Total Tasks** assigned.
   * **Completion Rate** (%).
   * **Overdue Tasks** (tasks active for > 48 hours).
   * **Average Turnaround Time** (programmatically calculated in SQLite using dates).
3. **Interactive Task Board**: Filter tasks in real-time by search queries, status badges, or assigned agents.
4. **Status Drawer**: Agents can change status and append inspection notes using an interactive slide-in modal drawer.
5. **Chart.js Metrics**: Visual doughnut chart displaying task distribution across statuses.

---

## 💻 Local Setup and Installation

### Prerequisites
* [Node.js](https://nodejs.org/) (v18+)
* npm (v9+)

### Steps
1. **Clone the repository**:
   ```bash
   git clone https://github.com/Suryacodeshere/fieldops.git
   cd fieldops
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Run automated integration tests**:
   ```bash
   npm test
   ```
   *(Verifies SQLite schema creation, seeding, task insertion, and timestamp updates).*

4. **Start the local development server**:
   ```bash
   npm run dev
   ```
   *(Runs with `nodemon` to auto-restart the server on file updates).*

5. **Open the browser**:
   Navigate to **`http://localhost:3000`** to access the web application.
