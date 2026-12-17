# Student Engineering Department Management System (SEDMS)
**Annamalai University – Department of Computer Science Engineering (CSE)**

A centralized, role-based academic management web application for **Students**, **Staff**, and **Administrators**.

## Architecture & Tech Stack
- **Frontend (`frontend/`)**: React 18, Vite, Tailwind CSS v4, React Router, Axios, Socket.IO Client, SheetJS (`xlsx`), `jsPDF` + `jspdf-autotable`, `qrcode.react`, Lucide Icons.
- **Backend (`backend/`)**: Node.js, Express.js, Socket.IO, JWT + `bcryptjs`, Multer (file type/size validation), PDFKit, SheetJS (`xlsx`), `jszip` (PPTX slide parser), and dual persistence:
  - **Out-of-the-box SQLite (`node:sqlite`)** at `backend/data/sedms.db` with full pre-seeded Annamalai University CSE demo data.
  - **Supabase PostgreSQL & Storage** (`database/schema.sql`, `backend/config/supabase.js`) ready when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are configured.
- **Face Recognition Service (`face-recognition-service/`)**: Python Flask + OpenCV Haar Cascade & privacy-protected histogram descriptors (never stores raw facial images in the database, with automatic manual verification fallback).

## Quick Start

### Run Both Backend & Frontend Together
```bash
npm run dev
```
This starts:
- Backend API + Socket.IO server on `http://localhost:5000`
- Frontend Vite dev server on `http://localhost:5173` (proxies `/api`, `/uploads`, and `/socket.io` to port `5000`)

### Or Run Individually
1. **Backend**:
```bash
npm --prefix backend install
npm --prefix backend start
```
Runs on `http://localhost:5000`.

2. **Frontend**:
```bash
npm --prefix frontend install
npm --prefix frontend run dev
```
Runs on `http://localhost:5173`.

### 3. (Optional) Start the Python OpenCV Face Verification Microservice
```bash
pip install -r face-recognition-service/requirements.txt
python face-recognition-service/app.py
```
Runs on `http://127.0.0.1:5001`.

### 4. Run Automated Backend Verification Tests
```bash
npm --prefix backend test
```

## Demo Login Credentials
| Role | Username / Identifier | Password |
| :--- | :--- | :--- |
| **Student** | `AU2026001` (or `AU2026002` for <75% alert) | `2006-05-14` (`AU2026002`: `2006-08-22`) |
| **Staff** | `STF001` (`priya.cse@annamalai.edu`) | `Staff@2026` |
| **Admin** | `admin` (`admin.cse@annamalai.edu`) | `Admin@2026` |

## Key Implemented Modules
1. **Role-Based Authentication & Security**: Register No + DOB login for students, first-login password change prompt, JWT & RBAC middleware, activity audit logs.
2. **3-Step Smart Attendance**: Backend GPS geofence validation (Haversine distance), time-limited PIN, optional QR token, OpenCV face verification + manual fallback, attendance correction history, <75% low attendance alerts, Excel import/export.
3. **Student & Staff Data Management**: Student Excel import (`S.No, Register No, Roll No, Name, Dept, Semester, Section`), export, search, filter, and Staff allocation management.
4. **Assignment Management**: Upload PDF/DOCX/PPT/ZIP assignments, student file submission, grading & status tracking.
5. **Smart Classroom Booking**: Request classrooms, conflict prevention, Staff/Admin approval workflow, cancellation.
6. **Timetable Management**: Semester/section scheduler with automatic staff/room/slot conflict detection & student notifications.
7. **Live PPT Class (Socket.IO)**: Upload PPT/PPTX/PDF, synchronized slide control, student Minimize / Close & Resume from last viewed slide.
8. **Midterm Marks & Academic Report PDF**: Marks Excel import (`S.No, Roll No, Name, Midterm Exam 1, Midterm Exam 2, Total Internal Mark`), publishing workflow, and official **Annamalai University CSE Academic Report PDF** download.
